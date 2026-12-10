#!/usr/bin/env node
// Runs the unmodified Open Design daemon (vendor/open-design, Apache-2.0) as a
// private local server: loopback only, random port, fresh API token, telemetry
// off. Exports start({ dataDir }) and doubles as a CLI: start | stop | status.
//
// Only the daemon is started. The Next.js web app and Electron shell are not.

import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import {
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

import { errorMessage } from '@open-pencil/std/errors'

const HERE = dirname(fileURLToPath(import.meta.url))
export const OPEN_DESIGN_ROOT = resolve(HERE, '../../../../../../vendor/open-design')
const DAEMON_BIN = join(OPEN_DESIGN_ROOT, 'apps/daemon/bin/od.mjs')
const DAEMON_DIST = join(OPEN_DESIGN_ROOT, 'apps/daemon/dist/cli.js')

export const DEFAULT_DATA_DIR = join(
  homedir(),
  'Library/Application Support/next-agent-design/open-design'
)
const HOST = '127.0.0.1'
const HEALTH_TIMEOUT_MS = 90_000
const STOP_GRACE_MS = 8_000
const HEALTH_PROBE_TIMEOUT_MS = 2_000
const STOP_EXTRA_MS = 2_000
const HEALTH_POLL_MS = 250
const EXIT_POLL_MS = 100
const KILL_POLL_MS = 50
const SUPERVISE_POLL_MS = 1_000

// Environment variables that would switch an analytics/trace sink on. The
// daemon only reports when one of these supplies a key/relay URL (see
// apps/daemon/src/analytics.ts readPosthogConfig and langfuse-trace.ts), and
// then only after an in-app consent toggle. We strip them so neither
// condition can be met by an inherited shell variable.
const TELEMETRY_ENV_PREFIXES = [
  'POSTHOG_',
  'LANGFUSE_',
  'OPEN_DESIGN_TELEMETRY_',
  'OPEN_DESIGN_OBJECT_RELAY_URL',
  'OPEN_DESIGN_VELA_TELEMETRY',
  'OD_TELEMETRY_'
]

const ignoreLog = (): void => undefined

function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The JSON object in `text`, or null when it is not valid JSON or not an object. */
function parseJSONObject(text: string): object | null {
  try {
    const parsed: unknown = JSON.parse(text)
    return isObject(parsed) ? parsed : null
  } catch (err) {
    console.error(`ignoring unreadable JSON: ${errorMessage(err)}`)
    return null
  }
}

// Open Design treats a missing app-config.json as "telemetry consent given"
// (apps/daemon/src/app-config.ts applyTelemetryDefaults). With no sink
// configured nothing is sent, but we also write the opt-out so a later
// environment change cannot turn reporting on. Applied on every start.
function enforceTelemetryOptOut(dir: string): void {
  const file = join(dir, 'app-config.json')
  const cfg = existsSync(file) ? (parseJSONObject(readFileSync(file, 'utf8')) ?? {}) : {}
  const previous = 'telemetry' in cfg ? cfg.telemetry : undefined
  const telemetry = isObject(previous) ? previous : {}
  const next = { ...cfg, telemetry: { ...telemetry, metrics: false, content: false } }
  writeFileSync(file, JSON.stringify(next, null, 2), { mode: 0o600 })
}

const sleep = (ms: number): Promise<void> => delay(ms)

/**
 * Install dependencies and build the daemon once. Idempotent. `installStdout` is where the
 * installer's output goes; `serve` sends it to stderr, since its stdout carries the hand-off.
 */
export function ensureBuilt({
  log = ignoreLog,
  installStdout = 'inherit'
}: { log?: (message: string) => void; installStdout?: 'inherit' | number } = {}): void {
  if (!existsSync(join(OPEN_DESIGN_ROOT, 'package.json'))) {
    throw new Error(
      `vendor/open-design is empty. Run: git submodule update --init vendor/open-design`
    )
  }
  if (existsSync(DAEMON_DIST) && existsSync(join(OPEN_DESIGN_ROOT, 'node_modules'))) return
  log('installing and building Open Design daemon (first run only)')
  // Corepack selects the pnpm version pinned in Open Design's packageManager.
  // The root postinstall also builds the daemon and its workspace packages.
  const res = spawnSync('corepack', ['pnpm', 'install', '--frozen-lockfile'], {
    cwd: OPEN_DESIGN_ROOT,
    stdio: ['ignore', installStdout, 'inherit'],
    env: {
      ...process.env,
      COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
      // The daemon does not need the Electron binary.
      ELECTRON_SKIP_BINARY_DOWNLOAD: '1'
    }
  })
  if (res.status !== 0 || !existsSync(DAEMON_DIST)) {
    throw new Error(`Open Design install/build failed (exit ${res.status})`)
  }
}

function freePort(): Promise<number> {
  return new Promise<number>((resolvePort, reject) => {
    const srv = createServer()
    srv.once('error', reject)
    srv.listen(0, HOST, () => {
      const address = srv.address()
      if (!address || typeof address === 'string') {
        reject(new Error('could not read the free port'))
        return
      }
      srv.close(() => resolvePort(address.port))
    })
  })
}

function errorCode(err: unknown): string | undefined {
  return err && typeof err === 'object' && 'code' in err ? String(err.code) : undefined
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return errorCode(err) === 'EPERM'
  }
}

async function waitForHealth(url: string, child: ChildProcess, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Open Design daemon exited early (code ${child.exitCode})`)
    }
    if (await healthOf(url)) return
    await sleep(HEALTH_POLL_MS)
  }
  throw new Error('Open Design daemon did not become healthy in time')
}

/**
 * Start the daemon. Returns { port, token, url, pid, stop() }.
 * The token is returned to the caller only; it is never logged or written to disk.
 */
export interface StartOptions {
  dataDir?: string
  log?: (message: string) => void
  installStdout?: 'inherit' | number
}

export interface RunningServer {
  port: number
  token: string
  url: string
  pid: number
  dataDir: string
  logPath: string
  stop: () => Promise<void>
}

export async function start({
  dataDir = DEFAULT_DATA_DIR,
  log = ignoreLog,
  installStdout
}: StartOptions = {}): Promise<RunningServer> {
  ensureBuilt({ log, installStdout })
  const dir = resolve(dataDir)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const logDir = join(dirname(dir), 'logs')
  mkdirSync(logDir, { recursive: true, mode: 0o700 })

  enforceTelemetryOptOut(dir)
  const port = await freePort()
  const token = randomBytes(32).toString('hex')

  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (TELEMETRY_ENV_PREFIXES.some((p) => k.startsWith(p))) continue
    if (k === 'OD_API_TOKEN' || k === 'OD_DISABLE_API_AUTH') continue
    if (v !== undefined) env[k] = v
  }
  Object.assign(env, {
    OD_API_TOKEN: token,
    OD_DATA_DIR: dir,
    OD_PORT: String(port),
    OD_BIND_HOST: HOST,
    // Disables the Vela run-trace sink (apps/daemon/src/langfuse-trace.ts).
    OPEN_DESIGN_VELA_TELEMETRY: '0'
  })

  const logPath = join(logDir, 'daemon.log')
  const logFd = openSync(logPath, 'a', 0o600)
  const child = spawn(
    process.execPath,
    [DAEMON_BIN, 'daemon', 'start', '--headless', '--host', HOST, '--port', String(port)],
    {
      cwd: OPEN_DESIGN_ROOT,
      env,
      // Own process group so the daemon and anything it spawns die together.
      detached: true,
      stdio: ['ignore', logFd, logFd]
    }
  )
  closeSync(logFd)
  child.unref()

  const pid = child.pid
  if (pid === undefined) throw new Error('Open Design daemon did not start')
  const url = `http://${HOST}:${port}`
  let stopped = false

  const killGroup = (signal: NodeJS.Signals): void => {
    try {
      process.kill(-pid, signal)
    } catch (err) {
      if (errorCode(err) !== 'ESRCH') throw err
    }
  }
  const onExit = () => killGroup('SIGKILL')
  process.once('exit', onExit)

  const stop = async () => {
    if (stopped) return
    stopped = true
    process.off('exit', onExit)
    killGroup('SIGTERM')
    const deadline = Date.now() + STOP_GRACE_MS
    while (Date.now() < deadline && isAlive(pid)) await sleep(EXIT_POLL_MS)
    if (isAlive(pid)) {
      killGroup('SIGKILL')
      while (isAlive(pid)) await sleep(KILL_POLL_MS)
    }
  }

  try {
    await waitForHealth(url, child, HEALTH_TIMEOUT_MS)
  } catch (err) {
    await stop()
    throw new Error(`${errorMessage(err)}. See ${logPath}`)
  }
  return { port, token, url, pid, dataDir: dir, logPath, stop }
}

// ---------------------------------------------------------------- CLI

function statePathFor(dataDir: string): string {
  return join(dirname(resolve(dataDir)), 'server.json')
}

interface ServerState {
  supervisorPid: number
  daemonPid: number
  port: number
  url: string
}

function readState(dataDir: string): ServerState | null {
  const file = statePathFor(dataDir)
  if (!existsSync(file)) return null
  const state = parseJSONObject(readFileSync(file, 'utf8'))
  return state && 'supervisorPid' in state && 'daemonPid' in state ? (state as ServerState) : null
}

async function healthOf(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/api/health`, {
      signal: AbortSignal.timeout(HEALTH_PROBE_TIMEOUT_MS)
    })
    return res.ok
  } catch {
    // Not listening yet, or the daemon is gone: either way it is not healthy.
    return false
  }
}

async function runStart(dataDir: string): Promise<number> {
  const existing = readState(dataDir)
  if (existing && isAlive(existing.supervisorPid)) {
    console.error(`already running at ${existing.url} (pid ${existing.supervisorPid})`)
    return 1
  }
  const srv = await start({ dataDir, log: (m: string) => console.error(m) })
  const statePath = statePathFor(dataDir)
  // No token in the state file: it only lets `stop` and `status` find us.
  writeFileSync(
    statePath,
    JSON.stringify({
      supervisorPid: process.pid,
      daemonPid: srv.pid,
      port: srv.port,
      url: srv.url
    }),
    { mode: 0o600 }
  )
  chmodSync(statePath, 0o600)
  console.log(`open-design listening on ${srv.url}`)
  const shutdown = async (): Promise<void> => {
    await srv.stop()
    rmSync(statePath, { force: true })
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  // Stay in the foreground until signalled; leave if the daemon dies.
  while (isAlive(srv.pid)) await sleep(SUPERVISE_POLL_MS)
  rmSync(statePath, { force: true })
  return 1
}

// For a parent process such as the desktop app: one JSON line on stdout with the url, the
// token and the log path (a pipe to the parent only, never a file or the log), then run until
// stdin closes or a signal arrives. The parent closing stdin, or dying, stops the daemon.
// The parent may leave while the daemon is still starting: remember it, and stop the daemon
// as soon as it is up.
async function runServe(dataDir: string): Promise<number> {
  let srv: RunningServer | undefined
  let leaving = false
  const shutdown = async (): Promise<void> => {
    if (leaving) return
    leaving = true
    if (!srv) return
    await srv.stop()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  process.stdin.on('end', shutdown)
  process.stdin.on('error', shutdown)
  process.stdin.resume()
  try {
    srv = await start({ dataDir, log: (m: string) => console.error(m), installStdout: 2 })
  } catch (err) {
    process.stdout.write(`${JSON.stringify({ error: errorMessage(err) })}\n`)
    return 1
  }
  if (leaving) {
    await srv.stop()
    return 0
  }
  process.stdout.write(
    `${JSON.stringify({ url: srv.url, token: srv.token, logPath: srv.logPath })}\n`
  )
  while (isAlive(srv.pid)) await sleep(SUPERVISE_POLL_MS)
  return 1
}

async function runStop(dataDir: string): Promise<number> {
  const st = readState(dataDir)
  if (!st) {
    console.error('not running')
    return 0
  }
  if (isAlive(st.supervisorPid)) {
    process.kill(st.supervisorPid, 'SIGTERM')
    const deadline = Date.now() + STOP_GRACE_MS + STOP_EXTRA_MS
    while (Date.now() < deadline && isAlive(st.supervisorPid)) await sleep(EXIT_POLL_MS)
  }
  if (isAlive(st.daemonPid)) {
    try {
      process.kill(-st.daemonPid, 'SIGKILL')
    } catch (err) {
      if (errorCode(err) !== 'ESRCH') throw err
    }
  }
  rmSync(statePathFor(dataDir), { force: true })
  console.log('stopped')
  return 0
}

async function runStatus(dataDir: string): Promise<number> {
  const st = readState(dataDir)
  if (!st || !isAlive(st.daemonPid)) {
    console.log('stopped')
    return 3
  }
  const ok = await healthOf(st.url)
  console.log(`${ok ? 'running' : 'unhealthy'} ${st.url} pid=${st.daemonPid}`)
  return ok ? 0 : 1
}

// Install and build the daemon now (first run only), so a launcher shows the progress itself.
function runBuild(): number {
  ensureBuilt({ log: (m: string) => console.error(m) })
  return 0
}

async function cli(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv
  const di = rest.indexOf('--data-dir')
  const dataDir = di !== -1 && rest[di + 1] ? rest[di + 1] : DEFAULT_DATA_DIR
  if (cmd === 'build') return runBuild()
  if (cmd === 'start') return runStart(dataDir)
  if (cmd === 'serve') return runServe(dataDir)
  if (cmd === 'stop') return runStop(dataDir)
  if (cmd === 'status') return runStatus(dataDir)
  console.error('usage: node server.ts build|start|serve|stop|status [--data-dir <path>]')
  return 2
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exit(await cli(process.argv.slice(2)))
  } catch (err) {
    console.error(errorMessage(err))
    process.exit(1)
  }
}
