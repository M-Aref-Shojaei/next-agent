//! The Design Studio's builder, `crates/design/examples/design_system.rs`: it reads a project's CSS
//! and writes `DESIGN.md` and `tokens.css`. In development it runs through Cargo from the
//! repository root; `NEXT_AGENT_DESIGN_BIN` names a built copy to run instead.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use super::{DesignSystemError, ScannedSystem};

/// Names the repository root, when the app does not sit in its checkout.
pub const ROOT_ENV: &str = "NEXT_AGENT_REPO_ROOT";
/// A file only a checkout of this repository has, relative to its root.
const CHECKOUT_MARKER: &str = "apps/design/desktop/Cargo.toml";
/// Names a built `design_system` example to run instead of Cargo.
const BIN_ENV: &str = "NEXT_AGENT_DESIGN_BIN";
/// The first build compiles the crate, which takes minutes on a cold target folder.
const BUILD_TIMEOUT: Duration = Duration::from_secs(15 * 60);
const POLL: Duration = Duration::from_millis(50);

/// The checkout a local build was made for (`make design-app` sets it while building), so an app
/// installed on this Mac finds the Open Design server and the Design Studio crate. Unset in a
/// release build, which another machine runs.
const LOCAL_ROOT: Option<&str> = option_env!("NEXT_AGENT_LOCAL_REPO_ROOT");

/// The repository root, found when the app runs: `NEXT_AGENT_REPO_ROOT`, else the checkout the app
/// runs from (`make design` runs the binary from `target/` inside it), else the checkout a local
/// build named, when it still exists, else none, as for an app installed on its own.
pub fn repo_root() -> Option<PathBuf> {
    if let Some(root) = std::env::var_os(ROOT_ENV).filter(|value| !value.is_empty()) {
        return Some(PathBuf::from(root));
    }
    let starts = [std::env::current_exe().ok(), std::env::current_dir().ok()];
    find_checkout(starts.iter().flatten()).or_else(|| local_checkout(LOCAL_ROOT))
}

/// `root` when it names a checkout of this repository.
fn local_checkout(root: Option<&str>) -> Option<PathBuf> {
    let root = PathBuf::from(root.filter(|root| !root.is_empty())?);
    root.join(CHECKOUT_MARKER).is_file().then_some(root)
}

/// The nearest folder at or above one of `starts` that holds a checkout of this repository.
pub fn find_checkout<'a>(starts: impl IntoIterator<Item = &'a PathBuf>) -> Option<PathBuf> {
    starts.into_iter().find_map(|start| {
        start
            .ancestors()
            .find(|dir| dir.join(CHECKOUT_MARKER).is_file())
            .map(Path::to_path_buf)
    })
}

/// How to run the builder.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Setup {
    pub repo_root: PathBuf,
    pub binary: Option<PathBuf>,
    pub timeout: Duration,
}

impl Setup {
    pub fn from_env() -> Self {
        Self {
            repo_root: repo_root().unwrap_or_default(),
            binary: std::env::var_os(BIN_ENV)
                .filter(|value| !value.is_empty())
                .map(PathBuf::from),
            timeout: BUILD_TIMEOUT,
        }
    }
}

/// The program and arguments that build `project`'s system into `out`.
pub fn command_line(
    setup: &Setup,
    project: &Path,
    name: &str,
    out: &Path,
) -> (PathBuf, Vec<String>) {
    let tail = [
        project.display().to_string(),
        name.to_owned(),
        out.display().to_string(),
    ];
    match &setup.binary {
        Some(binary) => (binary.clone(), tail.to_vec()),
        None => {
            let mut args: Vec<String> = [
                "run",
                "-q",
                "-p",
                "next-agent-design",
                "--example",
                "design_system",
                "--",
            ]
            .map(str::to_owned)
            .to_vec();
            args.extend(tail);
            (PathBuf::from("cargo"), args)
        }
    }
}

fn unique_dir() -> PathBuf {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_nanos());
    std::env::temp_dir().join(format!("next-agent-design-{}-{nanos}", std::process::id()))
}

/// Runs `program` in `cwd`, with its output in files so a chatty build cannot fill a pipe, and
/// returns its error output when it fails or runs past the timeout.
fn run(
    program: &Path,
    args: &[String],
    cwd: &Path,
    timeout: Duration,
    log: &Path,
) -> Result<(), DesignSystemError> {
    let search_path = crate::agents::path::augment_path(
        &crate::system::env::host_path(),
        &crate::agents::path::candidate_dirs(),
    );
    let executable = if program.components().count() > 1 {
        program.to_path_buf()
    } else {
        which::which_in(program, Some(&search_path), cwd).map_err(|_| {
            DesignSystemError::BuilderMissing(format!("{} is not installed.", program.display()))
        })?
    };
    let log_file =
        std::fs::File::create(log).map_err(|e| DesignSystemError::Unavailable(e.to_string()))?;
    let mut command = Command::new(&executable);
    crate::system::env::use_host_env(&mut command)
        .args(args)
        .current_dir(cwd)
        .env("PATH", &search_path)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(
            log_file
                .try_clone()
                .map_err(|e| DesignSystemError::Unavailable(e.to_string()))?,
        );
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = command
        .spawn()
        .map_err(|e| DesignSystemError::BuilderMissing(format!("{}: {e}", executable.display())))?;
    let deadline = Instant::now() + timeout;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() >= deadline => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(DesignSystemError::BuilderFailed(
                    "The builder took too long and was stopped.".to_owned(),
                ));
            }
            Ok(None) => std::thread::sleep(POLL),
            Err(e) => return Err(DesignSystemError::BuilderFailed(e.to_string())),
        }
    };
    if status.success() {
        return Ok(());
    }
    let stderr = std::fs::read_to_string(log).unwrap_or_default();
    let tail: String = stderr
        .trim()
        .lines()
        .rev()
        .take(12)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect::<Vec<_>>()
        .join("\n");
    Err(DesignSystemError::BuilderFailed(if tail.is_empty() {
        status.to_string()
    } else {
        tail
    }))
}

/// Builds the design system of the project at `project`.
pub fn build(project: &Path, setup: &Setup) -> Result<ScannedSystem, DesignSystemError> {
    let has_crate = !setup.repo_root.as_os_str().is_empty()
        && setup.repo_root.join("crates/design/Cargo.toml").is_file();
    if setup.binary.is_none() && !has_crate {
        return Err(DesignSystemError::BuilderMissing(format!(
            "The Design Studio's crate was not found in {}. Set {ROOT_ENV} to the repository root.",
            setup.repo_root.display()
        )));
    }
    let name = project.file_name().map_or_else(
        || "Project".to_owned(),
        |n| n.to_string_lossy().into_owned(),
    );
    let out = unique_dir();
    std::fs::create_dir_all(&out).map_err(|e| DesignSystemError::Unavailable(e.to_string()))?;
    let result = (|| {
        let (program, args) = command_line(setup, project, &name, &out);
        run(
            &program,
            &args,
            &setup.repo_root,
            setup.timeout,
            &out.join("builder.log"),
        )?;
        let read = |file: &str| {
            std::fs::read_to_string(out.join(file)).map_err(|e| {
                DesignSystemError::BuilderFailed(format!("The builder wrote no {file}: {e}"))
            })
        };
        let tokens_css = read("tokens.css")?;
        if !tokens_css
            .lines()
            .any(|line| line.trim_start().starts_with("--"))
        {
            return Err(DesignSystemError::NoCss);
        }
        Ok(ScannedSystem {
            name,
            design_md: read("DESIGN.md")?,
            tokens_css,
        })
    })();
    let _ = std::fs::remove_dir_all(&out);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_checkout_above_the_binary_at_run_time() {
        let dir = tempfile::tempdir().expect("tempdir");
        let root = dir.path().join("repo");
        let marker = root.join(CHECKOUT_MARKER);
        std::fs::create_dir_all(marker.parent().expect("parent")).expect("mkdir");
        std::fs::write(&marker, "").expect("marker");
        let binary = root.join("apps/design/target/debug/OpenPencil");
        let elsewhere = dir
            .path()
            .join("Applications/OpenPencil.app/Contents/MacOS/OpenPencil");
        assert_eq!(find_checkout([&elsewhere, &binary]), Some(root.clone()));
        assert_eq!(find_checkout([&elsewhere]), None);
    }

    #[test]
    fn a_local_build_finds_the_checkout_it_names_while_it_exists() {
        let dir = tempfile::tempdir().expect("tempdir");
        let root = dir.path().join("repo");
        let marker = root.join(CHECKOUT_MARKER);
        std::fs::create_dir_all(marker.parent().expect("parent")).expect("mkdir");
        std::fs::write(&marker, "").expect("marker");
        let named = root.display().to_string();
        assert_eq!(local_checkout(Some(&named)), Some(root.clone()));
        assert_eq!(local_checkout(Some("")), None);
        assert_eq!(local_checkout(None), None);
        std::fs::remove_file(&marker).expect("rm");
        assert_eq!(local_checkout(Some(&named)), None);
    }

    #[cfg(unix)]
    fn script(dir: &Path, body: &str) -> PathBuf {
        use std::os::unix::fs::PermissionsExt;
        let path = dir.join("builder.sh");
        std::fs::write(&path, format!("#!/bin/sh\n{body}\n")).expect("script");
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).expect("chmod");
        path
    }

    fn setup(binary: Option<PathBuf>, timeout: Duration) -> Setup {
        Setup {
            repo_root: std::env::temp_dir(),
            binary,
            timeout,
        }
    }

    #[test]
    fn runs_the_example_through_cargo_from_the_repository_root() {
        let (program, args) = command_line(
            &setup(None, BUILD_TIMEOUT),
            Path::new("/work/shop"),
            "shop",
            Path::new("/tmp/out"),
        );
        assert_eq!(program, PathBuf::from("cargo"));
        assert_eq!(
            args,
            [
                "run",
                "-q",
                "-p",
                "next-agent-design",
                "--example",
                "design_system",
                "--",
                "/work/shop",
                "shop",
                "/tmp/out"
            ]
        );
    }

    #[test]
    fn runs_a_built_copy_with_the_example_arguments() {
        let (program, args) = command_line(
            &setup(Some("/bin/design_system".into()), BUILD_TIMEOUT),
            Path::new("/work/shop"),
            "shop",
            Path::new("/tmp/out"),
        );
        assert_eq!(program, PathBuf::from("/bin/design_system"));
        assert_eq!(args, ["/work/shop", "shop", "/tmp/out"]);
    }

    #[cfg(unix)]
    #[test]
    fn returns_what_the_builder_wrote() {
        let dir = tempfile::tempdir().expect("tempdir");
        let bin = script(
            dir.path(),
            r#"printf ':root {\n  --accent: #fff;\n}\n' > "$3/tokens.css"; printf '# Shop\n' > "$3/DESIGN.md""#,
        );
        let project = dir.path().join("shop");
        std::fs::create_dir_all(&project).expect("project");
        let built = build(&project, &setup(Some(bin), Duration::from_secs(10))).expect("build");
        assert_eq!(built.name, "shop");
        assert_eq!(built.design_md, "# Shop\n");
        assert!(built.tokens_css.contains("--accent: #fff;"));
    }

    #[cfg(unix)]
    #[test]
    fn reports_a_project_without_css() {
        let dir = tempfile::tempdir().expect("tempdir");
        let bin = script(
            dir.path(),
            r#"printf ':root {\n}\n' > "$3/tokens.css"; printf '# x\n' > "$3/DESIGN.md""#,
        );
        assert_eq!(
            build(dir.path(), &setup(Some(bin), Duration::from_secs(10))),
            Err(DesignSystemError::NoCss)
        );
    }

    #[cfg(unix)]
    #[test]
    fn reports_the_builders_error_output_when_it_fails() {
        let dir = tempfile::tempdir().expect("tempdir");
        let bin = script(dir.path(), "echo 'cannot read the folder' >&2; exit 1");
        assert_eq!(
            build(dir.path(), &setup(Some(bin), Duration::from_secs(10))),
            Err(DesignSystemError::BuilderFailed(
                "cannot read the folder".into()
            ))
        );
    }

    #[cfg(unix)]
    #[test]
    fn stops_a_builder_that_takes_too_long() {
        let dir = tempfile::tempdir().expect("tempdir");
        let bin = script(dir.path(), "sleep 30");
        let started = Instant::now();
        let result = build(dir.path(), &setup(Some(bin), Duration::from_millis(200)));
        assert!(matches!(result, Err(DesignSystemError::BuilderFailed(_))));
        assert!(started.elapsed() < Duration::from_secs(10));
    }

    #[cfg(unix)]
    #[test]
    fn says_so_when_the_crate_or_the_program_is_missing() {
        let dir = tempfile::tempdir().expect("tempdir");
        let missing_crate = Setup {
            repo_root: dir.path().to_path_buf(),
            binary: None,
            timeout: BUILD_TIMEOUT,
        };
        assert!(matches!(
            build(dir.path(), &missing_crate),
            Err(DesignSystemError::BuilderMissing(_))
        ));
        let missing_bin = setup(Some(dir.path().join("nope")), BUILD_TIMEOUT);
        assert!(matches!(
            build(dir.path(), &missing_bin),
            Err(DesignSystemError::BuilderMissing(_))
        ));
    }
}
