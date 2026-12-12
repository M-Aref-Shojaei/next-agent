#!/usr/bin/env node
// One command to run the design app from a fresh clone (apps/design, DSG-06).
//
//   node scripts/design.mjs desktop   # make design: the Tauri app in dev
//   node scripts/design.mjs web       # make design-web: Vite + the Open Design server
//
// Checks the toolchain (prints the install command, never installs), inits the
// vendor/open-design submodule, runs `bun install` and `bun run build:packages`
// only when their inputs changed (a stamp in apps/design/node_modules), builds
// the Open Design daemon once, applies the Swift workaround from
// apps/design/RUN.md on macOS when the compiler needs it, then starts the app.
// DESIGN_FORCE=1 redoes the install and package build.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const NODE_MAJOR = 24;
export const BUN_VERSION = "1.4.4";
export const IDENTIFIER = "dev.nextagent.design";
export const VITE_ORIGIN = "http://localhost:1420";
// Swift 6.4 and later puts the library where swift-rs does not look (apps/design/RUN.md).
const SWIFT_NEEDS_SHIM_FROM = [6, 4];
const SERVER_START_TIMEOUT_MS = 15 * 60_000;
const STOP_WAIT_MS = 15_000;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const APP = join(ROOT, "apps", "design");
const SERVER = join(APP, "tools", "dev", "open-design", "src", "server.ts");
const STAMP_DIR = join(APP, "node_modules", ".next-agent");

export const NODE_INSTALL = `Node ${NODE_MAJOR} is required. Install it with: brew install node@${NODE_MAJOR} && brew link --overwrite node@${NODE_MAJOR}   (or: nvm install ${NODE_MAJOR})`;
export const BUN_INSTALL = `Bun ${BUN_VERSION} is required. Install it with: curl -fsSL https://bun.sh/install | bash -s "bun-v${BUN_VERSION}"   (then: export PATH="$HOME/.bun/bin:$PATH")`;

/** The problems with the node and bun versions, each with the command that fixes it. */
export function toolchainProblems({ nodeVersion, bunVersion }) {
  const problems = [];
  if (Number(String(nodeVersion ?? "").split(".")[0]) !== NODE_MAJOR) problems.push(NODE_INSTALL);
  if (bunVersion !== BUN_VERSION) problems.push(BUN_INSTALL);
  return problems;
}

/** Whether `swift --version` output names a compiler that needs the swift-rs workaround. */
export function swiftNeedsShim(versionOutput) {
  const match = /Swift version (\d+)\.(\d+)/.exec(versionOutput ?? "");
  if (!match) return false;
  const [major, minor] = [Number(match[1]), Number(match[2])];
  const [needMajor, needMinor] = SWIFT_NEEDS_SHIM_FROM;
  return major > needMajor || (major === needMajor && minor >= needMinor);
}

/** True when the stamp is missing or differs from the current inputs. */
export function isStale(stamp, current) {
  return stamp === null || stamp !== current;
}

function sha(...parts) {
  const hash = createHash("sha256");
  for (const part of parts) hash.update(part);
  return hash.digest("hex");
}

function readStamp(name) {
  const file = join(STAMP_DIR, name);
  return existsSync(file) ? readFileSync(file, "utf8").trim() : null;
}

function writeStamp(name, value) {
  mkdirSync(STAMP_DIR, { recursive: true });
  writeFileSync(join(STAMP_DIR, name), `${value}\n`);
}

function fail(message) {
  console.error(`design: ${message}`);
  process.exit(1);
}

function say(message) {
  console.log(`design: ${message}`);
}

function envWithPath(extra = {}) {
  const dirs = [join(homedir(), ".bun", "bin"), join(homedir(), ".cargo", "bin")].filter(existsSync);
  const path = [...dirs, process.env.PATH ?? ""].join(delimiter);
  return { ...process.env, ...extra, PATH: path };
}

function run(command, args, { cwd = ROOT, env = envWithPath() } = {}) {
  const result = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (result.error) fail(`could not run ${command}: ${result.error.message}`);
  if (result.status !== 0) fail(`${command} ${args.join(" ")} failed (exit ${result.status})`);
}

function output(command, args, env = envWithPath()) {
  const result = spawnSync(command, args, { env, encoding: "utf8" });
  return result.status === 0 ? `${result.stdout}${result.stderr}`.trim() : null;
}

function checkToolchain() {
  const problems = toolchainProblems({
    nodeVersion: process.versions.node,
    bunVersion: output("bun", ["--version"]),
  });
  if (problems.length) fail(`missing toolchain\n  ${problems.join("\n  ")}`);
}

function ensureSubmodule() {
  if (existsSync(join(ROOT, "vendor", "open-design", "package.json"))) return;
  say("initialising the vendor/open-design submodule");
  run("git", ["submodule", "update", "--init", "vendor/open-design"]);
}

function ensureInstalled() {
  const force = process.env.DESIGN_FORCE === "1";
  const lock = sha(readFileSync(join(APP, "bun.lock")), readFileSync(join(APP, "package.json")));
  if (force || !existsSync(join(APP, "node_modules")) || isStale(readStamp("install"), lock)) {
    say("bun install (dependencies changed or first run)");
    run("bun", ["install"], { cwd: APP });
    writeStamp("install", lock);
  }
  // The package build depends on the sources under packages/ as committed, and on the install.
  const tree = output("git", ["rev-parse", "HEAD:apps/design/packages"]) ?? "unknown";
  const built = sha(lock, tree);
  const distReady = existsSync(join(APP, "packages", "std", "dist"));
  if (force || !distReady || isStale(readStamp("packages"), built)) {
    say("bun run build:packages (about a minute)");
    run("bun", ["run", "build:packages"], { cwd: APP });
    writeStamp("packages", built);
  }
}

function ensureOpenDesignBuilt() {
  run(process.execPath, [SERVER, "build"]);
}

/** The environment for the desktop build; on macOS a `swift` first on PATH when Swift needs it. */
function desktopEnv() {
  // The app finds the Open Design server and the Design Studio crate here at run time.
  const env = envWithPath({ NEXT_AGENT_REPO_ROOT: ROOT });
  if (process.platform !== "darwin") return env;
  const version = output("/usr/bin/swift", ["--version"], env);
  if (!swiftNeedsShim(version)) return env;
  const dir = join(STAMP_DIR, "swift-shim");
  mkdirSync(dir, { recursive: true });
  const shim = join(dir, "swift");
  writeFileSync(
    shim,
    `#!/bin/bash\nif [ "$1" = "build" ]; then shift; exec /usr/bin/swift build --build-system native "$@"; fi\nexec /usr/bin/swift "$@"\n`,
  );
  chmodSync(shim, 0o755);
  say("Swift 6.4 or later: using the native build system for swift-rs (apps/design/RUN.md)");
  return { ...env, PATH: `${dir}${delimiter}${env.PATH}` };
}

function exited(child) {
  return new Promise((done) => {
    if (child.exitCode !== null || child.signalCode !== null) done(child.exitCode ?? 1);
    else child.once("exit", (code, signal) => done(code ?? (signal ? 1 : 0)));
  });
}

function stopChild(child, signal = "SIGTERM") {
  if (child.exitCode !== null || child.signalCode !== null) return;
  try {
    child.kill(signal);
  } catch {
    // already gone
  }
}

/** Runs `command` until it exits or a signal arrives; returns its exit code. */
async function runForeground(command, args, options) {
  const child = spawn(command, args, { stdio: "inherit", ...options });
  let interrupted = false;
  const forward = (signal) => {
    interrupted = true;
    stopChild(child, signal);
  };
  process.on("SIGINT", forward);
  process.on("SIGTERM", forward);
  const code = await exited(child);
  process.off("SIGINT", forward);
  process.off("SIGTERM", forward);
  // Stopping on request is a clean stop, whatever code the tool exits with.
  return interrupted ? 0 : code;
}

async function desktop() {
  ensureOpenDesignBuilt();
  say(`starting the desktop app (${IDENTIFIER}); the app starts the Open Design server`);
  return runForeground(
    "bun",
    ["run", "tauri", "dev", "--config", JSON.stringify({ identifier: IDENTIFIER })],
    { cwd: APP, env: desktopEnv() },
  );
}

/** Starts the Open Design server in `serve` mode; resolves with its hand-off line and the child. */
function startServer() {
  const child = spawn(
    process.execPath,
    [SERVER, "serve", "--data-dir", join(STAMP_DIR, "open-design-web", "open-design")],
    {
      env: envWithPath({ OD_ALLOWED_ORIGINS: VITE_ORIGIN }),
      stdio: ["pipe", "pipe", "inherit"],
    },
  );
  return new Promise((done, reject) => {
    let buffer = "";
    const timer = setTimeout(() => reject(new Error("the Open Design server did not start in time")), SERVER_START_TIMEOUT_MS);
    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      const end = buffer.indexOf("\n");
      if (end === -1) return;
      clearTimeout(timer);
      try {
        done({ child, info: JSON.parse(buffer.slice(0, end)) });
      } catch (err) {
        reject(err);
      }
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`the Open Design server exited early (${code})`));
    });
  });
}

async function web() {
  ensureOpenDesignBuilt();
  say("starting the Open Design server");
  const { child: server, info } = await startServer();
  if (info.error) {
    stopChild(server);
    fail(`Open Design server: ${info.error}`);
  }
  say(`Open Design server at ${info.url} (log: ${info.logPath})`);
  // Closing the server's stdin stops the daemon; the Vite dev server forwards /open-design to it.
  const stopServer = async () => {
    server.stdin.end();
    const done = exited(server);
    const timeout = new Promise((resolveTimeout) => setTimeout(resolveTimeout, STOP_WAIT_MS, "timeout"));
    if ((await Promise.race([done, timeout])) === "timeout") {
      stopChild(server, "SIGKILL");
      await done;
    }
  };
  say(`starting Vite at ${VITE_ORIGIN}`);
  const code = await runForeground("bun", ["run", "dev"], {
    cwd: APP,
    env: envWithPath({ VITE_OPEN_DESIGN_URL: info.url, OPEN_DESIGN_TOKEN: info.token }),
  });
  await stopServer();
  return code;
}

async function main(mode) {
  if (mode !== "desktop" && mode !== "web") fail("usage: node scripts/design.mjs desktop|web");
  checkToolchain();
  ensureSubmodule();
  ensureInstalled();
  const code = mode === "desktop" ? await desktop() : await web();
  say(code === 0 ? "stopped" : `stopped (exit ${code})`);
  return code;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv[2]).then(
    (code) => process.exit(code === 130 || code === 143 ? 0 : code),
    (err) => fail(err instanceof Error ? err.message : String(err)),
  );
}
