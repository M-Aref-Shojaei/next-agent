//! The Open Design server for the AI directions panel: `tools/dev/open-design/src/server.ts serve`
//! (DSG-02), started with the app and stopped with it. The script starts the daemon on a random
//! loopback port with a fresh token and telemetry off, and writes one JSON line with the address,
//! the token, and its log's path to our pipe. Nothing here logs or stores the token; the editor
//! asks for it through `open_design_server`. Closing the script's stdin stops the daemon, so it
//! also stops when the app dies.

use std::fs::{File, OpenOptions};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::Arc;
use std::time::{Duration, Instant};

use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Runtime, State, Webview};

/// How long the script gets to stop the daemon after its stdin closes, before it is killed.
// Longer than the script's own wait for the daemon (8 s), so the script, not a kill, stops it.
const STOP_GRACE: Duration = Duration::from_secs(12);
const POLL: Duration = Duration::from_millis(50);
/// The script, from the repository root.
const SCRIPT: &str = "apps/design/tools/dev/open-design/src/server.ts";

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

/// The server's address, token, and log, or why it did not start. Only a loopback `http` address
/// is taken, so a broken script cannot point the editor elsewhere.
pub fn parse_handoff(line: &str) -> Result<(String, String, Option<String>), String> {
    let handoff: Handoff = serde_json::from_str(line.trim())
        .map_err(|_| "the Open Design server wrote no address".to_owned())?;
    if let Some(error) = handoff.error {
        return Err(error);
    }
    match (handoff.url, handoff.token) {
        (Some(url), Some(token)) if url.starts_with("http://127.0.0.1:") && !token.is_empty() => {
            Ok((url, token, handoff.log_path))
        }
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

/// What the reader thread and the commands share.
#[derive(Default)]
struct Shared {
    status: Mutex<ServerStatus>,
    running: Mutex<Option<Running>>,
}

impl Shared {
    /// Sets the status unless the app stopped the server meanwhile, since a stop wins.
    fn replace_unless_off(&self, next: ServerStatus) -> bool {
        let mut status = self.status.lock();
        if matches!(*status, ServerStatus::Off) {
            return false;
        }
        *status = next;
        true
    }
}

/// The server's state, which the app manages.
#[derive(Default)]
pub struct OpenDesignServer(Arc<Shared>);

impl OpenDesignServer {
    pub fn status(&self) -> ServerStatus {
        self.0.status.lock().clone()
    }

    fn set(&self, status: ServerStatus) {
        *self.0.status.lock() = status;
    }

    /// Starts `command` and reads its hand-off line on a thread; `log_path` names the file its
    /// stderr goes to, which the status shows until the script names the daemon's own log.
    pub fn launch(&self, mut command: Command, log_path: &Path) {
        let log = log_path.display().to_string();
        let stderr = open_log(log_path).map_or_else(|_| Stdio::null(), Stdio::from);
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
        *self.0.running.lock() = Some(Running { child, stdin });
        self.set(ServerStatus::Starting {
            log_path: log.clone(),
        });
        let shared = Arc::clone(&self.0);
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
            if !shared.replace_unless_off(next) || !ready {
                return;
            }
            // The script prints nothing more; its stdout closes when it exits.
            if let Some(mut out) = reader {
                let mut rest = String::new();
                while matches!(out.read_line(&mut rest), Ok(n) if n > 0) {
                    rest.clear();
                }
            }
            shared.replace_unless_off(ServerStatus::Failed {
                error: "the Open Design server stopped".to_owned(),
                log_path,
            });
        });
    }

    /// Closes the script's stdin, which stops the daemon, and kills the script if it is still
    /// running after the grace period.
    pub fn stop(&self) {
        self.set(ServerStatus::Off);
        let Some(mut running) = self.0.running.lock().take() else {
            return;
        };
        drop(running.stdin.take());
        let deadline = Instant::now() + STOP_GRACE;
        while Instant::now() < deadline {
            if !matches!(running.child.try_wait(), Ok(None)) {
                return;
            }
            std::thread::sleep(POLL);
        }
        let _ = running.child.kill();
        let _ = running.child.wait();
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

/// Starts the server with the app: Node from the host's `PATH`, data in the app data folder.
pub fn start<R: Runtime>(app: &AppHandle<R>) {
    let server: State<'_, OpenDesignServer> = app.state();
    let Ok(data) = app.path().app_data_dir() else {
        server.set(ServerStatus::Failed {
            error: "the app data folder is unavailable".to_owned(),
            log_path: String::new(),
        });
        return;
    };
    let log_path = data.join("logs").join("open-design-server.log");
    let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("/"));
    let Ok(node) = which::which_in("node", Some(crate::system::env::host_path()), cwd) else {
        server.set(ServerStatus::Failed {
            error: "Node.js is not on PATH".to_owned(),
            log_path: log_path.display().to_string(),
        });
        return;
    };
    let repo_root = crate::design_system::repo_root();
    let (program, args) = command_line(&node, &repo_root, &data.join("open-design"));
    let mut command = Command::new(program);
    command.args(args).current_dir(&repo_root);
    crate::system::env::use_host_env(&mut command);
    server.launch(command, &log_path);
}

/// The server's state for the editor: its address and token once it is ready.
#[tauri::command]
pub fn open_design_server<R: Runtime>(
    webview: Webview<R>,
    server: State<'_, OpenDesignServer>,
) -> Result<ServerStatus, String> {
    if webview.label() != "main" {
        return Err("Only the editor reaches the Open Design server.".to_owned());
    }
    Ok(server.status())
}

/// Stops the server and starts it again, for the panel's Retry. Refused when the app runs no
/// host programs, since then it never started one.
#[tauri::command]
pub async fn restart_open_design_server<R: Runtime>(
    webview: Webview<R>,
    app: AppHandle<R>,
) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("Only the editor reaches the Open Design server.".to_owned());
    }
    if app.state::<OpenDesignServer>().status() == ServerStatus::Off {
        return Err("This app runs no Open Design server.".to_owned());
    }
    // Stopping waits for the old server, so off the main thread.
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<OpenDesignServer>().stop();
        start(&app);
    })
    .await
    .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn server() -> OpenDesignServer {
        OpenDesignServer::default()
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
        assert!(server.0.running.lock().is_none());
    }

    #[test]
    fn fails_with_the_log_when_the_script_exits_early() {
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
        let server = server();
        server.launch(
            shell(r#"echo '{"url":"http://127.0.0.1:9","token":"t"}'; exec sleep 60"#),
            Path::new("/dev/null"),
        );
        wait_for(&server, |s| matches!(s, ServerStatus::Ready { .. }));
        server.stop();
        assert_eq!(server.status(), ServerStatus::Off);
    }

    #[test]
    fn a_failed_spawn_is_a_failure() {
        let server = server();
        server.launch(Command::new("/nonexistent/node"), Path::new("/dev/null"));
        assert!(matches!(server.status(), ServerStatus::Failed { .. }));
    }
}
