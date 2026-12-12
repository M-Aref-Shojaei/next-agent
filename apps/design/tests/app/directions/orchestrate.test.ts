import { describe, expect, test } from 'bun:test'

import { createDeferred } from '@open-pencil/std/async'

import {
  OpenDesignError,
  type OpenDesignClient,
  type OpenDesignRun,
  type RunStatus
} from '@/app/directions/client'
import { startDirections, type DirectionState } from '@/app/directions/orchestrate'
import { CRITIQUE_FILE, POSTURES } from '@/app/directions/prompts'

interface Project {
  messages: string[]
  runs: OpenDesignRun[]
}

/**
 * A stand-in for the daemon: every run succeeds and writes `index.html` unless `failProject`
 * names the project's posture; `hold` keeps a project's runs open until it settles.
 */
function fakeClient(
  options: {
    failPosture?: string
    critique?: string
    /** What the agent says while it works. */
    say?: string
    /** Runs succeed without writing a page. */
    noPage?: boolean
    holdCritique?: Promise<undefined>
    holdPosture?: { posture: string; until: Promise<undefined> }
  } = {}
) {
  const projects = new Map<string, Project>()
  const cancelled: string[] = []
  let next = 0
  const project = (id: string) => {
    const found = projects.get(id)
    if (!found) throw new Error(`no project ${id}`)
    return found
  }
  const failing = (id: string) => !!options.failPosture && id.includes(`-${options.failPosture}-`)
  const client: OpenDesignClient = {
    connection: { url: 'http://127.0.0.1:1', token: '' },
    listAgents: async () => [],
    createProject: async (id) => {
      projects.set(id, { messages: [], runs: [] })
    },
    startRun: async ({ projectId, message }) => {
      const id = `run-${next++}`
      project(projectId).messages.push(message)
      project(projectId).runs.push({ id, status: 'running' })
      return id
    },
    runStatus: async (id) => ({ id, status: 'succeeded' }),
    followRun: async (runId, follow) => {
      const owner = [...projects.entries()].find(([, p]) => p.runs.some((r) => r.id === runId))
      const [projectId, p] = owner ?? ['', { messages: [], runs: [] }]
      follow?.onEvent?.({
        event: 'agent',
        data: JSON.stringify({ type: 'text_delta', delta: options.say ?? '' }),
        id: null
      })
      const hold = options.holdPosture
      if (hold && projectId.includes(`-${hold.posture}-`)) {
        await Promise.race([
          hold.until,
          new Promise((_, reject) => {
            follow?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
          })
        ])
      }
      if (options.holdCritique && p.messages.at(-1)?.includes(CRITIQUE_FILE))
        await options.holdCritique
      const status: RunStatus = failing(projectId) ? 'failed' : 'succeeded'
      for (const run of p.runs) if (run.id === runId) run.status = status
      return status
    },
    listRuns: async (projectId) => project(projectId).runs,
    waitForIdle: async (projectId) => project(projectId).runs,
    cancelRun: async (runId) => {
      cancelled.push(runId)
    },
    listFiles: async () => (options.noPage ? [] : [{ name: 'index.html', mtime: 1 }]),
    readFile: async (projectId, name) => {
      if (name === CRITIQUE_FILE) {
        if (options.critique === undefined) throw new OpenDesignError('http', 'missing', 404)
        return options.critique
      }
      return `<h1>${projectId}</h1>`
    },
    lint: async () => [{ severity: 'P0' }, { severity: 'P2' }]
  }
  return { client, projects, cancelled }
}

/** Lets the directions' pending promises run. */
function nextTask() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0)
  })
}

/** No interest in updates. */
const ignore = (): undefined => undefined

const REQUEST = { brief: 'A coffee shop', agentId: 'hermes', designMd: null, critique: false }

function track() {
  const updates: Array<{ index: number; state: DirectionState }> = []
  return {
    updates,
    onChange: (index: number, state: DirectionState) => updates.push({ index, state })
  }
}

describe('directions', () => {
  test('start every direction at once, each its own project with its own posture', async () => {
    const { client, projects } = fakeClient()
    const session = startDirections(client, { ...REQUEST, count: 4 }, ignore)
    // All projects exist before any direction has finished.
    await Promise.resolve()
    await Promise.resolve()
    expect(projects.size).toBe(4)
    await session.settled
    expect(session.directions.map((d) => d.posture)).toEqual(POSTURES.slice(0, 4))
    expect(new Set(session.directions.map((d) => d.projectId)).size).toBe(4)
    for (const direction of session.directions) {
      expect(direction.phase).toBe('done')
      expect(direction.html).toContain(direction.projectId ?? 'missing')
      expect(direction.events).toBe(1)
    }
  })

  test('keep three to five directions', () => {
    const { client } = fakeClient()
    expect(startDirections(client, { ...REQUEST, count: 9 }, ignore).directions).toHaveLength(5)
  })

  test('send the brief and the selected design system with every direction', async () => {
    const { client, projects } = fakeClient()
    const designMd = '# Brand\n\nPrimary: #123456'
    await startDirections(client, { ...REQUEST, count: 3, designMd }, ignore).settled
    for (const { messages } of projects.values()) {
      expect(messages[0]).toContain('A coffee shop')
      expect(messages[0]).toContain('Primary: #123456')
    }
  })

  test('a failing direction does not stop the others', async () => {
    const { client } = fakeClient({ failPosture: 'bold' })
    const session = startDirections(client, { ...REQUEST, count: 3 }, ignore)
    await session.settled
    const phases = session.directions.map((d) => [d.posture, d.phase, d.error?.code ?? null])
    expect(phases).toEqual([
      ['minimal', 'done', null],
      ['bold', 'failed', 'run-failed'],
      ['editorial', 'done', null]
    ])
  })

  test('cancelling one direction stops its runs and leaves the others', async () => {
    const until = createDeferred<undefined>()
    const { client, cancelled } = fakeClient({
      holdPosture: { posture: 'minimal', until: until.promise }
    })
    const session = startDirections(client, { ...REQUEST, count: 3 }, ignore)
    await nextTask()
    await session.cancel(0)
    until.resolve(undefined)
    await session.settled
    expect(session.directions.map((d) => d.phase)).toEqual(['canceled', 'done', 'done'])
    expect(cancelled).toHaveLength(1)
  })

  test('show a finished page before its score, then the score', async () => {
    const hold = createDeferred<undefined>()
    const { client } = fakeClient({
      holdCritique: hold.promise,
      critique: 'Scores: {"philosophy":7,"hierarchy":8,"detail":6,"functionality":9,"innovation":5}'
    })
    const { updates, onChange } = track()
    const session = startDirections(client, { ...REQUEST, count: 3, critique: true }, onChange)
    while (!session.directions.every((d) => d.phase === 'done')) await nextTask()
    expect(session.directions.map((d) => d.critique.state)).toEqual([
      'scoring',
      'scoring',
      'scoring'
    ])
    hold.resolve(undefined)
    await session.settled
    expect(session.directions[0].critique).toEqual({
      state: 'scored',
      scores: { philosophy: 7, hierarchy: 8, detail: 6, functionality: 9, innovation: 5 }
    })
    expect(session.directions[0].lint).toEqual({ blocking: 1, total: 2 })
    expect(updates.length).toBeGreaterThan(0)
  })

  test('a direction the agent cannot score says so and keeps its page', async () => {
    const { client } = fakeClient({ critique: 'I think it is nice.' })
    const session = startDirections(client, { ...REQUEST, count: 3, critique: true }, ignore)
    await session.settled
    for (const direction of session.directions) {
      expect(direction.phase).toBe('done')
      expect(direction.critique).toEqual({ state: 'not-scored' })
    }
  })

  test('a run without a page fails with what the agent said instead', async () => {
    const { client } = fakeClient({ noPage: true, say: 'The runtime is paused.' })
    const session = startDirections(client, { ...REQUEST, count: 3 }, ignore)
    await session.settled
    expect(session.directions[0].error).toEqual({
      code: 'no-html',
      detail: 'The runtime is paused.'
    })
  })

  test('an unreachable daemon fails each direction with that reason', async () => {
    const { client } = fakeClient()
    client.createProject = async () => {
      throw new OpenDesignError('unreachable', 'down')
    }
    const session = startDirections(client, { ...REQUEST, count: 3 }, ignore)
    await session.settled
    expect(session.directions.map((d) => d.error?.code)).toEqual([
      'unreachable',
      'unreachable',
      'unreachable'
    ])
  })
})
