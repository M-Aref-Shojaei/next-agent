---
title: ADR-0020 Extending Hermes for Next Agent (HB-01-A)
tags: [adr, hermes, plugin, feature-packs, next-agent]
status: proposed
---

# ADR-0020 Extending Hermes for Next Agent (work package HB-01-A)

- **Status:** proposed (owner approval pending) · **Date:** 2026-12-08 · **Package:** HB-01-A (read-only investigation, one new document)
- **Hermes revision inspected:** `a6d60eda2aa6d0bf59189a79647ca8e35600a141` (v0.23.6, detached `HEAD` at `~/.hermes/hermes-agent`, commit date 2026-12-01). Every citation below is `file:line` at revision `a6d60eda`.
- **Method:** source only, read-only. No `~/.hermes/auth.json`, no `config.yaml` values, and no credential material was read or printed. Where Hermes does **not** provide something, this ADR says so plainly rather than inferring it. Line counts in §7 are estimates (±20%).

## Context

[[ADR-0019 Next Agent Is Hermes Plus On-Demand Feature Packs]] fixed the shape of the product: Next Agent is **Hermes Agent plus a "Next Agent" plugin plus on-demand feature packs** (e.g. Design = OpenPencil + Open Design). ADR-0019 deferred three things to HB-01-A ("Not yet verified"):

- whether a Hermes plugin can show another app's screen inside the Hermes desktop app or dashboard;
- whether a plugin can download and install an app on demand, and on which platforms;
- whether a plugin can take part in project creation.

This document answers those three and the four further questions the owner posed, all from the Hermes source at the revision above. It records what is **possible** before anything is built. No Hermes file was modified.

## 1. Screens: how a plugin adds a screen, tab, or panel, and shows another local app

**Plain statement:** A plugin adds UI on **two** surfaces. On the **desktop app** (Electron) it contributes React routes/panes/settings-pages through the `@hermes/plugin-sdk` `ctx`, and it can embed another local web app in a security-reviewed opaque-origin iframe. On the **web dashboard** (web server) it contributes a manifest-declared tab plus an optional FastAPI `api` router and `window.registerSlot(...)` components, and can embed a local app in a normal browser `<iframe>`. The desktop surface is the stronger, more security-reviewed one.

### Desktop app (Electron)

- A desktop plugin is a `desktop/plugin.js` (ESM) evaluated by `apps/desktop/src/contrib/runtime-loader.ts`. The loader's own security note is explicit and should be read before relying on it (rev `a6d60eda`, `apps/desktop/src/contrib/runtime-loader.ts:18-35`):

  > "SECURITY — this is NOT a capability boundary. A loaded plugin is evaluated as ESM in the renderer realm with FULL app authority: the React singleton, the whole SDK (`host.request` gateway RPC, `ctx.rest`, storage, `navigate`). The isolation here is *error* isolation only (ContribBoundary, isolated listeners) — a plugin can't crash the app, but it can do anything the app can."

  Trust for a catalog install "comes from admission (human review of an exact pinned SHA + the static lint in `hermes_cli/plugin_validate_desktop.py`)". The **import allowlist is the one runtime tripwire** — "a plugin cannot pull a second stage from a URL" (rev `a6d60eda`, `apps/desktop/src/contrib/runtime-loader.ts:33-35`). A **remote** source "must NOT reuse this pipeline as-is: it needs a real boundary (iframe/worker + CSP + capability gating)".

- The `ctx` surface a plugin uses to add UI (rev `a6d60eda`, `apps/desktop/src/contrib/plugin.ts:121-192`): `registerMany` (`:121`), `registerSettingsPage` (`:125`), `runAction` (`:175`), `preview` (PluginPreview, `:182`), `storage` (PluginStorage, `:184`), `files` (PluginFiles, `:189`), `i18n` (PluginI18n, `:192`). The concrete wiring is at `apps/desktop/src/contrib/plugin.ts:391-405` (`registerMany: cs => track(registry.registerMany(...))`, `registerSettingsPage`, `preview: createPluginPreview(pluginId, capabilities)`, `storage: createPluginStorage(pluginId)`, `files: createPluginFiles(pluginId)`, `i18n: createPluginI18n(pluginId, track)`).

- The `@hermes/plugin-sdk` is `apps/desktop/src/sdk/index.ts` (1,989 lines): `host.state.*` (read-only), `host.*` actions, `host.request` (gateway JSON-RPC), and a `ui.*` design language. It re-exports shared helpers, e.g. `compactNumber` (`apps/desktop/src/sdk/index.ts:1952`) and `APPROVAL_RESPOND_TIMEOUT_MS` (`:1956`).

- **Embedding another local app in a frame** — the reviewed primitive is `SandboxedFrame` (rev `a6d60eda`, `apps/desktop/src/components/ui/sandboxed-frame.tsx`):
  - default sandbox is `allow-scripts` only (`:11` `SANDBOXED_FRAME_DEFAULT_SANDBOX = 'allow-scripts'`);
  - sandbox tokens are an **allowlist**, not a blocklist (`:29` `ALLOWED_SANDBOX_TOKENS`); `allow-same-origin` is deliberately **excluded** because it "re-opens cookies" (`:20`);
  - only `data:` / `http:` / `https:` `src` schemes are allowed (`:55` `ALLOWED_SRC_SCHEMES = new Set(['data:', 'http:', 'https:'])`);
  - `srcdoc`, `name`, and `allow` (Permissions-Policy) are **not** exposed (`:55-60`, `:85-87`), and the component sets `referrerPolicy="no-referrer"`;
  - `sanitizeFrameSandbox()` lowercases and filters to the allowlist (`:43-49`).
  - This is the primitive for "show a local web app in a frame".

- A loopback HTTP **embed host** already exists for third-party embeds (e.g. YouTube): `apps/desktop/electron/embed-host.ts:1-113` — `startEmbedHost()` on `127.0.0.1:0`, CSP `default-src 'none'; frame-src https://www.youtube-nocookie.com`, Host-header validation, `youtubeWrapperFor()`.

- **Running JS inside a preview page** — `apps/desktop/src/contrib/plugin-preview.ts:1-97`: `ctx.preview.executeJavaScript`, gated by the capability `preview.executeJavaScript` **and** per-origin user consent (`ensurePreviewScriptConsent`, `originGuarded()` injection, `STRICT_PROLOGUE` regex). So a pack can drive a local preview page, but only after the owner consents per origin.

- **Limits:** opaque origin by default; no `allow-same-origin`; no `srcdoc`/`name`/`allow`; `http(s)/data` schemes only (rev `a6d60eda`, `apps/desktop/src/components/ui/sandboxed-frame.tsx:11-87`). A plugin cannot escape to a second stage from a URL (import allowlist, `apps/desktop/src/contrib/runtime-loader.ts:33-35`).

### Web dashboard (web server)

- Dashboard plugins are discovered by `hermes_cli/web_server_dashboard.py`: `_safe_plugin_api_relpath()` (GHSA-5qr3-c538-wm9j path-traversal fix), `_dashboard_plugin_search_dirs()` (user + bundled roots, profile-aware), `_dashboard_plugin_entry()` (tab path / position / override / hidden). Manifest markers are `plugin.yaml`, `plugin.yml`, `plugin.json`, `dashboard/manifest.json`.
- **Concrete example** (rev `a6d60eda`, `plugins/kanban/dashboard/manifest.json`): `name: "kanban"`, `tab.path: "/kanban"`, `entry: "dist/index.js"`, `api: "plugin_api.py"`.
- A dashboard tab's JS bundle can populate slots via `window.registerSlot(pluginName, slotName, Component)` (rev `a6d60eda`, `hermes_cli/web_server_dashboard.py:607`).
- The `api` field is a FastAPI router, e.g. `plugins/kanban/dashboard/plugin_api.py` (~87 KB: board/task/comment/link/attachment CRUD, diagnostics, active workers, runs, WebSocket upgrade auth, SQLite-backed). It is **imported as a Python module**, so it is arbitrary code execution by design — which is exactly why the `api` path is strictly validated to reject absolute paths and `../` traversal (rev `a6d60eda`, `hermes_cli/web_server_dashboard.py`, `_safe_plugin_api_relpath`). **Import is also gated on enablement:** a user plugin's Python `api` is imported only when the plugin is in `plugins.enabled` and not in `plugins.disabled` (rev `a6d60eda`, `hermes_cli/web_server_dashboard.py:1001-1013`, `_plugin_api_mount_skip_reason`; `:1239-1247`, `_mount_plugin_api_routes`; GHSA-mcfc-hp25-cjv7), and a **project** plugin's `api` is **never** auto-imported — it can extend the dashboard UI via static JS/CSS only (rev `a6d60eda`, `hermes_cli/web_server_dashboard.py:1006,1241-1244`; GHSA-5qr3-c538-wm9j).
- **Embedding a local web app in the dashboard** is a normal browser `<iframe>` to a local `http://` URL, subject to the **page's** CSP and the **target's** `X-Frame-Options` / CSP `frame-ancestors`. Hermes does **not** ship a dedicated dashboard iframe primitive the way the desktop app ships `SandboxedFrame`; the desktop one is the reviewed, allowlisted component.

**Answer to ADR-0019 question (can a plugin show another app's screen inside Hermes?):** Yes. Desktop: via `SandboxedFrame` (opaque origin, allowlisted) and/or `ctx.preview.executeJavaScript` (consent-gated). Dashboard: via a normal `<iframe>` (no reviewed Hermes primitive; relies on browser CSP + the app's frame policy).

## 2. Installing: plugins, skills, MCP tool connections, and on-demand external apps

**Plain statement:** Hermes has first-class, review-gated install paths for **plugins**, **skills**, and **MCP tool connections**. It also **already downloads + checksum-verifies + supervises a pinned external runtime (llama.cpp)** — `hermes_cli/local_runtime/` — which is the exact pattern a pack installer should copy. A plugin **can** download and install an external app on demand (checksum-pinned, **not** self-updating) and start/stop it, but it must go through Hermes's approval and pinning gates, and there is **no** dedicated `ctx` "spawn a supervised long-running process" API — the llama.cpp supervisor is core code a pack would reimplement (or reuse `pm`).

### Plugins

- Command surface: `hermes plugins install/update/remove/list` (rev `a6d60eda`, `hermes_cli/plugins_cmd.py`). Desktop-plugin install from Git: clone → staged copy → rename into `desktop-plugins/`, with `_checked_name()` blocking Windows device names/paths/leading-dots/>128 chars and `_resolve_source()` honoring a catalog SHA pin (rev `a6d60eda`, `hermes_cli/desktop_plugin_install.py`).
- **Unified package halves:** the agent half lives in `<hermes home>/plugins/<name>/`, the desktop half in `<hermes home>/desktop-plugins/<name>/`, marked by `.hermes-package.json`; a `.hermes-origin.json` records origin; a `ROOT_WRITER` threading lock serializes all writers; publication is **staged** (copy → rename); the tree is capped at `TREE_MAX_BYTES = 64MB` (rev `a6d60eda`, `hermes_cli/desktop_plugin_halves.py`).
- **Catalog admission policy** (rev `a6d60eda`, `plugin-catalog/README.md:13-193`):
  - **Exact 40-hex SHA pins are mandatory**; branches/tags/short SHAs are rejected (`:17-19`).
  - **No self-updating code** (`:20-23`) — but "`a separate third-party tool pinned by checksum is not a self-updater`; a maintainer allows such a file by repo, pinned sha and file hash" (`:26-29`).
  - **Desktop plugins stay inside the SDK surface** — no prototype patching, no `eval`/`new Function`, no `import()` except `@hermes/plugin-sdk`/`react*`, no script-tag injection, no reaching into app internals (`:51-64`).
  - **No runtime overrides of Hermes core** — a plugin may not replace/wrap/rebind core functions, methods, module attributes, or `sys.modules[...]` (`:69-78`).
  - The **install scanner runs at admission**; a catalog install at the pinned SHA accepts `caution` without a prompt (`:44-49`).
  - A binary a user's machine fetches at setup is allowed "**only from the upstream tool's official source, pinned by checksum**, and disclosed" — never bundled, never from an unofficial mirror (`:163-166`).
- **Catalog entry shape** (rev `a6d60eda`, `plugin-catalog/README.md:200-224`; concrete example `plugin-catalog/spotify.yaml:1-28`): `name`, `repo`, `sha`, `subdir`, `description`, `maintainer`, `tier: official|verified|community`, `category`, `requires_hermes`, `version`, `image`, `docs_url`, `platforms`, `onboarding` (Desktop onboarding card, official/verified only), `default` ("installed and enabled once in every home (official or verified entries only)"), `known_issues`, `capabilities`.
- Enable/disable: `plugins.enabled`/`plugins.disabled` in config (disable wins); a security scan runs on install (`plugins.scan_on_install`).
- **Auto-install of a feature that left core** — the `LEFT_CORE` mechanism: a row in `hermes_cli/left_core_migration/rows.py:141` (`LEFT_CORE`) is installed and converted **once per home** on `hermes update` and agent/gateway start for homes that used it; `_left_core_scoped` and `_left_core_installed` config markers make each step idempotent (rev `a6d60eda`, `plugins/AGENTS.md:37-50`; e.g. Home Assistant → `plugin-catalog/homeassistant.yaml`, Spotify → `plugin-catalog/spotify.yaml`, Singularity → `plugin-catalog/singularity.yaml`). This is the already-supported pattern for "one installer adds a plugin at the same time."

### Skills

- `hermes skills` CLI: `get_disabled_skills()`/`save_disabled_skills()` (rev `a6d60eda`, `hermes_cli/skills_config.py:28-47`); **`ESSENTIAL_SKILLS` cannot be disabled** from any surface (`:34,46-47`); bundled skills are seeded by `python -m tools.skills_sync` (rev `a6d60eda`, `setup-hermes.sh:274`).

### MCP tool connections

- MCP servers are added/managed via the `mcp.servers.add` RPC and `tools/mcp/discovery.py`. A plugin can call a **configured** MCP server through `ctx.call_mcp(server, tool, args, timeout)`, gated by a **per-server allowlist** `plugins.entries.<id>.mcp_allowlist` (default-deny) (rev `a6d60eda`, `hermes_cli/plugins_context.py:327-356`, allowlist at `:382-391`).
- On the owner's machine, OpenPencil is already connected to Hermes as a tool connection (ADR-0019 Context).

### Download + verify + start/stop an external app (the pack-installer pattern)

The managed **llama.cpp** runtime is the template a pack installer should follow (rev `a6d60eda`):

- **Pinned binary selection** (`hermes_cli/local_runtime/binaries.py`): `BACKEND_PACKAGES` maps cuda/vulkan/metal/hip/cpu → `llamacpp-*` (`:20-25`); `runtimes_root()` = `<root>/runtimes/llamacpp` (`:40`); `pinned_tag()` via `pm.Lockfile` (`:47-48`); `select_backend()` — macOS→metal, nvidia→cuda, amd/intel→vulkan, else cpu (`:54-63`); `ensure_engine()` → `pm.ensure(...)` (`:244-249`).
- **Bootstrap + supervision** (`hermes_cli/local_runtime/bootstrap.py`): `ensure_local_runtime(config)` (`:410`); `models_dir()` = `<root>/models` (machine-scoped, **not** profile-scoped) (`:57`); idle sweeper `_SWEEP_EVERY_S = 120` / `_start_idle_sweeper()` (`:509-513`); `atexit.register(shutdown_local_runtime)` (`:35-37`); process-local singleton.
- **Endpoint resolution** (`hermes_cli/local_runtime/endpoint.py:1-65`): `resolve_llamacpp_endpoint()` — managed-first → detection-second → boot-race; `child_query()` passes `autoload=false` so a probe does not load a model.
- **The `pm` package** (in-tree) owns pinned-binary downloads with a `pm/lock.json` lockfile and sha256 verification (rev `a6d60eda`, `setup-hermes.sh:48-91` stages pinned uv from `pm/lock.json`, sha256-verified).

**What a plugin half can use to drive this** (rev `a6d60eda`, `hermes_cli/plugins_context.py`): `register_tool` (`:282`), `register_cli_command` (`:496`), `register_command` (`:510`), `register_hook` (`:808`), `spawn_task` (supervised asyncio task, cancelled on unload, `:244-254`), `inject_message`/`post_message`/`apost_message` (progress to a session, `:413-477`), `call_mcp` (`:327`), `state`/`get_config`/`set_config` (durable per-plugin data, `:75-94`).

**Plain statement (limits for Q2):** There is **no** `ctx` method that "spawns a supervised long-running external process." The llama.cpp supervisor (`LlamaServerSupervisor`) is **core code**, not a plugin API. A pack installer must therefore **reimplement** that supervision (download → verify sha256 → stage → publish → start/stop → liveness) in the plugin, or reuse the in-tree `pm` package, and must route the install through the approval gate (catalog rule 12, `plugin-catalog/README.md:112-120`). This is a capability gap, not a prohibition. **A plugin may still start a child process (e.g. via `subprocess`) to run a pack's app** — the install scanner explicitly expects plugins to "spawn subprocesses" (rev `a6d60eda`, `hermes_cli/plugins_install_scan.py:4-5`) — **but** it must be disclosed (catalog rule 13 lists "shell commands" and "long-running background processes" as must-disclose, `plugin-catalog/README.md:117-122`) and must not spawn shell children that inherit YOLO or non-interactive mode to run commands nobody approved (rule 12, `plugin-catalog/README.md:111-116`).

## 3. Projects: taking part in create/open, per-project data, per-project view

**Plain statement:** Hermes has a first-class, **per-profile "project"** (a human-named multi-folder workspace) with a SQLite store and a gateway RPC, but **no dedicated "plugin project hook."** A plugin takes part by calling the project CLI/store or the `projects.*` gateway RPC, keys its own state by project id/slug, and a desktop plugin can change what is shown per project by registering contributions conditionally on the active project.

- **Command surface** (rev `a6d60eda`, `hermes_cli/projects_cmd.py:25-54`): `hermes project create` (`:25`, with `folders`, `--slug`, `--primary`, `--board`, `--use`), `list` (`:34`), `show` (`:42`), `add-folder` (`:43`), `remove-folder` (`:47`), `rename` (`:48`), `set-primary` (`:49`), `use` (`:50`), `archive` (`:52`), `restore` (`:53`), `bind-board` (`:54`).
- **Store** (rev `a6d60eda`, `hermes_cli/projects_db.py`): per-profile SQLite at `$HERMES_HOME/projects.db` (`:24-25`); tables `projects` (`:29`), `project_folders` (`:42`), `project_meta` (`:54`), `discovered_repos` (`:62`); slug regex `^[a-z0-9][a-z0-9\-_]{0,63}$` (`:71`); the store re-applies additive columns idempotently on every open (`:75-133`); `branch_name_for(project, task_id, title)` gives the deterministic branch for a project-linked kanban task (`:480`).
- **Gateway RPC** (rev `a6d60eda`): `projects.list` (`tui_gateway/methods_projects.py:81`) and `projects.create` (`:91`) are registered `@_projects_method`s, with the contract declared in `tui_gateway/contracts/projects_pets.py:69` (`method("projects.list", params=ProfileParams, result=ProjectsPayload)`) and `:89` (`projects.create`). So a **desktop plugin can read project state** via `host.request('projects.list')` and act on `projects.create`.
- **Per-project data (no core change):** a plugin stores its own data in its profile-scoped state facade — `ctx.state` / `PluginState` with `data_namespace` (rev `a6d60eda`, `hermes_cli/plugins_context.py:92-94`) — or `ctx.get_config`/`set_config` (`:75-89`), **keyed by project id/slug**. This needs **no** core change.
- **Per-project data (with a core change):** attaching data to the project row itself means an **additive column in `project_meta`** (the store already re-applies additive migrations, `hermes_cli/projects_db.py:75-133`). That **is** a core-file change and needs owner sign-off and a `LEFT_CORE`-style row.
- **Change what is shown per project:** a desktop plugin registers routes/panes/settings-page (rev `a6d60eda`, `apps/desktop/src/contrib/plugin.ts:121-125,391-405`) **conditionally on the active project**, read through `host.request('projects.list')` / `ctx.rest`; a dashboard plugin declares its tab (`plugins/kanban/dashboard/manifest.json`) and can key its `api` router handlers on the project slug.

**Answer to ADR-0019 question (can a plugin take part in project creation?):** Yes — through the `projects.create` gateway RPC and/or the `hermes project …` CLI (both are public surfaces a plugin half can call). There is **no** dedicated plugin hook that fires "on project created"; a plugin would subscribe to the event bus (`ctx.emit`/`ctx.subscribe`, rev `a6d60eda`, `hermes_cli/plugins_context.py:865-893`) or poll `projects.list`.

## 4. Limits: what a plugin may not do

- **"Plugins never touch core"** (rev `a6d60eda`, `plugins/AGENTS.md:7-17`):

  > "A plugin MUST NOT modify `run_agent.py`, `cli.py`, `gateway/run.py`, `hermes_cli/main.py`, etc. If it needs a capability the framework lacks, widen the **generic** plugin surface (new hook, new ctx method) and have the plugin use it — never hardcode plugin-specific logic into core … A hook with no concrete consumer is speculative infrastructure and is rejected (root)."

- **Plugin host boundary** (rev `a6d60eda`, `plugins/AGENTS.md:118-120`; `hermes_cli/plugin_isolation.py:3`): **host isolation is NOT on by default** — `in_process` is the default and imports every non-bundled plugin into the Hermes process; only when **`plugins.isolation: host`** is set do non-bundled plugins run in a **per-profile host process** with the `ctx` surface as the only door.
- **Native plugin compatibility contract** (summary; canonical text in the docs page) (rev `a6d60eda`, `plugins/AGENTS.md:149`).
- **Desktop surface** (rev `a6d60eda`, `plugin-catalog/README.md:51-64`): "Desktop plugins stay inside the SDK surface" — no prototype patching, no `eval`/`new Function`, no `import()` except `@hermes/plugin-sdk`/`react*`, no script-tag injection, no reaching into app internals. `hermes plugins validate` refuses these at admission.
- **No runtime overrides of core** (rev `a6d60eda`, `plugin-catalog/README.md:69-78`): a plugin may not replace, wrap or rebind core functions, methods, module attributes, or `sys.modules[...]`. The **public-API allowlist** is `hermes_cli/data/plugin_api.json`; `hermes_cli/plugin_compat.py` keeps three inert stubs.
- **Credentials through Hermes** (no plugin-owned credential stores) and **approvals respected** (rev `a6d60eda`, `plugin-catalog/README.md:112-120`).
- **The desktop loader is NOT a sandbox** — it is "FULL app authority" for local/catalog sources; trust comes from **admission** (pinned SHA + `hermes_cli/plugin_validate_desktop.py` static lint), **not** from the loader (rev `a6d60eda`, `apps/desktop/src/contrib/runtime-loader.ts:18-35`). The one runtime tripwire is the import allowlist.
- **The `api` field is a trust decision:** a dashboard plugin's `api` is imported as a Python module (arbitrary code execution by design), so the path is strictly validated against traversal (GHSA-5qr3-c538-wm9j) (rev `a6d60eda`, `hermes_cli/web_server_dashboard.py`, `_safe_plugin_api_relpath`). It is imported **only when the plugin is in `plugins.enabled` and not `plugins.disabled`** (rev `a6d60eda`, `hermes_cli/web_server_dashboard.py:1001-1013`, `_plugin_api_mount_skip_reason`; `:1239-1247`); a **project** plugin's `api` is **never** auto-imported (rev `a6d60eda`, `hermes_cli/web_server_dashboard.py:1006,1241-1244`).

## 5. Installer: how Hermes is installed, and can one installer add a plugin

**Plain statement:** The bootstrap installer installs **Hermes (Python) + bundled skills** on all three platforms; it does **not** itself install plugins. The two routes that let an installer add a plugin — a catalog entry with `default: true`, and a `LEFT_CORE` row — are **not available to us directly**: catalog entries are added *only* via a maintainer-merged PR to the `hermes-agent` repo (rev `a6d60eda`, `plugin-catalog/README.md:14-16`); `official`/`verified` tiers (and therefore `default`/`onboarding`) are set by **Nous maintainers only** (rev `a6d60eda`, `plugin-catalog/README.md:210-211,222-223`); and `LEFT_CORE` is a tuple in a **core file** for features that left core (rev `a6d60eda`, `hermes_cli/left_core_migration/rows.py:141`). Neither route is ours unless Nous accepts our plugin upstream **or** we change Hermes itself. The route that **is** ours: `hermes plugins install` accepts a **Git URL or owner/repo shorthand** that is not in the catalog (rev `a6d60eda`, `hermes_cli/plugins_cmd_install.py:714`, `cmd_install` docstring).

- **User installer (all three platforms):** the Tauri 2 **bootstrap installer** "Installs Hermes Agent on your machine. Drives `scripts/install.ps1` (Windows) and `scripts/install.sh` (macOS/Linux)" (rev `a6d60eda`, `apps/bootstrap-installer/src-tauri/tauri.conf.json:38`, `longDescription`), with bundle targets `app`, `dmg`, `appimage` (rev `a6d60eda`, `apps/bootstrap-installer/src-tauri/tauri.conf.json:41-45`). It picks the right script per OS — `install.ps1` on Windows, `install.sh` otherwise — via `ScriptKind.for_current_os()` / `filename()` (rev `a6d60eda`, `apps/bootstrap-installer/src-tauri/src/install_script.rs:44-56`). Launch settling uses `LAUNCH_INVOKE_BACKSTOP_MS = 35_000` / `LAUNCH_EXIT_GRACE_MS = 10_000` and an idempotent one-shot launch slot (rev `a6d60eda`, `apps/bootstrap-installer/src/lib/launch.ts:22-68`, `LaunchStillOpenError` at `:36`).
- **Developer setup (from a clone — not the macOS user install):** `setup-hermes.sh` — "Hermes Agent Setup Script — THE dev-environment entry point. Sets up the pm-managed development environment from a fresh clone" (rev `a6d60eda`, `setup-hermes.sh:3-5`): stage the pinned uv from `pm/lock.json` (sha256-verified, `setup-hermes.sh:48-91`), run `python -m pm.cli install`, seed bundled skills via `python -m tools.skills_sync` (`setup-hermes.sh:274`), `source ./activate` (`setup-hermes.sh:11`); "`There is no pip fallback tier here on purpose`" (`setup-hermes.sh:13`); `UV_NO_CONFIG=1` (`setup-hermes.sh:41`).

**How a third party NOT in the catalog ships a plugin together with Hermes in one install (from source):**
- **`hermes plugins install` accepts a non-catalog source** — a bare catalog name, **a Git URL, or owner/repo shorthand** (rev `a6d60eda`, `hermes_cli/plugins_cmd_install.py:714`, `cmd_install`). A catalog hit installs the reviewed pinned SHA; "URLs/shorthand are custom sources" and "an explicit different `--ref` is a custom pin" (same docstring).
- **The user sees a security scan and an enable prompt on every install.** The install-time scan is on by default (`plugins.scan_on_install`, rev `a6d60eda`, `hermes_cli/plugins_cmd.py:196-198`); verdicts are safe→proceed, caution→confirmation, dangerous→blocked (`PluginScanBlocked`, rev `a6d60eda`, `hermes_cli/plugins_cmd.py:111,201-211`). A **non-catalog** tree with a `caution` finding prompts for confirmation — only a reviewed-catalog pin accepts `caution` without a prompt (rev `a6d60eda`, `hermes_cli/plugins_cmd.py:207-211`). `enable=None` prompts "Enable now? [y/N]" (rev `a6d60eda`, `hermes_cli/plugins_cmd_install.py:714`, `cmd_install` docstring).
- **It can run unattended:** `--yes-deps` + an explicit `enable` value let "non-interactive installs (SSH automation, CI, Docker entrypoints) finish in one run"; the default without it "stays fail-closed in non-interactive sessions" (rev `a6d60eda`, `hermes_cli/plugins_cmd_install.py:714`, `cmd_install` docstring).
- **A plugin copied into `<hermes home>/plugins/<name>/` (agent half) and `<hermes home>/desktop-plugins/<name>/` (desktop half) is discovered** (rev `a6d60eda`, `hermes_cli/plugins.py:4-7`) but only **loaded** (its `register(ctx)` runs; tools/hooks register) when it is in **`plugins.enabled`** and not in `plugins.disabled` — "`plugins.disabled` is an explicit deny-list that wins over the `plugins.enabled` allow-list" (rev `a6d60eda`, `hermes_cli/plugins_cmd.py:492`; gate at `hermes_cli/plugins.py:620-654`, `_gate_manifest`/`gate_manifest`). The backend `api` is imported under the same gate (rev `a6d60eda`, `hermes_cli/web_server_dashboard.py:1004,1245`).
- **Checks that apply to EVERY plugin however installed:** the `plugins.enabled`/`plugins.disabled` gate (rev `a6d60eda`, `hermes_cli/plugins.py:620-654`; `hermes_cli/web_server_dashboard.py:1004`), the desktop **import allowlist** (rev `a6d60eda`, `apps/desktop/src/contrib/runtime-loader.ts:33-35`), and — when installed via the CLI — the install-time scan (rev `a6d60eda`, `hermes_cli/plugins_cmd.py:201-217`). **Host isolation is NOT one of these** — it applies **only when `plugins.isolation: host` is set** (`in_process` is the default; rev `a6d60eda`, `plugins/AGENTS.md:118-120`; `hermes_cli/plugin_isolation.py:3`).
- **Checks that apply ONLY to catalog-listed plugins:** the human-merged gate (rule 1, rev `a6d60eda`, `plugin-catalog/README.md:14-16`), exact SHA pin (rule 2, `:17-19`), no self-updating (rule 3, `:20-29`), owner-or-major-contributor (rule 5, `:33-41`), declared-capabilities-match (rule 6, `:42-45`), and scanner-at-admission accepting `caution` without a prompt (rule 7, `:46-50`).

**Options, plainly, with cost:**
1. **Our installer drives `hermes plugins install <our-git-url> --ref <COMMIT_SHA> --enable --yes-deps` after Hermes is installed.** The flags are real argparse definitions, not just a docstring: `--ref COMMIT_SHA` ("Install exactly one immutable 40-character Git commit SHA"), `--yes-deps`, `--enable`, `--no-enable` (rev `a6d60eda`, `hermes_cli/subcommands/plugins.py:18-46`). **Pass `--ref` so the plugin is pinned.** Cost: two steps orchestrated by our installer; the plugin stays out of the catalog (no `default`/`onboarding`/`tier`); the install-time scan and the `plugins.enabled` gate still apply; we own the pin. **No Nous involvement, no core change.**
2. **Ask Nous to list it** (a maintainer-merged PR to `hermes-agent`, rev `a6d60eda`, `plugin-catalog/README.md:14-16`). Cost: depends on Nous accepting; only then can we use `default: true`/`onboarding: true` (official/verified tier, `plugin-catalog/README.md:210-211,222-223`) and a `LEFT_CORE`-style auto-install (`hermes_cli/left_core_migration/rows.py:141`). Slow; third-party dependent.
3. **Fork Hermes** and add the auto-install ourselves. Cost: maintaining a fork of a fast-moving project (ADR-0019 Risk); conflicts with "plugins never touch core" (rev `a6d60eda`, `plugins/AGENTS.md:7-17`). Most expensive.

**Answer / recommendation:** Use **option 1** — our installer runs Hermes's own installer (bootstrap installer / `install.sh`) and then `hermes plugins install <our-repo> --ref <COMMIT_SHA> --enable --yes-deps`. The flags are defined in the subcommand parser — `--ref COMMIT_SHA` (exactly one 40-character commit), `--yes-deps`, `--enable`, `--no-enable` (rev `a6d60eda`, `hermes_cli/subcommands/plugins.py:18-46`) — and **our installer must pass `--ref` so the plugin is pinned.** It is already supported (rev `a6d60eda`, `hermes_cli/plugins_cmd_install.py:714`), needs no Nous involvement and no core change, and keeps the pin under our control. Do **not** rely on `default: true` / `LEFT_CORE` in v1; those require Nous (option 2) or a fork (option 3). **On a `caution` scan in a non-interactive install of a non-catalog plugin, the install STOPS:** `caution` → "requires confirmation" (not allowed) unless `force` (rev `a6d60eda`, `hermes_cli/plugins_install_scan.py:484-487`); with no `force` and no interactive `[y/N]` callback available in a non-interactive run, `_scan_plugin_tree` raises `PluginScanBlocked` (rev `a6d60eda`, `hermes_cli/plugins_cmd.py:217-236`), and the non-interactive surfaces' answer to a caution block is "retry with `force`" (rev `a6d60eda`, `hermes_cli/plugins_cmd_install.py:431-432`). `--force` is the way through a `caution` verdict, and in a non-interactive run it is the **only** way through (it does **not** override a `dangerous` verdict — rev `a6d60eda`, `hermes_cli/plugins_install_scan.py:488-490`).

## 6. Interface: what a plugin/theme can change vs what needs a fork

**Plain statement:** A plugin can **add** new screens, tabs, panes, settings pages, locale packs, tools, slash/CLI commands, hooks, middleware, and events on both the desktop app and the dashboard, using the public `ctx`/SDK surface and the design tokens the host already ships. It **cannot** change the app shell, the routing table, the core agent loop, the core tool-registry internals, or the core design-token definitions — those require a fork of a fast-moving upstream.

- **Additive (plugin, no fork):**
  - Desktop routes/panes/settings-page (rev `a6d60eda`, `apps/desktop/src/contrib/plugin.ts:121-125`); the `ui.*` design language from `apps/desktop/src/sdk/index.ts`; `ctx.i18n` locale bundles (`hermes_cli/plugins_context.py:765-806`, `register_locale`/`register_locale_dir`); `ctx.runAction` (`apps/desktop/src/contrib/plugin.ts:175-177`); `ctx.storage`/`ctx.files` (`:184-189`).
  - Dashboard tab + `api` router + slots (rev `a6d60eda`, `plugins/kanban/dashboard/manifest.json`, `hermes_cli/web_server_dashboard.py:607`, `plugins/kanban/dashboard/plugin_api.py`).
  - Tools, slash commands, CLI subcommands, hooks, middleware, system-prompt sections, and the event bus (rev `a6d60eda`, `hermes_cli/plugins_context.py:282-325,496-539,808-811,838-863,865-893`).
  - **Theme:** reuse the host's existing design tokens (recommended — no fork). Add locale via `register_locale`.
- **Needs a fork (not a plugin seam):** the Electron app shell and window management (`apps/desktop/electron/*`), the desktop routing/navigation core, the agent loop (`run_agent.py`), the core tool-registry internals (`tools/registry.py`), the core design-token definitions, and the dashboard server core (`hermes_cli/web_server*.py` core routing). `plugins/AGENTS.md:7-17` forbids a plugin from modifying `run_agent.py`, `cli.py`, `gateway/run.py`, `hermes_cli/main.py`.
- **Risk (ADR-0019):** "changing Hermes's interface could mean maintaining a fork of a fast-moving project. Prefer a plugin or theme. HB-01-A checks what is possible." — this ADR confirms that for the Next Agent screens (Q1) and interface needs (Q6), **a plugin + existing tokens is sufficient; no fork is required.**

## 7. Recommendation: how to build the Next Agent plugin and a pack

**Plain statement:** Ship Next Agent as **one plugin** (agent half + desktop half + a pack-installer module) that we install **from our own repository** with `hermes plugins install <our-repo> --enable --yes-deps` (rev `a6d60eda`, `hermes_cli/plugins_cmd_install.py:714`), after Hermes is installed by the bootstrap installer. The **Design pack** = OpenPencil (already connected on the owner's machine) + Open Design, installed on demand by the agent half's installer (modeled on `local_runtime`) and shown in the desktop app via `SandboxedFrame`. Keep everything inside the public `ctx`/SDK surface. **No core Hermes file is modified.** We do **not** rely on `default: true` / `LEFT_CORE` in v1 — both require Nous (§5 option 2).

### Parts and size estimates (line counts ±20%)

1. **Agent half (Python `register(ctx)`) — ~500–1,000 lines.** Tools `nextagent_decide_packs`, `nextagent_install_pack`, `nextagent_open_pack`; slash command `/nextagent`; the **`on_session_start`** hook (a real valid hook name, rev `a6d60eda`, `hermes_cli/plugins.py:137`, `VALID_HOOKS`) that inspects the active project (`projects.list`) and proposes the missing packs — **there is no hook that fires at project open** (no `on_project_open` in `VALID_HOOKS`, rev `a6d60eda`, `hermes_cli/plugins.py:114-140`), so the plugin inspects the project at `on_session_start` or on demand via a tool; `ctx.spawn_task` for supervised install; `ctx.inject_message`/`post_message` for progress; `ctx.call_mcp` to drive OpenPencil MCP once installed. (rev `a6d60eda`, `hermes_cli/plugins_context.py:282-325,496-539,808-811,244-254,327-356`)
2. **Pack-installer module (in the plugin) — ~200–400 lines.** Download the pack's app from its **official source pinned by checksum** (catalog rule 3, rev `a6d60eda`, `plugin-catalog/README.md:26-29`), verify sha256, stage into a machine-scoped dir, publish (staged copy → rename), start/stop a supervised process — modeled on `hermes_cli/local_runtime/bootstrap.py:410-513` + `binaries.py:244-249` + `endpoint.py:1-65`. Reuse the in-tree `pm` package for pinned downloads where possible (rev `a6d60eda`, `setup-hermes.sh:48-91`) — `pm` **is** a listed public API name a plugin may import (rev `a6d60eda`, `hermes_cli/data/plugin_api.json:91`).
3. **Desktop half (`desktop/plugin.js`) — ~300–600 lines.** A "Next Agent" settings page (`ctx.registerSettingsPage`), a "Feature Packs" pane (`ctx.registerMany`) listing packs with installed/missing state and an Install button (calls the agent half via `ctx.rest`/`runAction`/`host.request`), and each installed pack's screen embedded in `SandboxedFrame`. (rev `a6d60eda`, `apps/desktop/src/contrib/plugin.ts:121-192`, `apps/desktop/src/components/ui/sandboxed-frame.tsx:11-55`)
4. **Pack manifest (per pack, e.g. `design`) — ~20–50 lines.** Pack name, app list (repo + pin + sha256), each app's screen URL, its MCP server (if any). Modeled on the catalog entry shape (rev `a6d60eda`, `plugin-catalog/README.md:200-224`, `plugin-catalog/spotify.yaml:1-28`).
5. **Catalog entry `plugin-catalog/next-agent.yaml` — ~30–50 lines, only if Nous accepts it (§5 option 2).** `tier: official` (set by Nous maintainers only), `default: true` (installed in every home; official/verified tier only), `onboarding: true`, `capabilities`. (rev `a6d60eda`, `plugin-catalog/README.md:210-223`). **Not part of the v1 path** unless Nous lists us.
6. **Tests — ~300–500 lines.** Install/verify/round-trip of one pack; `SandboxedFrame` embed; `/nextagent` command; project-keyed state; approval-gated install.

**Total plugin: ~1,500–3,000 lines** (the agent half + tests dominate). No core Hermes files are modified.

### Decisions the owner still has to make

1. **Pack roster for v1** — Design (OpenPencil + Open Design) is confirmed; Notes/Sources/Workflows are "to be chosen" (ADR-0019 Feature packs table).
2. **Pack app hosting + pinning** — where each pack app is hosted (official repo / CDN / npm) and how it is pinned (git SHA? file sha256? npm version?). Catalog rule 3 requires a maintainer-approved repo + pinned sha + file hash (rev `a6d60eda`, `plugin-catalog/README.md:26-29`).
3. **Pack app form** — web app (loopback `http://`, embedded in `SandboxedFrame`) vs native sidecar (Electron/Tauri) vs MCP-only server. This changes the embedding model (iframe vs separate window vs MCP) and the amount of supervision code.
4. **Who decides the packs** — the LLM (agent half hook) vs a deterministic project-type → pack map, and where the map lives.
5. **Auto-install vs on-demand** — **no longer a conflict.** The **Next Agent plugin** is installed together with Hermes (this ADR §5, option 1), and **each feature pack's app** is installed **on demand** when the owner presses Install (ADR-0019 decision 4). These are two separate things, not a `default: true` vs on-demand contradiction to reconcile.
6. **Approval flow** — does installing a pack require a human approval (catalog rule 12 / `security.approval`)? (rev `a6d60eda`, `plugin-catalog/README.md:112-120`)
7. **Licence + attribution per pack app** — AGENTS.md requires recording upstream repo, pinned revision, license, and attribution. OpenPencil is MIT, Open Design is Apache-2.0 (ADR-0019 Consequences).
8. **Per-project data storage** — key by project id in the plugin's `ctx.state` (no core change) vs an additive `project_meta` column (core-file change + owner sign-off + a `LEFT_CORE`-style row).
9. **Binary download mechanism** — reuse the in-tree `pm` package vs a simpler curl + sha256.
10. **Theme** — reuse existing Hermes design tokens (no fork, recommended) vs a custom theme (fork risk, ADR-0019 Risk).

## Consequences

- **Next Agent = one catalog plugin + one catalog entry + per-pack manifests.** No core fork is required for any of Q1–Q6.
- **One capability is not a first-class plugin API:** "spawn + supervise a long-running external process." The llama.cpp supervisor is core code. A pack installer reimplements it (or reuses `pm`) and must route installs through the approval gate.
- **The desktop plugin surface is "FULL app authority"** for catalog/local sources; trust comes from the pinned SHA + `hermes_cli/plugin_validate_desktop.py` lint, not a sandbox. A **remote** pack app must go through `SandboxedFrame` (opaque origin) or a real iframe/worker + CSP boundary (rev `a6d60eda`, `apps/desktop/src/contrib/runtime-loader.ts:18-35`).
- **The auto-install vs on-demand conflict is resolved:** the **Next Agent plugin** ships together with Hermes (this ADR §5, option 1), and **each feature pack's app** is installed **on demand** when the owner presses Install (ADR-0019 decision 4) — two separate things, not a contradiction to reconcile.

## Not yet verified (stated plainly)

- I did **not** run or read the pack apps themselves (OpenPencil / Open Design); I verified only that Hermes provides the install/verify/supervise pattern (`local_runtime`, `pm`) and the embed primitive (`SandboxedFrame`).
- The exact `X-Frame-Options` / CSP `frame-ancestors` of a **given** pack app's local server is a property of **each pack app**, not of the Hermes source; it must be checked per app before embedding.
- The `pm` package's internal download/verify implementation was not read line-by-line in this pass; I verified it is the pinned-binary authority via `setup-hermes.sh:48-91` and `hermes_cli/local_runtime/binaries.py:47-48,244-249`.
- I did not read `hermes_cli/data/plugin_api.json` in full; I cite it as the public-API allowlist referenced by `plugins/AGENTS.md:149` and `plugin-catalog/README.md:78`.

## Evidence (commands run)

- `git rev-parse HEAD` → `a6d60eda2aa6d0bf59189a79647ca8e35600a141`; `git log -1` → v0.23.6, 2026-12-01; `git status --porcelain` (one untracked `tree/` dir, untouched).
- Directory listings of `~/.hermes/hermes-agent`: `plugins/`, `hermes_cli/`, `apps/`, top-level.
- Read (source only): `AGENTS.md`, `docs/Product.md`, `ADR-0019`, `docs/plan/Implementation Work Packages.md`; `plugins/AGENTS.md`, `plugins/plugin_loader.py`, `plugins/kanban/dashboard/manifest.json`, `plugins/kanban/dashboard/plugin_api.py` (searched); `hermes_cli/{desktop_plugin_install,desktop_plugin_halves,plugins_cmd,projects_cmd,projects_db,skills_config,plugins_context,web_server_dashboard}.py`, `hermes_cli/local_runtime/{__init__,endpoint,bootstrap,binaries}.py`; `apps/desktop/src/contrib/{plugin,runtime-loader,plugin-preview}.ts`, `apps/desktop/src/sdk/index.ts`, `apps/desktop/src/lib/local-preview.ts`, `apps/desktop/src/components/ui/sandboxed-frame.tsx`, `apps/desktop/electron/embed-host.ts`; `apps/bootstrap-installer/src/lib/launch.ts`; `setup-hermes.sh`; `plugin-catalog/{README,spotify}.md/.yaml`.
- **No files modified.** No installs, no network calls, no commits, no pushes, no tracker edits.

## Next unblocker

The owner's decision on **§7.3 (pack app form: web app vs native sidecar vs MCP-only)** now gates the build — it decides whether the Design pack is a `SandboxedFrame` embed, a supervised sidecar, or an MCP server. The auto-install vs on-demand question is **no longer a blocker**: the Next Agent plugin installs together with Hermes and each feature pack's app installs on demand when the owner presses Install (ADR-0019 decision 4).
