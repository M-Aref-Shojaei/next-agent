# Open Design local server

Runs the unmodified [Open Design](https://github.com/nexu-io/open-design) daemon
(Apache-2.0, submodule `vendor/open-design`, pinned to v0.27.4, commit
`7a50edc86d8bfc64dd702b3ebf33b438c4c22ac5`) as a private local service for the
design app. Only the daemon runs, not its Next.js web app and not Electron.

## Commands

```bash
git submodule update --init vendor/open-design   # once

node apps/design/tools/dev/open-design/src/server.ts build    # install and build the daemon (first run only)
node apps/design/tools/dev/open-design/src/server.ts start    # foreground; Ctrl-C stops it
node apps/design/tools/dev/open-design/src/server.ts status   # running <url> pid=<n> | stopped
node apps/design/tools/dev/open-design/src/server.ts stop
# optional: --data-dir <path>; OPEN_DESIGN_ROOT=<checkout> runs another Open Design checkout

node --test apps/design/tools/dev/open-design/tests/server.test.ts   # tests
node apps/design/tools/dev/open-design/src/smoke.ts [--agent <id>]  # real run end to end
```

From code:

```js
import { start } from './server.ts';
const { port, token, url, stop } = await start({ dataDir });
// call `${url}/api/...` with `Authorization: Bearer ${token}`; await stop() when done
```

The first `start` runs `corepack pnpm install --frozen-lockfile` inside the
submodule (Corepack selects the pinned pnpm 10.33.2; about 2 minutes). The
install writes only `node_modules/` and `dist/`, which the submodule's own
`.gitignore` excludes, so `git -C vendor/open-design status` stays clean.

## What the server does

- Binds `127.0.0.1` on a free random port. It passes `--host 127.0.0.1` and `OD_BIND_HOST`.
- Sets a fresh random `OD_API_TOKEN` on every start. The token is returned to the caller only and is never logged or written to disk.
  Upstream skips the token check for loopback peers (`apps/daemon/src/server.ts`), so a tokenless call from this machine still succeeds. The token only protects against non-loopback peers, and nothing listens there.
- Starts the daemon in its own process group. `stop()`, process exit and Ctrl-C kill the whole group.
- Can be stopped at any point of its start. `start({ signal })` stops the first-run install or the daemon it started when `signal` aborts, then rejects. `serve` stops the same way when its stdin closes or it gets SIGINT/SIGTERM while starting.
- `serve --keep-group` is for a parent that made a process group for the script and kills it whole (the desktop app): the install and the daemon stay in that group instead of their own, and the script kills the group as its last act, so what they started does not outlive it even when the parent died.
- Health route: `GET /api/health` (also `/api/ready`, `/api/version`). They stay open even when a token is set.
- Daemon log: `<dataDir>/../logs/daemon.log` (mode 0600).

## Data

Default data dir: `~/Library/Application Support/next-agent-design/open-design`
(`OD_DATA_DIR`). It holds `app.sqlite`, `projects/<id>/` (the generated files),
runs and the app config. The state file for the CLI (`server.json`, no token) sits next to it.

## Telemetry: off

Evidence is in `apps/daemon/src/analytics.ts`, `langfuse-trace.ts`,
`app-config.ts` and `integrations/diagnostic-relay.ts`. Upstream consents by
default when `app-config.json` is missing, and it sends only when a sink is configured. We close both:

1. `app-config.json` in the data dir gets `{"telemetry":{"metrics":false,"content":false}}` on every start. This is the switch the daemon's own consent checks read.
2. The environment passed to the daemon drops `POSTHOG_*`, `LANGFUSE_*`, `OPEN_DESIGN_TELEMETRY_*`, `OPEN_DESIGN_OBJECT_RELAY_URL`, `OPEN_DESIGN_AMR_ANALYTICS_*`, `OD_STOCK_ANALYTICS_*`, `OD_TELEMETRY_*`, and sets `OPEN_DESIGN_VELA_TELEMETRY=0`.
   Without a PostHog key, a Langfuse key or a relay URL there is no sink.

The tests check `/api/analytics/config` reports `enabled: false` with no key, even
when a PostHog key is set in the parent shell.

## Which model runs

Open Design detects local agent CLIs on `PATH` (`GET /api/agents`, list in
`apps/daemon/src/runtimes/registry.ts`). A run without `agentId` uses the saved
`agentId` from app config, else the first available agent, which is the hosted
`amr` runtime when it is available. `smoke.ts` skips `amr` and takes the next
one. To choose: pass `--agent <id>` to the smoke, or put `"agentId": "<id>"` in
`<dataDir>/app-config.json`, or send `agentId` in the `POST /api/runs` body.
Credentials stay with each CLI (`claude`, `codex`, `hermes`, ...). This code does not read or pass any.

## Runs API used

`POST /api/projects` `{ id, name }`, then `POST /api/runs`
`{ projectId, agentId, message, clientRequestId, conversationId? }` returning
`{ runId }`. Follow `GET /api/runs/:id/events` (SSE), then read
`GET /api/runs/:id`, `GET /api/runs/:id/result-package` and
`GET /api/projects/:id/files`. Open Design plans first and builds on a second
turn in the same conversation, which `smoke.ts` sends.
