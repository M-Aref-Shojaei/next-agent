// Run: node --test apps/design/tools/dev/open-design/tests/server.test.ts
// Needs the vendor/open-design submodule (first run installs and builds it).
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createConnection } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

import { start } from '../src/server.ts'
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
