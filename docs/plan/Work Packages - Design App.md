---
title: Work Packages - Design App
tags: [plan, design]
status: live
---

# Work Packages: Design App (P-001)

**Problem:** [P-001](Problem%20Table.md). The owner wants one design app made of OpenPencil, Open Design and the Design Studio, usable by Friday morning, 2026-12-11. The Next Agent fork (ADR-0022, NA-02 and later) is paused until then.

**Owner's answers (2026-12-10):**
1. Base app: **OpenPencil** (fork of v0.18.0). Open Design and the Design Studio are added into it.
2. Friday must-haves: **a first working version of the combined app**, **AI directions**, **Design system**, and **clickable app prototypes**.
3. Code lives **inside this repository**, at `apps/design`.
4. Built by **Claude agents**; the orchestrator reviews each task.

**Done for the owner:** one app, opened with one command, that edits designs on the OpenPencil canvas; turns a prompt into 3–5 critiqued designs from Open Design, each importable as editable layers; loads a design system (scanned from a project or picked from Open Design's brand library) as OpenPencil variables; and makes a clickable prototype of an app that plays inside the app.

**Out of scope until after Friday:** live edit of a running web app (proxy, codemod), HTML-to-framework export, a packaged installer, restyling OpenPencil's screens to our design system, the Next Agent fork and audit.

**Sources (pin these):**

| Upstream | Pin | Licence | Use |
|---|---|---|---|
| [OpenPencil](https://github.com/open-pencil/open-pencil) | v0.18.0 (`f70c35a`) | MIT (`packages/cloud`: Apache-2.0) | Copied into `apps/design`; we change it |
| [Open Design](https://github.com/nexu-io/open-design) | `7a50edc` (v0.27.4) | Apache-2.0 | Git submodule at `vendor/open-design`; run unchanged as a local server |
| Design Studio | this repo, `crates/design` | ours | Design-system builder, sandbox rules |

## Shared rules for every task

- Follow `AGENTS.md` here and OpenPencil's `AGENTS.md` plus each folder's guide in `apps/design`. UI strings go through OpenPencil's i18n; settings forms use VeeValidate + Valibot; secrets use `CredentialManager`; child processes use the existing spawn helpers.
- Open Design's server listens on `127.0.0.1` only, with an `OD_API_TOKEN` generated per run, and its analytics/telemetry switched off.
- Every model call goes through settings the owner already has (local OpenAI-compatible endpoint, Claude Code, or Hermes). No new paid provider, no key in code or logs.
- One branch per task, `design/<task-id>-<slug>`, from the previous task's branch where it depends on it. Focused tests first, then the gates, an independent review, and a PR. Never merge without the owner.
- Skills for agents: `task-pipeline` (flow), `engineering:testing-strategy`, `engineering:code-review`, `simplify`.

## DSG-01 — Bring OpenPencil into `apps/design` and run it

- **Model:** Sonnet. **Depends on:** —.
- **Files:** new `apps/design/**` (copy of OpenPencil v0.18.0 without `.git`), `upstream.lock.json`, `NOTICE.md`, root `.gitignore`. Avoid `apps/desktop`, `crates/**`.
- **Steps:**
  1. Copy the tagged source into `apps/design`; keep `LICENSE`, `LICENSES/`, `REUSE.toml`.
  2. Record the pin, licence and "copied, changed locally" in `upstream.lock.json` and `NOTICE.md`.
  3. `bun install`, `bun run build:packages`, `bun run dev`, then `bun run tauri dev`; fix only what our checkout needs (paths, ignore rules).
  4. Configure the AI chat for the owner's local OpenAI-compatible endpoint through the app's own settings (no keys committed).
  5. Write `apps/design/RUN.md` with the exact commands.
- **Acceptance:** the desktop window opens; a rectangle and text can be drawn and saved as `.fig`; the AI chat answers and creates a shape using the local model.
- **Tests:** OpenPencil's own `bun run test` (unit) passes or failures are listed as pre-existing upstream ones; record the result.
- **Risk:** large copy (about 11k files); Rust + WASM toolchain needed; install downloads pinned Skia/Taffy binaries.

## DSG-02 — Add Open Design as a local server the app starts

- **Model:** Sonnet. **Depends on:** — (runs in parallel with DSG-01; hooks into the app in DSG-03).
- **Files:** `.gitmodules`, `vendor/open-design` (submodule at `7a50edc`), new `apps/design/scripts/open-design.mjs` (start/stop/health), `upstream.lock.json`, `NOTICE.md`.
- **Steps:**
  1. Add the submodule at the pin. Do not change its files.
  2. Script: install with Corepack pnpm on Node 24, build the daemon, start it on `127.0.0.1` on a free port with a fresh `OD_API_TOKEN`, telemetry off; print port and token to the parent only; stop on exit.
  3. Confirm a run end to end: `POST /api/runs` → SSE `/api/runs/:id/events` → result package with HTML artifacts, using the owner's detected agent CLI or OpenAI-compatible endpoint.
  4. Note in `RUN.md` which agent/provider Open Design picked and how to change it.
- **Acceptance:** one command starts the server, a scripted run returns at least one HTML design, and the server stops when the script exits. Nothing listens on a non-loopback address.
- **Tests:** a Node test that starts the server, checks `/api/health` (or the real health route), refuses a request without the token, and stops it.
- **Risk:** Node 24 + pnpm toolchain beside Bun; analytics default must be verified off.

## DSG-03 — "AI directions" panel

- **Model:** Opus. **Depends on:** DSG-01, DSG-02.
- **Files:** `apps/design/src/components/directions/*` (new panel), `apps/design/src/components/editor/EditorWorkspace.vue` (mount it), `apps/design/src/app/directions/*` (client for the Open Design server), `apps/design/packages/core/src/tools/create/html.ts` + registry entry (new `import_html` tool using `readHTMLDocument`), i18n files, Tauri side to start/stop the DSG-02 server with the app.
- **Steps:**
  1. The app starts the Open Design server on launch and stops it on quit; status shows in the panel.
  2. Panel: prompt box, number of directions (3–5), optional design system; sends a run, streams progress.
  3. Show each returned design as a sandboxed preview card with its critique scores (Open Design's five dimensions).
  4. "Import" turns a design into editable layers on a new page via `import_html`; the same tool is available to the AI chat and MCP.
- **Acceptance:** the owner types "login screen for a banking app", gets 3–5 cards with scores within a few minutes, and imports one; its text, frames and colours are editable layers.
- **Tests:** unit tests for the client (run creation, SSE parsing, error and timeout states) and for `import_html` (simple HTML → expected node tree); preview iframe has `sandbox` without `allow-same-origin` and a strict CSP (rules from `crates/design/src/sandbox.rs`).
- **Risk:** HTML import fidelity (Blitz engine); long runs on a local model — show progress and allow cancel.

## DSG-04 — "Design system" panel

- **Model:** Sonnet. **Depends on:** DSG-01 (brand list needs DSG-02).
- **Files:** `apps/design/src/components/design-system/*`, `apps/design/src/app/design-system/*`, Tauri command that runs the Design Studio builder (`crates/design`, `examples/design_system.rs`) on a chosen folder, i18n files.
- **Steps:**
  1. "Scan a project": pick a folder; run the builder; read its `tokens.css`; convert custom properties to DTCG; load with OpenPencil's `import_design_tokens` into a new variable collection.
  2. "Pick a brand": list Open Design's `design-systems/*/DESIGN.md`; turn the chosen one's colours, type and spacing into DTCG; load the same way.
  3. Show the resulting collection; the AI directions panel can pass the chosen system to its runs.
- **Acceptance:** scanning `apps/desktop` of this repo creates variables matching its `tokens.css`; picking a brand creates its colour and type variables; shapes can bind to them.
- **Tests:** converter unit tests (CSS custom properties → DTCG, DESIGN.md → DTCG) with fixtures; builder invocation error cases (no folder, no CSS).
- **Risk:** the builder needs a Rust toolchain at run time; if too slow, ship a prebuilt binary in a later task.

## DSG-05 — Clickable app prototypes

- **Model:** Sonnet. **Depends on:** DSG-02, DSG-03.
- **Files:** `apps/design/src/components/prototype/*`, `apps/design/src/views/PrototypeView.vue` + route, client from DSG-03, i18n files.
- **Steps:**
  1. "Make prototype" from a prompt or from a chosen direction asks Open Design for a multi-screen web or mobile prototype (its prototype templates).
  2. Play it in a sandboxed player inside the app (device frame for mobile), links between screens work.
  3. "Import screens" brings each screen onto the canvas as a frame via `import_html`.
  4. Save the prototype HTML next to the open document.
- **Acceptance:** the owner asks for "a 3-screen to-do mobile app", clicks through its screens in the player, and imports the screens as frames.
- **Tests:** player sandbox rules; navigation stays inside the player; saving and reopening works.
- **Risk:** prototypes are HTML, not OpenPencil prototype links (OpenPencil has none yet); imported frames are static.

## DSG-06 — One-command start, docs, review and PR

- **Model:** Sonnet. **Depends on:** DSG-03, DSG-04, DSG-05.
- **Files:** `apps/design/RUN.md`, root `Makefile` or `package.json` script `design`, `docs/adr/ADR-0023 …`, `docs/plan/Task Tracker.md`, `docs/plan/Problem Table.md`, `docs/plan/UiTestResults.md`.
- **Steps:**
  1. One command (`make design`) installs what is missing and opens the app with the Open Design server.
  2. Walk the four acceptance checks above on the real app; record screenshots in `UiTestResults.md`.
  3. ADR-0023 records the decision to pause the fork and build the design app on OpenPencil.
  4. Independent review of the whole change; fix findings; open the PR for the owner.
- **Acceptance:** from a fresh clone, `make design` opens the app and all four must-haves work; PR open with evidence.
