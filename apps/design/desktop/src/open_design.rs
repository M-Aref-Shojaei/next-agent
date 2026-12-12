//! The Open Design server for the AI directions and prototype panels:
//! `tools/dev/open-design/src/server.ts serve --keep-group` (DSG-02), started the first time a panel
//! asks for it and stopped with the app. The script starts the daemon on a random loopback port with
//! a fresh token and telemetry off, and writes one JSON line with the address, the token, and its
//! log's path to our pipe. Nothing here logs or stores the token; the editor asks for it through
//! `open_design_server`. Closing the script's stdin stops the daemon, at any point of its start, so
//! it also stops when the app dies. The script runs in a process group of its own, which keeps its
//! install and daemon too; a stop kills that group once the script left or its time ran out.

use std::fs::{File, OpenOptions};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Runtime, State, Webview};

/// How long the script gets to stop the daemon after its stdin closes, before its group is killed.
// Longer than the script's own wait for the daemon (8 s), so the script, not a kill, stops it.
const STOP_GRACE: Duration = Duration::from_secs(12);
/// How long quitting waits for the script before it kills the group: the app is closing, so the
/// daemon gets SIGTERM at once and the quit does not hang on it.
const EXIT_GRACE: Duration = Duration::from_secs(3);
const POLL: Duration = Duration::from_millis(50);
/// The script, from the repository root.
pub const SCRIPT: &str = "apps/design/tools/dev/open-design/src/server.ts";

/// What the editor sees of the server.
#[derive(Debug, Clone, Default, Serialize, PartialEq, Eq)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum ServerStatus {
    /// Not started: host programs are off, or the app is stopping.
    #[default]
    Off,
    #[serde(rename_all = "camelCase")]
    Starting { log_path: String },
    #[serde(rename_all = "camelCase")]
    Ready {
        url: String,
        token: String,
        log_path: String,
    },
    #[serde(rename_all = "camelCase")]
    Failed { error: String, log_path: String },
}

impl ServerStatus {
    fn log_path(&self) -> &str {
        match self {
            Self::Off => "",
            Self::Starting { log_path }
            | Self::Ready { log_path, .. }
            | Self::Failed { log_path, .. } => log_path,
        }
    }
}

/// The script's one line: the server, or why it did not start.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Handoff {
    url: Option<String>,
    token: Option<String>,
    log_path: Option<String>,
    error: Option<String>,
}

/// The daemon's address as `http://127.0.0.1:<port>`, when `address` is that and nothing else (no
/// user, path, query, or fragment), so a broken script cannot point the editor anywhere else.
fn loopback_origin(address: &str) -> Option<String> {
    let url = url::Url::parse(address).ok()?;
    let plain = url.scheme() == "http"
        && url.host() == Some(url::Host::Ipv4(std::net::Ipv4Addr::LOCALHOST))
        && url.username().is_empty()
        && url.password().is_none()
        && url.path() == "/"
        && url.query().is_none()
        && url.fragment().is_none();
    let port = url.port()?;
    plain.then(|| format!("http://127.0.0.1:{port}"))
}

/// The server's address, token, and log, or why it did not start. Only a loopback `http` address
/// is taken, so a broken script cannot point the editor elsewhere.
pub fn parse_handoff(line: &str) -> Result<(String, String, Option<String>), String> {
    let handoff: Handoff = serde_json::from_str(line.trim())
        .map_err(|_| "the Open Design server wrote no address".to_owned())?;
    if let Some(error) = handoff.error {
        return Err(error);
    }
    match (handoff.url, handoff.token) {
        (Some(url), Some(token)) if !token.is_empty() => match loopback_origin(&url) {
            Some(origin) => Ok((origin, token, handoff.log_path)),
            None => Err("the Open Design server wrote no loopback address".to_owned()),
        },
        _ => Err("the Open Design server wrote no loopback address".to_owned()),
    }
}

/// The program and arguments that serve Open Design with its data in `data_dir`.
pub fn command_line(node: &Path, repo_root: &Path, data_dir: &Path) -> (PathBuf, Vec<String>) {
    (
        node.to_path_buf(),
        vec![
            repo_root.join(SCRIPT).display().to_string(),
            "serve".to_owned(),
            "--keep-group".to_owned(),
            "--data-dir".to_owned(),
            data_dir.display().to_string(),
        ],
    )
}

/// The running script and the pipe whose closing stops it.
struct Running {
    child: Child,
    stdin: Option<ChildStdin>,
}

impl Running {
    /// Closes the script's stdin, which stops the daemon; with `terminate`, also sends SIGTERM to
    /// its group, which the script and the daemon take as the same request. Waits up to `grace`
    /// for the script, then kills its group, which ends anything the script left in it.
    fn stop(mut self, grace: Duration, terminate: bool) {
        drop(self.stdin.take());
        if terminate {
            signal_group(self.child.id(), Signal::Terminate);
        }
        let deadline = Instant::now() + grace;
        while Instant::now() < deadline && matches!(self.child.try_wait(), Ok(None)) {
            std::thread::sleep(POLL);
        }
        signal_group(self.child.id(), Signal::Kill);
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

enum Signal {
    Terminate,
    Kill,
}

/// Signals the script's process group, which `launch` made with the script as its leader.
#[cfg(unix)]
fn signal_group(leader: u32, signal: Signal) {
    let Ok(pgid) = libc::pid_t::try_from(leader) else {
        return;
    };
    let signal = match signal {
        Signal::Terminate => libc::SIGTERM,
        Signal::Kill => libc::SIGKILL,
    };
    // SAFETY: `killpg` takes plain integers; a group that is already gone answers ESRCH.
    unsafe {
        libc::killpg(pgid, signal);
    }
}

#[cfg(not(unix))]
fn signal_group(_leader: u32, _signal: Signal) {}

/// The status and the launch it belongs to: only the current launch's reader may change it.
#[derive(Default)]
struct Current {
    generation: u64,
    status: ServerStatus,
}

/// What the reader thread and the commands share.
#[derive(Default)]
struct Shared {
    current: Mutex<Current>,
    running: Mutex<Option<Running>>,
    /// The group of a script a stop is waiting for (a Retry), so quitting can kill it at once.
    stopping: AtomicU32,
}

impl Shared {
    /// Sets the status for launch `generation`, unless a later launch or a stop came since, since
    /// a newer state wins: a stopped server's reader must not mark its successor failed.
    fn replace_if_current(&self, generation: u64, next: ServerStatus) -> bool {
        let mut current = self.current.lock();
        if current.generation != generation || matches!(current.status, ServerStatus::Off) {
            return false;
        }
        current.status = next;
        true
    }
}

/// The server's state, which the app manages.
#[derive(Default)]
pub struct OpenDesignServer {
    shared: Arc<Shared>,
    /// Host programs are on, so the server may run; set once at setup.
    enabled: AtomicBool,
    /// The app is quitting: nothing starts again.
    closed: AtomicBool,
    /// Launches and stops take turns, so two panels asking at once start one server.
    lifecycle: Mutex<()>,
    generations: AtomicU64,
}

impl OpenDesignServer {
    pub fn status(&self) -> ServerStatus {
        self.shared.current.lock().status.clone()
    }

    fn set(&self, status: ServerStatus) {
        let mut current = self.shared.current.lock();
        current.generation = self.generations.fetch_add(1, Ordering::SeqCst) + 1;
        current.status = status;
    }

    /// Lets the server start, the first time a panel asks for it.
    pub fn enable(&self) {
        self.enabled.store(true, Ordering::SeqCst);
    }

    /// Starts `command` and reads its hand-off line on a thread; `log_path` names the file its
    /// stderr goes to, which the status shows until the script names the daemon's own log. The
    /// script leads a process group of its own, which `stop` kills.
    pub fn launch(&self, mut command: Command, log_path: &Path) {
        let log = log_path.display().to_string();
        let stderr = open_log(log_path).map_or_else(|_| Stdio::null(), Stdio::from);
        #[cfg(unix)]
        {
            use std::os::unix::process::CommandExt;
            command.process_group(0);
        }
        let spawned = command
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(stderr)
            .spawn();
        let mut child = match spawned {
            Ok(child) => child,
            Err(error) => {
                self.set(ServerStatus::Failed {
                    error: error.to_string(),
                    log_path: log,
                });
                return;
            }
        };
        let stdout = child.stdout.take();
        let stdin = child.stdin.take();
        let previous = self.shared.running.lock().replace(Running { child, stdin });
        let generation = {
            let mut current = self.shared.current.lock();
            current.generation = self.generations.fetch_add(1, Ordering::SeqCst) + 1;
            current.status = ServerStatus::Starting {
                log_path: log.clone(),
            };
            current.generation
        };
        // After the new generation is current, so the old reader's last word is dropped.
        if let Some(previous) = previous {
            previous.stop(Duration::ZERO, true);
        }
        let shared = Arc::clone(&self.shared);
        std::thread::spawn(move || {
            let mut line = String::new();
            let mut reader = stdout.map(BufReader::new);
            let read = reader.as_mut().map(|out| out.read_line(&mut line));
            let next = match read {
                Some(Ok(n)) if n > 0 => match parse_handoff(&line) {
                    Ok((url, token, daemon_log)) => ServerStatus::Ready {
                        url,
                        token,
                        log_path: daemon_log.unwrap_or_else(|| log.clone()),
                    },
                    Err(error) => ServerStatus::Failed {
                        error,
                        log_path: log,
                    },
                },
                _ => ServerStatus::Failed {
                    error: "the Open Design server stopped before it was ready".to_owned(),
                    log_path: log,
                },
            };
            let ready = matches!(next, ServerStatus::Ready { .. });
            let log_path = next.log_path().to_owned();
            if !shared.replace_if_current(generation, next) || !ready {
                return;
            }
            // The script prints nothing more; its stdout closes when it exits.
            if let Some(mut out) = reader {
                let mut rest = String::new();
                while matches!(out.read_line(&mut rest), Ok(n) if n > 0) {
                    rest.clear();
                }
            }
            shared.replace_if_current(
                generation,
                ServerStatus::Failed {
                    error: "the Open Design server stopped".to_owned(),
                    log_path,
                },
            );
        });
    }

    /// Closes the script's stdin, which stops the daemon, and kills the script's process group
    /// once it left or after the grace period, so nothing it started outlives it.
    pub fn stop(&self) {
        self.stop_within(STOP_GRACE, false);
    }

    /// The stop for quitting: no new start, SIGTERM to the group with the stdin closing, and a
    /// short wait, so the quit does not hang on the daemon.
    pub fn stop_for_exit(&self) {
        self.closed.store(true, Ordering::SeqCst);
        // A Retry still waiting for the old script: kill that group now rather than wait for the
        // Retry, which then sees `closed` and starts nothing.
        let stopping = self.shared.stopping.load(Ordering::SeqCst);
        if stopping != 0 {
            signal_group(stopping, Signal::Kill);
        }
        self.stop_within(EXIT_GRACE, true);
    }

    fn stop_within(&self, grace: Duration, terminate: bool) {
        self.set(ServerStatus::Off);
        let running = self.shared.running.lock().take();
        if let Some(running) = running {
            let leader = running.child.id();
            self.shared.stopping.store(leader, Ordering::SeqCst);
            running.stop(grace, terminate);
            let _ = self.shared.stopping.compare_exchange(
                leader,
                0,
                Ordering::SeqCst,
                Ordering::SeqCst,
            );
        }
    }

    /// The server's status for a panel, which starts it unless it runs, failed, or may not run:
    /// the first ask of a panel. While a Retry holds the turn to stop the old server, the server
    /// is starting again, whatever the status says for that moment.
    pub fn ensure_started<R: Runtime>(&self, app: &AppHandle<R>) -> ServerStatus {
        if !self.enabled.load(Ordering::SeqCst) || self.closed.load(Ordering::SeqCst) {
            return self.status();
        }
        let Some(_turn) = self.lifecycle.try_lock() else {
            return ServerStatus::Starting {
                log_path: String::new(),
            };
        };
        if self.status() == ServerStatus::Off && self.shared.running.lock().is_none() {
            start(app);
        }
        self.status()
    }

    /// Stops the server and starts it again. Refused when the app runs no host programs.
    pub fn restart<R: Runtime>(&self, app: &AppHandle<R>) -> Result<(), String> {
        if !self.enabled.load(Ordering::SeqCst) {
            return Err("This app runs no Open Design server.".to_owned());
        }
        if self.closed.load(Ordering::SeqCst) {
            return Err("The app is quitting.".to_owned());
        }
        let _turn = self.lifecycle.lock();
        self.stop();
        if self.closed.load(Ordering::SeqCst) {
            return Err("The app is quitting.".to_owned());
        }
        start(app);
        Ok(())
    }
}

fn open_log(path: &Path) -> std::io::Result<File> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut options = OpenOptions::new();
    options.create(true).append(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    options.open(path)
}

/// Starts the server: Node from the host's `PATH`, the script from the repository checkout the app
/// runs from (`crate::design_system::repo_root`), data in the app data folder.
fn start<R: Runtime>(app: &AppHandle<R>) {
    let server: State<'_, OpenDesignServer> = app.state();
    let Ok(data) = app.path().app_data_dir() else {
        server.set(ServerStatus::Failed {
            error: "the app data folder is unavailable".to_owned(),
            log_path: String::new(),
        });
        return;
    };
    let log_path = data.join("logs").join("open-design-server.log");
    let failed = |error: String| ServerStatus::Failed {
        error,
        log_path: log_path.display().to_string(),
    };
    let Some(repo_root) =
        crate::design_system::repo_root().filter(|root| root.join(SCRIPT).is_file())
    else {
        server.set(failed(format!(
            "the Open Design server ({SCRIPT}) is not found: set {} to the repository checkout",
            crate::design_system::ROOT_ENV
        )));
        return;
    };
    let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("/"));
    let Ok(node) = which::which_in("node", Some(crate::system::env::host_path()), cwd) else {
        server.set(failed("Node.js is not on PATH".to_owned()));
        return;
    };
    let (program, args) = command_line(&node, &repo_root, &data.join("open-design"));
    let mut command = Command::new(program);
    command.args(args).current_dir(&repo_root);
    crate::system::env::use_host_env(&mut command);
    server.launch(command, &log_path);
}

/// The server's state for the editor: its address and token once it is ready. The first ask
/// starts it.
#[tauri::command]
pub fn open_design_server<R: Runtime>(
    webview: Webview<R>,
    app: AppHandle<R>,
    server: State<'_, OpenDesignServer>,
) -> Result<ServerStatus, String> {
    if webview.label() != "main" {
        return Err("Only the editor reaches the Open Design server.".to_owned());
    }
    Ok(server.ensure_started(&app))
}

/// Stops the server and starts it again, for the panel's Retry. Refused when the app runs no
/// host programs, since then it never starts one.
#[tauri::command]
pub async fn restart_open_design_server<R: Runtime>(
    webview: Webview<R>,
    app: AppHandle<R>,
) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("Only the editor reaches the Open Design server.".to_owned());
    }
    // Stopping waits for the old server, so off the main thread.
    tauri::async_runtime::spawn_blocking(move || app.state::<OpenDesignServer>().restart(&app))
        .await
        .map_err(|error| error.to_string())?
}

// The tests drive `/bin/sh` scripts and signal process groups.
#[cfg(test)]
#[cfg(unix)]
mod tests {
    use super::*;

    fn server() -> OpenDesignServer {
        OpenDesignServer::default()
    }

    /// One launching test at a time: a child spawned on another thread while a pipe is being
    /// made can inherit its end on macOS and hold another test's stdin open.
    fn serial() -> parking_lot::MutexGuard<'static, ()> {
        static SPAWNS: Mutex<()> = Mutex::new(());
        SPAWNS.lock()
    }

    fn wait_for(server: &OpenDesignServer, done: impl Fn(&ServerStatus) -> bool) -> ServerStatus {
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let status = server.status();
            if done(&status) || Instant::now() > deadline {
                return status;
            }
            std::thread::sleep(POLL);
        }
    }

    fn shell(script: &str) -> Command {
        let mut command = Command::new("/bin/sh");
        command.args(["-c", script]);
        command
    }

    #[test]
    fn parses_the_handoff_line() {
        let line = r#"{"url":"http://127.0.0.1:4321","token":"ab12","logPath":"/l/daemon.log"}"#;
        assert_eq!(
            parse_handoff(line),
            Ok((
                "http://127.0.0.1:4321".to_owned(),
                "ab12".to_owned(),
                Some("/l/daemon.log".to_owned())
            ))
        );
        assert_eq!(
            parse_handoff(r#"{"error":"install failed"}"#),
            Err("install failed".to_owned())
        );
    }

    #[test]
    fn refuses_an_address_off_loopback_or_without_a_token() {
        assert!(parse_handoff(r#"{"url":"http://10.0.0.2:80","token":"t"}"#).is_err());
        assert!(parse_handoff(r#"{"url":"http://127.0.0.1:80","token":""}"#).is_err());
        assert!(parse_handoff("not json").is_err());
    }

    #[test]
    fn refuses_an_address_that_only_starts_like_loopback() {
        for url in [
            // A prefix match took these: another host, user info, a path, a query.
            "http://127.0.0.1:1@evil.example",
            "http://127.0.0.1:1.evil.example",
            "http://user:pw@127.0.0.1:1",
            "http://127.0.0.1:1/elsewhere",
            "http://127.0.0.1:1/?q",
            "http://127.0.0.1:1/#f",
            "https://127.0.0.1:1",
            "http://127.0.0.2:1",
            "http://127.0.0.1",
        ] {
            let line = format!(r#"{{"url":"{url}","token":"t"}}"#);
            assert!(parse_handoff(&line).is_err(), "{url} is refused");
        }
        let trailing = parse_handoff(r#"{"url":"http://127.0.0.1:4321/","token":"t"}"#);
        assert_eq!(
            trailing.map(|(url, ..)| url),
            Ok("http://127.0.0.1:4321".to_owned())
        );
    }

    #[test]
    fn serves_the_script_with_the_data_folder() {
        let (program, args) = command_line(
            Path::new("/usr/bin/node"),
            Path::new("/repo"),
            Path::new("/data/open-design"),
        );
        assert_eq!(program, PathBuf::from("/usr/bin/node"));
        assert_eq!(
            args,
            [
                "/repo/apps/design/tools/dev/open-design/src/server.ts",
                "serve",
                "--keep-group",
                "--data-dir",
                "/data/open-design"
            ]
        );
    }

    #[test]
    fn status_serializes_with_its_state() {
        let ready = ServerStatus::Ready {
            url: "http://127.0.0.1:1".to_owned(),
            token: "t".to_owned(),
            log_path: "/l".to_owned(),
        };
        assert_eq!(
            serde_json::to_value(&ready).ok(),
            Some(serde_json::json!({
                "state": "ready", "url": "http://127.0.0.1:1", "token": "t", "logPath": "/l"
            }))
        );
        assert_eq!(
            serde_json::to_value(ServerStatus::Off).ok(),
            Some(serde_json::json!({ "state": "off" }))
        );
    }

    #[test]
    fn becomes_ready_from_the_handoff_and_stops_when_stdin_closes() {
        let _serial = serial();
        let dir = tempfile::tempdir().ok();
        let log = dir.as_ref().map(|d| d.path().join("server.log"));
        let log = log.as_deref().unwrap_or(Path::new("/dev/null"));
        let server = server();
        // Like `server.ts serve`: one line, then wait for stdin to close.
        server.launch(
            shell(r#"echo '{"url":"http://127.0.0.1:9","token":"tok"}'; cat >/dev/null"#),
            log,
        );
        let status = wait_for(&server, |s| matches!(s, ServerStatus::Ready { .. }));
        assert!(
            matches!(status, ServerStatus::Ready { ref url, ref token, .. } if url == "http://127.0.0.1:9" && token == "tok")
        );
        let started = Instant::now();
        server.stop();
        assert!(started.elapsed() < STOP_GRACE, "stdin closing stopped it");
        assert_eq!(server.status(), ServerStatus::Off);
        assert!(server.shared.running.lock().is_none());
    }

    #[test]
    fn fails_with_the_log_when_the_script_exits_early() {
        let _serial = serial();
        let server = server();
        server.launch(shell("echo boom >&2; exit 3"), Path::new("/dev/null"));
        let status = wait_for(&server, |s| matches!(s, ServerStatus::Failed { .. }));
        assert!(
            matches!(status, ServerStatus::Failed { ref log_path, .. } if log_path == "/dev/null")
        );
        server.stop();
    }

    #[test]
    fn a_server_that_stops_after_it_was_ready_is_a_failure() {
        let _serial = serial();
        let server = server();
        server.launch(
            shell(r#"echo '{"url":"http://127.0.0.1:9","token":"t"}'; sleep 0.2"#),
            Path::new("/dev/null"),
        );
        let status = wait_for(&server, |s| matches!(s, ServerStatus::Failed { .. }));
        assert!(
            matches!(status, ServerStatus::Failed { ref error, .. } if error.contains("stopped"))
        );
        server.stop();
    }

    #[test]
    fn kills_a_script_that_ignores_stdin() {
        let _serial = serial();
        let server = server();
        server.launch(
            shell(r#"echo '{"url":"http://127.0.0.1:9","token":"t"}'; exec sleep 60"#),
            Path::new("/dev/null"),
        );
        wait_for(&server, |s| matches!(s, ServerStatus::Ready { .. }));
        server.stop();
        assert_eq!(server.status(), ServerStatus::Off);
    }

    fn alive(pid: u32) -> bool {
        let pid = libc::pid_t::try_from(pid).unwrap_or(0);
        // SAFETY: signal 0 only asks whether the process exists.
        pid > 0 && unsafe { libc::kill(pid, 0) } == 0
    }

    fn gone(pid: u32) -> bool {
        // An orphan is reaped by init a moment after it dies.
        let deadline = Instant::now() + Duration::from_secs(3);
        while alive(pid) && Instant::now() < deadline {
            std::thread::sleep(POLL);
        }
        !alive(pid)
    }

    fn pid_in(file: &Path) -> u32 {
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            if let Some(pid) = std::fs::read_to_string(file)
                .ok()
                .and_then(|text| text.trim().parse().ok())
            {
                return pid;
            }
            assert!(
                Instant::now() < deadline,
                "the script wrote its child's pid"
            );
            std::thread::sleep(POLL);
        }
    }

    #[test]
    fn a_stop_while_starting_leaves_no_child_behind() {
        let _serial = serial();
        // Like the script blocked in a slow install or health wait: it has started a child and
        // pays no heed to stdin. The stop must end the child as well as the script.
        let dir = tempfile::tempdir().expect("tempdir");
        let pid_file = dir.path().join("child.pid");
        let server = server();
        server.launch(
            shell(&format!(
                "sleep 60 & echo $! > '{}'; trap '' TERM; while :; do sleep 0.1; done",
                pid_file.display()
            )),
            Path::new("/dev/null"),
        );
        let child = pid_in(&pid_file);
        assert!(alive(child));
        let started = Instant::now();
        server.stop_within(Duration::from_millis(300), false);
        assert!(started.elapsed() < Duration::from_secs(3));
        assert!(gone(child), "the script's child is gone");
        assert_eq!(server.status(), ServerStatus::Off);
    }

    #[test]
    fn a_clean_stop_still_ends_what_the_script_left_in_its_group() {
        let _serial = serial();
        let dir = tempfile::tempdir().expect("tempdir");
        let pid_file = dir.path().join("child.pid");
        let server = server();
        server.launch(
            shell(&format!(
                r#"sleep 60 & echo $! > '{}'; echo '{{"url":"http://127.0.0.1:9","token":"t"}}'; cat >/dev/null"#,
                pid_file.display()
            )),
            Path::new("/dev/null"),
        );
        wait_for(&server, |s| matches!(s, ServerStatus::Ready { .. }));
        let child = pid_in(&pid_file);
        server.stop();
        assert!(gone(child), "the script's child is gone");
    }

    #[test]
    fn quitting_is_quick_and_starts_nothing_again() {
        let _serial = serial();
        let server = server();
        server.enable();
        server.launch(
            shell(
                r#"echo '{"url":"http://127.0.0.1:9","token":"t"}'; trap '' TERM; exec sleep 60"#,
            ),
            Path::new("/dev/null"),
        );
        wait_for(&server, |s| matches!(s, ServerStatus::Ready { .. }));
        let started = Instant::now();
        server.stop_for_exit();
        assert!(
            started.elapsed() < STOP_GRACE / 2,
            "quit waits for EXIT_GRACE, not STOP_GRACE"
        );
        assert!(server.closed.load(Ordering::SeqCst));
        assert_eq!(server.status(), ServerStatus::Off);
    }

    #[test]
    fn quitting_during_a_retry_kills_the_old_script_at_once() {
        let _serial = serial();
        let server = Arc::new(server());
        server.launch(
            shell(
                r#"echo '{"url":"http://127.0.0.1:9","token":"t"}'; trap '' TERM; exec sleep 60"#,
            ),
            Path::new("/dev/null"),
        );
        wait_for(&server, |s| matches!(s, ServerStatus::Ready { .. }));
        // A Retry's stop waits out the full grace for a script that ignores stdin.
        let retry = {
            let server = Arc::clone(&server);
            std::thread::spawn(move || server.stop())
        };
        let deadline = Instant::now() + Duration::from_secs(5);
        while server.shared.stopping.load(Ordering::SeqCst) == 0 && Instant::now() < deadline {
            std::thread::sleep(POLL);
        }
        let started = Instant::now();
        server.stop_for_exit();
        assert!(retry.join().is_ok());
        assert!(
            started.elapsed() < Duration::from_secs(2),
            "the Retry's old script was killed, not waited for"
        );
    }

    #[test]
    fn an_old_launch_cannot_overwrite_the_new_one() {
        let _serial = serial();
        // Retry: the old script's reader sees its stdout close after the new launch started.
        let server = server();
        server.launch(
            shell(r#"echo '{"url":"http://127.0.0.1:9","token":"t"}'; cat >/dev/null"#),
            Path::new("/dev/null"),
        );
        wait_for(&server, |s| matches!(s, ServerStatus::Ready { .. }));
        // The new launch replaces (and stops) the old script, whose reader then wakes up.
        server.launch(shell("sleep 5"), Path::new("/dev/null"));
        std::thread::sleep(Duration::from_millis(500));
        assert!(
            matches!(server.status(), ServerStatus::Starting { .. }),
            "still starting, not failed: {:?}",
            server.status()
        );
        server.stop_within(Duration::ZERO, true);
    }

    #[test]
    fn a_failed_spawn_is_a_failure() {
        let _serial = serial();
        let server = server();
        server.launch(Command::new("/nonexistent/node"), Path::new("/dev/null"));
        assert!(matches!(server.status(), ServerStatus::Failed { .. }));
    }
}
