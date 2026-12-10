#!/usr/bin/env node
// Runs the unmodified Open Design daemon (vendor/open-design, Apache-2.0) as a
// private local server: loopback only, random port, fresh API token, telemetry
// off. Exports start({ dataDir }) and doubles as a CLI: start | stop | status.
//
// Only the daemon is started. The Next.js web app and Electron shell are not.

import { spawn, type ChildProcess } from 'node:child_process'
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
const SUBMODULE_ROOT = resolve(HERE, '../../../../../../vendor/open-design')

/** The Open Design checkout: `OPEN_DESIGN_ROOT` when set, else the `vendor/open-design` submodule. */
export function openDesignRoot(): string {
  return process.env.OPEN_DESIGN_ROOT || SUBMODULE_ROOT
}
const daemonBin = (root: string): string => join(root, 'apps/daemon/bin/od.mjs')
const daemonDist = (root: string): string => join(root, 'apps/daemon/dist/cli.js')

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
// The hosted amr runtime reports to its own analytics URL, and the stock-image tools tag their
// requests with OD_STOCK_ANALYTICS_* ids; both go too.
const TELEMETRY_ENV_PREFIXES = [
  'POSTHOG_',
  'LANGFUSE_',
  'OPEN_DESIGN_TELEMETRY_',
  'OPEN_DESIGN_OBJECT_RELAY_URL',
  'OPEN_DESIGN_VELA_TELEMETRY',
  'OPEN_DESIGN_AMR_ANALYTICS_',
  'OD_STOCK_ANALYTICS_',
  'OD_TELEMETRY_'
]

const ignoreLog = (): void => undefined

/** What the daemon inherits of `parent`: no analytics or trace sink, and no API token settings. */
export function inheritedEnv(parent: NodeJS.ProcessEnv): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(parent)) {
    if (TELEMETRY_ENV_PREFIXES.some((p) => k.startsWith(p))) continue
    if (k === 'OD_API_TOKEN' || k === 'OD_DISABLE_API_AUTH') continue
    if (v !== undefined) env[k] = v
  }
  return env
}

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

const sleep = (ms: number, signal?: AbortSignal): Promise<void> => delay(ms, undefined, { signal })

/** Signals a child: its whole process group when it leads one (`group`), else the child alone. */
function signalChild(pid: number, group: boolean, signal: NodeJS.Signals): void {
  try {
    process.kill(group ? -pid : pid, signal)
  } catch (err) {
    if (errorCode(err) !== 'ESRCH') throw err
  }
}

/**
 * Ends a child: SIGTERM, SIGKILL after `graceMs`, and waits until it is gone. A child that leads
 * its own group takes the group with it, including what is left once the child itself exited.
 */
async function endChild(pid: number, group: boolean, graceMs: number): Promise<void> {
  signalChild(pid, group, 'SIGTERM')
  const deadline = Date.now() + graceMs
  while (Date.now() < deadline && isAlive(pid)) await sleep(EXIT_POLL_MS)
  if (isAlive(pid)) {
    signalChild(pid, group, 'SIGKILL')
    while (isAlive(pid)) await sleep(KILL_POLL_MS)
  }
  if (group) signalChild(pid, true, 'SIGKILL')
}

/** Whether children get process groups of their own. See `StartOptions.detached`. */
interface Grouping {
  detached?: boolean
}

/**
 * Runs `child` to its exit and returns its code. Aborting `signal` ends it (and its group when
 * `detached`) and rejects with the abort's reason; leaving the process ends it too.
 */
async function runToExit(
  child: ChildProcess,
  detached: boolean,
  signal?: AbortSignal
): Promise<number | null> {
  const exited = new Promise<number | null>((done, fail) => {
    child.once('error', fail)
    child.once('exit', (code) => done(code))
  })
  const pid = child.pid
  if (pid === undefined) return exited
  const onExit = () => signalChild(pid, detached, 'SIGKILL')
  const onAbort = () => void endChild(pid, detached, STOP_GRACE_MS)
  process.once('exit', onExit)
  signal?.addEventListener('abort', onAbort, { once: true })
  let code: number | null
  try {
    code = await exited
  } finally {
    process.off('exit', onExit)
    signal?.removeEventListener('abort', onAbort)
    // What the child started and left behind in its group.
    if (detached) signalChild(pid, true, 'SIGKILL')
  }
  signal?.throwIfAborted()
  return code
}

/**
 * Install dependencies and build the daemon once. Idempotent. `installStdout` is where the
 * installer's output goes; `serve` sends it to stderr, since its stdout carries the hand-off.
 * Aborting `signal` stops the install.
 */
export async function ensureBuilt({
  log = ignoreLog,
  installStdout = 'inherit',
  signal,
  detached = true
}: {
  log?: (message: string) => void
  installStdout?: 'inherit' | number
  signal?: AbortSignal
} & Grouping = {}): Promise<void> {
  const root = openDesignRoot()
  if (!existsSync(join(root, 'package.json'))) {
    throw new Error(
      `vendor/open-design is empty. Run: git submodule update --init vendor/open-design`
    )
  }
  if (existsSync(daemonDist(root)) && existsSync(join(root, 'node_modules'))) return
  signal?.throwIfAborted()
  log('installing and building Open Design daemon (first run only)')
  // Corepack selects the pnpm version pinned in Open Design's packageManager.
  // The root postinstall also builds the daemon and its workspace packages.
  const child = spawn('corepack', ['pnpm', 'install', '--frozen-lockfile'], {
    cwd: root,
    stdio: ['ignore', installStdout, 'inherit'],
    detached,
    env: {
      ...process.env,
      COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
      // The daemon does not need the Electron binary.
      ELECTRON_SKIP_BINARY_DOWNLOAD: '1'
    }
  })
  const code = await runToExit(child, detached, signal)
  if (code !== 0 || !existsSync(daemonDist(root))) {
    throw new Error(`Open Design install/build failed (exit ${code})`)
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

async function waitForHealth(
  url: string,
  child: ChildProcess,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    signal?.throwIfAborted()
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Open Design daemon exited early (code ${child.exitCode})`)
    }
    if (await healthOf(url)) return
    await sleep(HEALTH_POLL_MS, signal)
  }
  throw new Error('Open Design daemon did not become healthy in time')
}

/**
 * Start the daemon. Returns { port, token, url, pid, stop() }.
 * The token is returned to the caller only; it is never logged or written to disk.
 */
export interface StartOptions extends Grouping {
  dataDir?: string
  log?: (message: string) => void
  installStdout?: 'inherit' | number
  /**
   * Aborts the start at any point, the first-run install and the wait for health included: what
   * was started is stopped before `start` rejects with the abort's reason.
   */
  signal?: AbortSignal
  /**
   * `true` (the default): the install and the daemon each lead a process group of their own, and
   * stopping kills the whole group. `false`: they stay in this process's group, for a parent that
   * made that group for us and kills it as a whole (the desktop app); stopping signals the child.
   */
  detached?: boolean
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
  installStdout,
  signal,
  detached = true
}: StartOptions = {}): Promise<RunningServer> {
  await ensureBuilt({ log, installStdout, signal, detached })
  signal?.throwIfAborted()
  const root = openDesignRoot()
  const dir = resolve(dataDir)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const logDir = join(dirname(dir), 'logs')
  mkdirSync(logDir, { recursive: true, mode: 0o700 })

  enforceTelemetryOptOut(dir)
  const port = await freePort()
  signal?.throwIfAborted()
  const token = randomBytes(32).toString('hex')

  const env = inheritedEnv(process.env)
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
    [daemonBin(root), 'daemon', 'start', '--headless', '--host', HOST, '--port', String(port)],
    {
      cwd: root,
      env,
      // Own process group (by default) so the daemon and anything it spawns die together.
      detached,
      stdio: ['ignore', logFd, logFd]
    }
  )
  closeSync(logFd)
  child.unref()

  const pid = child.pid
  if (pid === undefined) throw new Error('Open Design daemon did not start')
  const url = `http://${HOST}:${port}`

  // From here on a stop, a shutdown, or leaving the process ends the daemon.
  const onExit = () => signalChild(pid, detached, 'SIGKILL')
  process.once('exit', onExit)
  let stopping: Promise<void> | undefined
  function stop(): Promise<void> {
    stopping ??= (async () => {
      process.off('exit', onExit)
      signal?.removeEventListener('abort', onAbort)
      await endChild(pid, detached, STOP_GRACE_MS)
    })()
    return stopping
  }
  function onAbort(): void {
    void stop()
  }
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    await waitForHealth(url, child, HEALTH_TIMEOUT_MS, signal)
    // An abort that came while the last probe was out has already begun the stop.
    signal?.throwIfAborted()
  } catch (err) {
    await stop()
    signal?.throwIfAborted()
    throw new Error(`${errorMessage(err)}. See ${logPath}`)
  }
  // Once it is up, the caller owns the daemon and stops it with `stop`.
  signal?.removeEventListener('abort', onAbort)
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
  const statePath = statePathFor(dataDir)
  const leaving = new AbortController()
  let srv: RunningServer | undefined
  const shutdown = async (): Promise<void> => {
    if (leaving.signal.aborted) return
    leaving.abort()
    if (!srv) return
    await srv.stop()
    rmSync(statePath, { force: true })
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  try {
    srv = await start({ dataDir, log: (m: string) => console.error(m), signal: leaving.signal })
  } catch (err) {
    if (leaving.signal.aborted) return 0
    throw err
  }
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
  // Stay in the foreground until signalled; leave if the daemon dies.
  while (isAlive(srv.pid)) await sleep(SUPERVISE_POLL_MS)
  rmSync(statePath, { force: true })
  return 1
}

// For a parent process such as the desktop app: one JSON line on stdout with the url, the
// token and the log path (a pipe to the parent only, never a file or the log), then run until
// stdin closes or a signal arrives. The parent closing stdin, or dying, stops the daemon, and
// it may do so at any point of the start, the first-run install included: whatever was started
// is stopped and the script exits. `keepGroup` (`--keep-group`): the parent made a process group
// for this script and kills it as a whole, so the install and the daemon stay in it.
async function runServe(dataDir: string, keepGroup: boolean): Promise<number> {
  const leaving = new AbortController()
  let srv: RunningServer | undefined
  // With `keepGroup` the install and the daemon are in our group, and what they started (agent
  // CLIs, pnpm's own children) may outlive them: the script's last act ends the group, so that
  // also holds when the parent died and only closed our stdin.
  const leave = (code: number): never => {
    if (keepGroup) killOwnGroup()
    process.exit(code)
  }
  const shutdown = async (): Promise<void> => {
    if (leaving.signal.aborted) return
    leaving.abort()
    // Still starting: `start` stops what it started and rejects, which ends `runServe`.
    if (!srv) return
    await srv.stop()
    leave(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  process.stdin.on('end', shutdown)
  process.stdin.on('error', shutdown)
  process.stdin.resume()
  try {
    srv = await start({
      dataDir,
      log: (m: string) => console.error(m),
      installStdout: 2,
      signal: leaving.signal,
      detached: !keepGroup
    })
  } catch (err) {
    if (leaving.signal.aborted) return leave(0)
    process.stdout.write(`${JSON.stringify({ error: errorMessage(err) })}\n`)
    return leave(1)
  }
  process.stdout.write(
    `${JSON.stringify({ url: srv.url, token: srv.token, logPath: srv.logPath })}\n`
  )
  while (isAlive(srv.pid)) await sleep(SUPERVISE_POLL_MS)
  return leave(1)
}

/**
 * Kills this process's group, this process with it, when this process leads it, as the desktop
 * app makes it (`process_group(0)`). Otherwise there is no group with our pid: nothing happens.
 */
function killOwnGroup(): void {
  try {
    process.kill(-process.pid, 'SIGKILL')
  } catch (err) {
    if (errorCode(err) !== 'ESRCH') throw err
  }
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
// The install stays in this process's group, so Ctrl-C in the launcher's terminal reaches it.
async function runBuild(): Promise<number> {
  await ensureBuilt({ log: (m: string) => console.error(m), detached: false })
  return 0
}

async function cli(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv
  const di = rest.indexOf('--data-dir')
  const dataDir = di !== -1 && rest[di + 1] ? rest[di + 1] : DEFAULT_DATA_DIR
  if (cmd === 'build') return runBuild()
  if (cmd === 'start') return runStart(dataDir)
  if (cmd === 'serve') return runServe(dataDir, rest.includes('--keep-group'))
  if (cmd === 'stop') return runStop(dataDir)
  if (cmd === 'status') return runStatus(dataDir)
  console.error(
    'usage: node server.ts build|start|serve|stop|status [--data-dir <path>] [--keep-group (serve)]'
  )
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
