# Running the design app (OpenPencil v0.18.0)

Copy of OpenPencil v0.18.0 (MIT, commit `f70c35a`). See `upstream.lock.json` and `NOTICE.md` at the repo root.
All commands run from `apps/design`. The app has its own toolchain (Bun), separate from the repo's pnpm.

## One command

From the repository root of a fresh clone:

```sh
make design        # the desktop app (Tauri dev, identifier dev.nextagent.design)
make design-web    # the browser build at http://localhost:1420, with the Open Design server
make design-app    # build "Next Agent Design.app" for this Mac and install it in /Applications
```

`scripts/design.mjs` does the rest. It checks that Node 24 and Bun 1.4.4 are installed and, if not, prints the install command (it never installs them). It then initialises the `vendor/open-design` submodule, runs `bun install` and `bun run build:packages` only when `bun.lock`, `package.json` or `packages/` changed (stamps in `node_modules/.next-agent/`; `DESIGN_FORCE=1 make design` redoes both), builds the Open Design daemon on its first run, and on macOS puts the Swift workaround below on `PATH` when the compiler is 6.4 or later. Rust installs itself on first use through `rust-toolchain.toml`; the first Rust build takes about 5 minutes.

- `make design` starts `bun run tauri dev` with `NEXT_AGENT_REPO_ROOT` set; the app starts the Open Design server when the AI directions or Prototype panel first needs it, and stops it on quit. Ctrl-C closes the app and the Vite server.
- `make design-web` starts the Open Design server (`serve`, with `OD_ALLOWED_ORIGINS=http://localhost:1420`) and `bun run dev` with `VITE_OPEN_DESIGN_URL` and `OPEN_DESIGN_TOKEN` set, so the AI directions and Prototype panels work. Ctrl-C stops both. Its data lives in `node_modules/.next-agent/open-design-web/`, apart from the desktop app's.
- `make design-app` (macOS) does the same setup, then `bun run tauri build` with a local configuration: identifier `dev.nextagent.design`, name "Next Agent Design" (beside an installed OpenPencil), the Next Agent app's icons from `apps/desktop/src-tauri/icons` (also used by `make design`), an ad-hoc signature instead of upstream's Developer ID, no updater artifacts, and only the `.app` bundle. It copies the app to `/Applications` (`~/Applications` when that is not writable), replacing an older copy. The build sets `NEXT_AGENT_LOCAL_REPO_ROOT` to the checkout, which the app compiles in and uses at run time, while that checkout exists, to find the Open Design server and the Design Studio builder. So keep the checkout where it is (the command warns when it is a git worktree, which a cleanup could delete), and run `make design-app` again after pulling changes. A local build turns the built-in updater off, so it never installs upstream OpenPencil over itself, and drops `APPLE_*` signing variables from the build. The new copy goes in beside the old one with `ditto` and then replaces it. A release build takes about 10 minutes the first time.

The sections below are the same steps by hand.

## One-time setup

```sh
# Bun 1.4.4 (the version in package.json "packageManager")
curl -fsSL https://bun.sh/install | bash -s "bun-v1.4.4"
export PATH="$HOME/.bun/bin:$PATH"

cd apps/design
bun install            # postinstall downloads the CanvasKit and Taffy wasm from GitHub; if it fails on a network reset, run it again
bun run build:packages # builds packages/*/dist (about 1 minute)
```

Rust is needed only for the desktop app. `rust-toolchain.toml` pins 1.98.1 plus the wasm32 target; rustup installs both on first use.

## Run in the browser

```sh
bun run dev
```

Open http://localhost:1420/ (Vite dev server).

## Run the desktop app (Tauri v2, macOS)

The desktop crate links two Swift packages through `swift-rs` 1.0.9. With Swift 6.4 the default `swiftbuild` backend puts the library where swift-rs does not look (`could not find native static library SFSymbols`). Put this `swift` wrapper first on `PATH` for the build:

```sh
mkdir -p /tmp/swift-shim && cat > /tmp/swift-shim/swift <<'EOF'
#!/bin/bash
if [ "$1" = "build" ]; then shift; exec /usr/bin/swift build --build-system native "$@"; fi
exec /usr/bin/swift "$@"
EOF
chmod +x /tmp/swift-shim/swift
export PATH="/tmp/swift-shim:$HOME/.bun/bin:$HOME/.cargo/bin:$PATH"

bun run tauri dev                          # dev window, hot reload (starts the Vite server itself)
bun run tauri build --debug --no-bundle    # compile only; binary: target/debug/OpenPencil
```

Command Line Tools are enough; full Xcode is not required. The first Rust build takes about 5 minutes and `target/` grows to about 5 GB.

Single instance: the app uses the identifier `net.dannote.open-pencil`. If the upstream OpenPencil app is already open, a second copy hands over to it and exits at once. To run our build next to it, add `--config '{"identifier":"dev.nextagent.design"}'` to the `tauri` command.

## AI chat with a local OpenAI-compatible endpoint

Use the app's own settings, no code change:

1. Open Settings, then the AI / Models section, and add a model profile.
2. Provider: `OpenAI-compatible` (id `openai-compatible`).
3. Base URL: the server's `/v1` root, for example `http://127.0.0.1:59412/v1`.
4. Model: enter the exact model id as a custom model. Ask the server: `curl http://127.0.0.1:59412/v1/models`.
5. API key: if the server was started without a key, enter any placeholder. If it needs a key (the llama.cpp server on `127.0.0.1:18434` started with `--api-key-file` answers 401 without one), type the key into the profile field yourself. Never commit it.

Local llama.cpp servers seen on this machine (checked with `lsof`): `127.0.0.1:59412` (no key, model alias `Qwen3.8-27B-SuperAdapter.Q4_K_S-Hermes`) and `127.0.0.1:18434` (key required). Ports change between runs; list them with `lsof -iTCP -sTCP:LISTEN -n -P | grep llama`.

## Tests

```sh
bun run test:unit:quick   # unit tests only (no Playwright / e2e)
```

The 13 Git LFS fixtures (`tests/fixtures/*.fig`, `tests/fixtures/fonts/*.ttf`, 148 MB) are not committed here. Without them the tests that open those files fail or skip. To get them, clone `open-pencil/open-pencil` at `v0.18.0`, run `git lfs pull`, and copy the files into the same paths.

## Design system panel (DSG-04)

A toggle in the right panel's header opens a Design system panel beside the canvas. It loads a design system into the document as a variable collection, one undo step, from either source:

- **Scan a project** (desktop app only): the app asks for a folder and runs the Design Studio's builder, `crates/design/examples/design_system.rs`, through `cargo run -q -p next-agent-design --example design_system` from the repository root. It reads the `tokens.css` it writes and converts the custom properties to W3C tokens. Variables: `NEXT_AGENT_REPO_ROOT` (default: the checkout the running app sits in, found at run time; none for an app installed on its own) and `NEXT_AGENT_DESIGN_BIN` (a built copy of the example, run instead of Cargo). The first run compiles the crate, which takes minutes.
- **Pick a brand** (desktop app only): Open Design's brand systems, read from `vendor/open-design/design-systems`. Until that submodule exists, point `OPEN_DESIGN_DIR` at any copy of `design-systems/`. A brand's `tokens.css` is converted when it has one, else what its `DESIGN.md` lists.

Other panels read the chosen system through `selectedDesignSystemId(store)` and `selectedDesignSystemMarkdown(store)` in `src/app/design-system/selection.ts`.

## AI directions panel (DSG-03)

A sparkles toggle in the right panel's header opens the AI directions panel. Give a brief, pick 1 to 5 directions (default 2; each design can take several minutes with a local model) and an agent (default `hermes`, from the agents the Open Design server reports), and press Generate. Each direction is its own Open Design project and run, in parallel, with its own posture (minimal, bold, editorial, playful, corporate). The selected design system's `DESIGN.md` goes with every direction. A card streams progress, can be cancelled, shows the page in a sandboxed frame (`allow-scripts` only, a strict CSP first in the head), opens large, and imports the page to a new canvas page as layers (`import_html`). With "Score each direction" on, a second short turn scores the page on Open Design's five critique dimensions; a failed score reads "not scored".

- **Desktop app**: starts the server the first time the AI directions or Prototype panel asks for it, with `node apps/design/tools/dev/open-design/src/server.ts serve --keep-group` from `NEXT_AGENT_REPO_ROOT` (when host programs are on), in a process group of its own, and stops it on quit: stdin closes, and the group is killed once the script left or after 12 s (3 s on quit). A stop during the first-run install or the health wait stops those too. Data: the app data folder's `open-design/`; log: `logs/open-design-server.log` there. The token reaches only the main window, through the `open_design_server` command; Retry calls `restart_open_design_server`.
- **Browser dev**: start a server by hand and pass it to Vite. The dev server forwards `/open-design` to it and adds the token, which the page never sees:

  ```sh
  OD_ALLOWED_ORIGINS=http://localhost:1420 node tools/dev/open-design/src/server.ts serve   # prints {url, token, logPath}
  VITE_OPEN_DESIGN_URL=<url> OPEN_DESIGN_TOKEN=<token> bun run dev
  ```

- **One real direction from the command line**: `OPEN_DESIGN_URL=<url> OPEN_DESIGN_TOKEN=<token> OPEN_DESIGN_AGENT=hermes bun test tests/app/directions/real.test.ts` (skipped without `OPEN_DESIGN_URL`; add `OPEN_DESIGN_CRITIQUE=1` to score it).

## Clickable prototypes (DSG-05)

A phone toggle in the right panel's header opens the Prototype panel, beside the AI directions panel. It needs the same Open Design server (see the directions section for starting it) and the same agents.

- **Make prototype**: a brief, a platform (mobile or web), and an agent; or "Make prototype from this" on a direction card, which carries that page as the look to keep and the brief of the form. One Open Design project and run asks for 3 to 6 linked HTML files (`index.html` first, shared `style.css`). The web platform follows Open Design's `web-prototype` skill (`skillId` of `POST /api/runs`); the phone platform follows none, as `mobile-app` draws its own device around one screen. The selected design system's `DESIGN.md` goes with the request.
- **Player**: a sandboxed frame (`allow-scripts` only, the directions CSP, no `allow-same-origin`) inside a phone frame for mobile. The frame holds one page at a time (`srcdoc`). Links between screens are rewritten to `data-od-screen` and a script in the page asks the player, which checks the name against the prototype's screens and swaps the page; any other link is dead. A script that sets `location.href`, `location`, or calls `location.assign()` or `location.replace()` (also on `window`, `self`, `top`, `parent`, `document`) is rewritten the same way. Not covered: an aliased `location`, `location['href']`, `+=`, `eval`, and strings that only look like code. Back, forward, restart, and a screen list; Open large shows it in a dialog.
- **Import screens**: each screen goes through the `import_html` tool, the first onto a new page, the others onto it, each wrapped in one frame (a phone screen at 390 px) and laid out in a row with `arrange`.
- **Save and open**: a zip of the files plus `prototype.json` (title, platform, first screen). The desktop app asks where, starting in the folder of the open document; a browser saves through its file picker or downloads. Open a saved prototype takes any such zip, or a zip of linked pages without the manifest.
- **Without a working agent** (Hermes pauses on battery, the others need a sign-in): open a zip. `bun test tests/app/prototype` covers the bundle, navigation, archive, import, and the run against a fake server.

DSG-05 adds `src/app/prototype/`, `src/components/prototype/`, the `prototype` message namespace, a mount and toggle in `src/components/editor/EditorWorkspace.vue`, "Make prototype from this" on `DirectionCard.vue`, and shared pieces taken out of the directions code: `src/app/directions/turn.ts` (one agent turn), `src/app/directions/connection.ts` (server, client, agents), and `OpenDesignServerNotice.vue`. `startRun` takes an optional `skillId`.

## Local changes to the copy

The installed app (`make design-app`) finds the checkout it was built from: `desktop/src/design_system/builder.rs` (`NEXT_AGENT_LOCAL_REPO_ROOT`, read at compile time, used only while that checkout exists), and a Finder-started app finds Cargo for a folder scan: `desktop/src/agents/path.rs` adds `~/.cargo/bin` to the folders it puts on `PATH`.

DSG-07 makes script-driven prototype navigation work (`src/app/prototype/bundle.ts`, `navigation.ts`, `PrototypePlayer.vue`) and defaults AI directions to 2 with a slow-run hint (`src/app/directions/form.ts`, `DirectionsPanel.vue`, the `directions` messages). No upstream files change.

DSG-07 also serves previews from an origin of their own in the desktop app. A `srcdoc` frame takes the editor's policy as well as its own, and the packaged app's `script-src` allows no inline script, so direction and prototype previews ran no scripts in a build (`make design` runs without a window policy, so it never showed). The editor now hands each preview's HTML to `preview_put` and frames `odpreview://localhost/<id>` (`http://odpreview.localhost/<id>` on Windows); `desktop/src/preview.rs` answers with the preview's own policy (`PREVIEW_CSP`) and keeps at most 64 previews (64 MB). The main window's policy only gains `odpreview: http://odpreview.localhost` in `frame-src`. A browser keeps `srcdoc` (`src/app/directions/frame-source.ts`). Upstream files touched: `desktop/src/lib.rs` (module, state, scheme, two commands) and `desktop/tauri.conf.json` (`frame-src`).

DSG-03 adds the AI directions panel: `src/app/directions/`, `src/components/directions/`, `desktop/src/open_design.rs`, the `directions` message namespace, a mount and toggle in `src/components/editor/EditorWorkspace.vue`, the core tool `import_html` (`packages/core/src/tools/create/html.ts`, registered with the other import tools), the `serve` command of `tools/dev/open-design/src/server.ts`, and the `/open-design` dev proxy in `vite/server.ts`. The server and smoke script live in `tools/dev/open-design/` (a tool workspace: `src/`, `tests/`), covered by lint, format and `check:arch`.

DSG-04 adds the Design system panel: `src/app/design-system/`, `src/components/design-system/`, `desktop/src/design_system/`, the `design-system` message namespace, and a mount and toggle in `src/components/editor/EditorWorkspace.vue`. No other OpenPencil source changes. Outside `apps/design`, the repo-root checks skip this folder: `scripts/check-rust-structure.mjs`, `scripts/check-boundaries.mjs` (log folder rule), `scripts/check-log-fields.mjs` and `scripts/test.mjs` (the node test runner would otherwise pick up its Bun tests).

## Name

The app calls itself **Next Agent Design** everywhere it shows its own name: window title, menus, dialogs, setup and messages, in every language. Upstream's own services keep their names, because they are upstream's: OpenPencil Cloud, the OpenPencil team (diagnostics), its GitHub, docs and credits, and the `© OpenPencil` copyright line. Code names, file paths and protocol names are unchanged.

## Prototype from your own screens

Select up to 8 frames on the canvas (shift-click them in order; the first is where the prototype starts), open **Prototype**, press **Use selected screens**, say how they link (for example "Log in goes to Home"), then **Make prototype**. The app exports each frame with the Code panel's HTML export, the agent turns buttons into links without redesigning, and the player clicks through your screens. Images come back into the pages as data URLs. Links are set by what you write, not by drawing arrows.

