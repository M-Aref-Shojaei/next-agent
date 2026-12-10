// Run: node --test apps/design/tools/dev/open-design/tests/server.test.ts
// Needs the vendor/open-design submodule (first run installs and builds it).
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createConnection } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

import { inheritedEnv, start } from '../src/server.ts'
import type { RunningServer } from '../src/server.ts'

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function canConnect(host: string, port: number): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const s = createConnection({ host, port, timeout: 1500 })
    s.once('connect', () => {
      s.destroy()
      resolve(true)
    })
    s.once('error', () => resolve(false))
    s.once('timeout', () => {
      s.destroy()
      resolve(false)
    })
  })
}

describe('Open Design local server', { timeout: 300_000 }, () => {
  let root: string
  let srv: RunningServer
  let stopped = false

  before(async () => {
    root = mkdtempSync(join(tmpdir(), 'od-test-'))
    // A leaked analytics key in the parent shell must not reach the daemon.
    process.env.POSTHOG_KEY = 'phc_test_should_be_stripped'
    process.env.LANGFUSE_PUBLIC_KEY = 'pk_test_should_be_stripped'
    srv = await start({ dataDir: join(root, 'open-design') })
  })

  after(async () => {
    if (!stopped && srv) await srv.stop()
    delete process.env.POSTHOG_KEY
    delete process.env.LANGFUSE_PUBLIC_KEY
    rmSync(root, { recursive: true, force: true })
  })

  it('returns a loopback url, a random port and a 256-bit token', () => {
    assert.match(srv.url, /^http:\/\/127\.0\.0\.1:\d+$/)
    assert.ok(srv.port > 1024)
    assert.match(srv.token, /^[0-9a-f]{64}$/)
  })

  it('answers the health route', async () => {
    const res = await fetch(`${srv.url}/api/health`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.ok, true)
  })

  it('accepts the token as a bearer credential', async () => {
    const res = await fetch(`${srv.url}/api/agents`, {
      headers: { authorization: `Bearer ${srv.token}` }
    })
    assert.equal(res.status, 200)
  })

  // The daemon's API-token middleware (apps/daemon/src/server.ts) lets loopback
  // peers through without a token and challenges every other peer with 401.
  // Our server only listens on loopback, so the token is defence in depth and a
  // tokenless loopback call succeeding is the documented upstream behaviour.
  it('documents upstream behaviour: loopback peers need no token', async () => {
    const res = await fetch(`${srv.url}/api/agents`)
    assert.equal(res.status, 200)
  })

  it('listens on 127.0.0.1 only, and not on any other interface', async () => {
    const out = execFileSync('lsof', ['-nP', `-iTCP:${srv.port}`, '-sTCP:LISTEN'], {
      encoding: 'utf8'
    })
    const names = out
      .split('\n')
      .slice(1)
      .filter((l) => l !== '')
      .map((l) =>
        l
          .trim()
          .split(/\s+/)
          .find((f) => f.includes(`:${srv.port}`))
      )
    assert.ok(names.length > 0, 'a listener exists')
    for (const n of names) assert.equal(n, `127.0.0.1:${srv.port}`)

    for (const addrs of Object.values(networkInterfaces())) {
      for (const a of addrs ?? []) {
        if (a.family !== 'IPv4' || a.internal) continue
        // A VPN/TUN can answer every port on its own address; a control port
        // that nothing listens on tells us when the probe is meaningless.
        if (await canConnect(a.address, srv.port + 1)) continue
        assert.equal(await canConnect(a.address, srv.port), false, `${a.address} must refuse`)
      }
    }
  })

  it('does not put the token on the command line or in the log', () => {
    const cmd = execFileSync('ps', ['-o', 'command=', '-p', String(srv.pid)], { encoding: 'utf8' })
    assert.ok(!cmd.includes(srv.token))
    assert.ok(!readFileSync(srv.logPath, 'utf8').includes(srv.token))
  })

  it('keeps analytics off and ignores inherited analytics keys', async () => {
    const res = await fetch(`${srv.url}/api/analytics/config`)
    assert.equal(res.status, 200)
    const cfg = await res.json()
    assert.equal(cfg.enabled, false)
    assert.ok(!cfg.key, 'no PostHog key is exposed')
  })

  it('writes the telemetry opt-out into the data dir config', () => {
    const cfg = JSON.parse(readFileSync(join(root, 'open-design', 'app-config.json'), 'utf8'))
    assert.deepEqual(cfg.telemetry, { metrics: false, content: false })
  })

  it('stores data under the given data dir', () => {
    assert.ok(existsSync(join(root, 'open-design')))
  })

  it('stop() ends the process group and frees the port', async () => {
    const { pid, port } = srv
    await srv.stop()
    stopped = true
    assert.equal(alive(pid), false)
    assert.equal(await canConnect('127.0.0.1', port), false)
  })
})

describe("serve: the desktop app's hand-off", { timeout: 300_000 }, () => {
  it('prints url, token and log path once, and stops the daemon when stdin closes', async () => {
    const root = mkdtempSync(join(tmpdir(), 'od-serve-'))
    const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'server.ts')
    const child = spawn(
      process.execPath,
      [script, 'serve', '--data-dir', join(root, 'open-design')],
      {
        stdio: ['pipe', 'pipe', 'ignore']
      }
    )
    try {
      const line = await new Promise<string>((resolve, reject) => {
        let buf = ''
        child.stdout.on('data', (chunk: Buffer) => {
          buf += chunk.toString()
          const i = buf.indexOf('\n')
          if (i !== -1) resolve(buf.slice(0, i))
        })
        child.once('exit', (code: number | null) =>
          reject(new Error(`serve exited early (${code})`))
        )
      })
      const info = JSON.parse(line)
      assert.match(info.url, /^http:\/\/127\.0\.0\.1:\d+$/)
      assert.match(info.token, /^[0-9a-f]{64}$/)
      assert.ok(info.logPath.endsWith('daemon.log'))
      assert.ok(!readFileSync(info.logPath, 'utf8').includes(info.token))
      assert.equal((await fetch(`${info.url}/api/health`)).status, 200)

      const exited = new Promise<number | null>((resolve) => {
        child.once('exit', resolve)
      })
      child.stdin.end()
      assert.equal(await exited, 0)
      const port = Number(new URL(info.url).port)
      assert.equal(await canConnect('127.0.0.1', port), false)
    } finally {
      if (child.exitCode === null) child.kill('SIGKILL')
      rmSync(root, { recursive: true, force: true })
    }
  })
})

// A stand-in Open Design checkout whose install or daemon never finishes, to stop `serve` while
// it starts: what it started must be gone when it exits, and it must exit at once.
describe('serve: a stop during startup leaves nothing running', { timeout: 60_000 }, () => {
  const SERVER = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'server.ts')
  const STOP_WITHIN_MS = 5_000

  // The install: corepack on PATH that starts a child of its own and never ends.
  const SLOW_INSTALL = `#!/bin/sh
sleep 120 &
echo $! > "$FAKE_PIDS/install-child"
echo $$ > "$FAKE_PIDS/install"
wait
`
  // The daemon: starts a child of its own and never listens.
  const SLOW_DAEMON = `import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const child = spawn('sleep', ['120'], { stdio: 'ignore' })
writeFileSync(process.env.FAKE_PIDS + '/daemon-child', String(child.pid))
writeFileSync(process.env.FAKE_PIDS + '/daemon', String(process.pid))
setInterval(() => {}, 1000)
`

  function fakeCheckout(withBuild: boolean) {
    const root = mkdtempSync(join(tmpdir(), 'od-fake-'))
    const checkout = join(root, 'open-design')
    const bin = join(root, 'bin')
    const pids = join(root, 'pids')
    for (const dir of [checkout, bin, pids]) mkdirSync(dir, { recursive: true })
    writeFileSync(join(checkout, 'package.json'), '{}')
    writeFileSync(join(bin, 'corepack'), SLOW_INSTALL, { mode: 0o755 })
    if (withBuild) {
      mkdirSync(join(checkout, 'node_modules'))
      mkdirSync(join(checkout, 'apps/daemon/dist'), { recursive: true })
      writeFileSync(join(checkout, 'apps/daemon/dist/cli.js'), '')
      mkdirSync(join(checkout, 'apps/daemon/bin'), { recursive: true })
      writeFileSync(join(checkout, 'apps/daemon/bin/od.mjs'), SLOW_DAEMON)
    }
    return { root, checkout, bin, pids }
  }

  function serve(fake: ReturnType<typeof fakeCheckout>, args: string[] = []) {
    return spawn(
      process.execPath,
      [SERVER, 'serve', '--data-dir', join(fake.root, 'data', 'open-design'), ...args],
      {
        env: {
          ...process.env,
          OPEN_DESIGN_ROOT: fake.checkout,
          FAKE_PIDS: fake.pids,
          PATH: `${fake.bin}:${process.env.PATH ?? ''}`
        },
        stdio: ['pipe', 'pipe', 'ignore'],
        detached: args.includes('--keep-group')
      }
    )
  }

  async function pidsOf(dir: string, names: string[]): Promise<number[]> {
    const deadline = Date.now() + 20_000
    while (!names.every((name) => existsSync(join(dir, name)))) {
      if (Date.now() > deadline) throw new Error(`no ${names.join(', ')} pid files`)
      await wait(50)
    }
    await wait(100)
    return names.map((name) => Number(readFileSync(join(dir, name), 'utf8').trim()))
  }

  async function gone(pid: number): Promise<boolean> {
    // An orphan is reaped by init a moment after it dies.
    const deadline = Date.now() + 2_000
    while (alive(pid) && Date.now() < deadline) await wait(50)
    return !alive(pid)
  }

  function exitOf(child: ReturnType<typeof spawn>): Promise<number | null> {
    return new Promise((resolve) => {
      if (child.exitCode !== null) resolve(child.exitCode)
      else child.once('exit', (code) => resolve(code))
    })
  }

  async function stopsCleanly(
    withBuild: boolean,
    names: string[],
    stopIt: (child: ReturnType<typeof spawn>) => void
  ) {
    const fake = fakeCheckout(withBuild)
    const child = serve(fake)
    try {
      const pids = await pidsOf(fake.pids, names)
      for (const pid of pids) assert.ok(alive(pid), 'the stand-in is running')
      const asked = Date.now()
      const exited = exitOf(child)
      stopIt(child)
      assert.equal(await exited, 0)
      assert.ok(Date.now() - asked < STOP_WITHIN_MS, 'serve left at once')
      for (const pid of pids) assert.ok(await gone(pid), `pid ${pid} is gone`)
    } finally {
      if (child.exitCode === null) child.kill('SIGKILL')
      rmSync(fake.root, { recursive: true, force: true })
    }
  }

  it('stdin closing during the first-run install stops the install and its children', () =>
    stopsCleanly(false, ['install', 'install-child'], (child) => child.stdin?.end()))

  it('SIGTERM during the first-run install stops it as well', () =>
    stopsCleanly(false, ['install', 'install-child'], (child) => child.kill('SIGTERM')))

  it('stdin closing while the daemon is not yet healthy stops the daemon and its children', () =>
    stopsCleanly(true, ['daemon', 'daemon-child'], (child) => child.stdin?.end()))

  it('--keep-group keeps the install in the parent-made group, and ends the group on leaving', async () => {
    const fake = fakeCheckout(false)
    // Like the desktop app: the script leads a process group of its own.
    const child = serve(fake, ['--keep-group'])
    try {
      const pids = await pidsOf(fake.pids, ['install', 'install-child'])
      const groups = pids.map((pid) =>
        Number(execFileSync('ps', ['-o', 'pgid=', '-p', String(pid)], { encoding: 'utf8' }).trim())
      )
      assert.deepEqual(groups, [child.pid, child.pid])
      // The parent died: only stdin closes. The install's own child must not outlive the script.
      const exited = exitOf(child)
      child.stdin?.end()
      await exited
      for (const pid of pids) assert.ok(await gone(pid), `pid ${pid} is gone`)
    } finally {
      if (child.exitCode === null && child.signalCode === null && child.pid)
        process.kill(-child.pid, 'SIGKILL')
      rmSync(fake.root, { recursive: true, force: true })
    }
  })
})

describe('the environment the daemon inherits', () => {
  it('drops every analytics and trace setting Open Design reads, and the API token settings', () => {
    const env = inheritedEnv({
      PATH: '/bin',
      HOME: '/h',
      POSTHOG_KEY: 'k',
      LANGFUSE_PUBLIC_KEY: 'k',
      OPEN_DESIGN_TELEMETRY_RELAY_URL: 'u',
      OPEN_DESIGN_OBJECT_RELAY_URL: 'u',
      OPEN_DESIGN_VELA_TELEMETRY: '1',
      OPEN_DESIGN_AMR_ANALYTICS_URL: 'u',
      OPEN_DESIGN_AMR_ANALYTICS_ENV: 'prod',
      OD_STOCK_ANALYTICS_DEVICE_ID: 'd',
      OD_STOCK_ANALYTICS_SESSION_ID: 's',
      OD_TELEMETRY_ENV: 'prod',
      OD_API_TOKEN: 't',
      OD_DISABLE_API_AUTH: '1'
    })
    assert.deepEqual(env, { PATH: '/bin', HOME: '/h' })
  })
})
