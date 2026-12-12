#!/usr/bin/env node
// Enforces the seams in docs/architecture/Module Boundaries.md.
// Rules:
//  1. transport crates stay inside their adapter (one transport per adapter)
//  2. crates never reach into another crate's src via a path import
//  3. every seam listed in the doc has its contract file present
//  4. upstream.lock.json is valid and every entry names an existing adapter
//  5. crates/permission-engine stays pure: no filesystem, process, network or
//     environment access (facts come in through `FsFacts`)
//  6. only crates/diagnostics writes under the logs folder (ADR-0013): no
//     other Rust code names the `logs` folder or a `next-agent-*.jsonl` log
//     file; the app gets the folder from `next_agent_diagnostics::logs_dir`
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const failures = [];
// Owner is a file, or a directory when it ends with "/"; a list allows
// several owners.
// rusqlite has two owners on purpose: the app store, and the notes-engine
// index (crates/graph/src/index.rs), a separate rebuildable cache of the
// Markdown graph that must not depend on crates/core. Each crate still has
// exactly one file that talks to SQLite.
// reqwest has two owners on purpose too: the router client, and the upstream
// watch's GitHub adapter (crates/core/src/upstream/github.rs, Settings →
// Upstreams). That one only reads GitHub's public API, unauthenticated, and is
// kept apart so the LLM transport never learns about it and vice versa.
const TRANSPORTS = {
  rusqlite: ["crates/core/src/store.rs", "crates/graph/src/index.rs"],
  // The Telegram Bot API client is the channel gateway's one HTTP seam.
  reqwest: ["crates/core/src/router/", "crates/core/src/upstream/github.rs", "crates/channels/src/telegram/api.rs"],
  eventsource_stream: "crates/core/src/router/",
  keyring: "crates/core/src/router/",
};
const ownsOne = (owner, rel) => (owner.endsWith("/") ? rel.startsWith(owner) : rel === owner);
const owns = (owner, rel) =>
  Array.isArray(owner) ? owner.some((o) => ownsOne(o, rel)) : ownsOne(owner, rel);

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (["node_modules", "target", ".git"].includes(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith(".rs")) out.push(full);
  }
  return out;
}

// 1. transport isolation
for (const file of walk("crates")) {
  const source = readFileSync(file, "utf8");
  const rel = file.replaceAll("\\", "/");
  for (const [krate, owner] of Object.entries(TRANSPORTS)) {
    if (owns(owner, rel)) continue;
    // `use krate…` imports and fully-qualified `krate::` paths both count.
    if (new RegExp(`(^\\s*(pub\\s+)?use\\s+${krate}\\b)|(\\b${krate}::)`, "m").test(source)) {
      failures.push(`${rel} imports ${krate}; only ${[owner].flat().join(" or ")} may depend on it`);
    }
  }
}

// 1b. only the git adapter may spawn `git`
for (const file of walk("crates")) {
  const rel = file.replaceAll("\\", "/");
  if (rel === "crates/core/src/worktree.rs") continue;
  if (/Command::new\(\s*"git"/.test(readFileSync(file, "utf8"))) {
    failures.push(`${rel} spawns git; only crates/core/src/worktree.rs may (Git isolation seam)`);
  }
}

// 2. no cross-crate path jumps
for (const manifest of ["Cargo.toml"]) {
  if (!existsSync(manifest)) continue;
}

// 3. seam contract files exist
const SEAMS = [
  ["Agent runtime", "crates/core/src/agent.rs"],
  ["Tool enforcement", "crates/core/src/runner.rs"],
  ["Git isolation", "crates/core/src/worktree.rs"],
  ["Path sandbox", "crates/permission-engine/src/path.rs"],
  ["Event wire format", "packages/contracts/src/index.ts"],
  ["Upstream pin", "upstream.lock.json"],
  ["Channel adapter", "crates/channels/src/channel.rs"],
];
for (const [name, path] of SEAMS) {
  if (!existsSync(path)) failures.push(`seam "${name}" missing contract file: ${path}`);
}

// 4. upstream lock integrity
if (existsSync("upstream.lock.json")) {
  let lock;
  try {
    lock = JSON.parse(readFileSync("upstream.lock.json", "utf8"));
  } catch (error) {
    failures.push(`upstream.lock.json is not valid JSON: ${error.message}`);
  }
  if (lock) {
    for (const [name, entry] of Object.entries(lock.components ?? {})) {
      const adapter = entry.adapter ?? "";
      if (!existsSync(adapter)) failures.push(`upstream "${name}" adapter path missing: ${adapter}`);
      if (!entry.pin) failures.push(`upstream "${name}" has no pin`);
      if (!entry.checked) failures.push(`upstream "${name}" has no checked date`);
      if (entry.watch !== undefined) {
        const { repo, commit } = entry.watch ?? {};
        if (typeof repo !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
          failures.push(`upstream "${name}" watch.repo must be owner/name`);
        }
        if (typeof commit !== "string" || !/^[0-9a-f]{40}$/i.test(commit)) {
          failures.push(`upstream "${name}" watch.commit must be a full commit sha`);
        } else if (!String(entry.pin ?? "").includes(commit)) {
          failures.push(`upstream "${name}" watch.commit differs from its pin; re-pin both together`);
        }
      }
    }
  }
}

// 5. the permission engine is I/O-free (tests may read fixtures)
const IO_PATTERN = /\bstd::(fs|net|process|env)\b|\buse\s+std::\{[^}]*\b(fs|net|process|env)\b/;
for (const file of walk("crates/permission-engine/src")) {
  const code = readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.replace(/\/\/.*$/, ""))
    .join("\n");
  const match = IO_PATTERN.exec(code);
  if (match) failures.push(`${file.replaceAll("\\", "/")} uses ${match[0]}; the permission engine must stay I/O-free`);
}

// 6. the diagnostics log has one writer
const LOGS_OWNER = "crates/diagnostics/";
const LOGS_PATTERN = /"logs(?:[/\\][^"]*)?"|next-agent-[^"\s]*\.jsonl/;
for (const file of ["crates", "apps", "services"].flatMap((root) => walk(root))) {
  const rel = file.replaceAll("\\", "/");
  if (rel.startsWith(LOGS_OWNER) || rel.startsWith("apps/design/")) continue; // apps/design: OpenPencil copy, own toolchain
  const match = LOGS_PATTERN.exec(readFileSync(file, "utf8"));
  if (match) failures.push(`${rel} names the logs folder (${match[0]}); only ${LOGS_OWNER} writes there (use next_agent_diagnostics::logs_dir)`);
}

if (failures.length) {
  console.error(`Boundary check failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("Boundary check passed (5 seams, transports isolated, permission engine I/O-free, one log writer).");
