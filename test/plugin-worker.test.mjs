import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import activate from '../main.mjs'

function makeMockOrca() {
  const handlers = new Map()
  const commands = new Map()
  const statusUpdates = []
  const logs = []
  const orca = {
    log: (msg) => logs.push(msg),
    commands: { register: (id, fn) => commands.set(id, fn) },
    panels: { handle: (name, fn) => handlers.set(name, fn) },
    host: {
      has: (method) => method === 'statusBar.update',
      call: async (method, params) => {
        if (method === 'statusBar.update') statusUpdates.push(params)
        return { ok: true }
      },
    },
  }
  return { orca, handlers, commands, statusUpdates, logs }
}

test('plugin worker registers only 5 handlers, updates statusBar, and auto-resyncs drifted installs', async (t) => {
  const fakeHome = mkdtempSync(join(tmpdir(), 'pstack-worker-test-'))
  const savedEnv = {
    HOME: process.env.HOME,
    USERPROFILE: process.env.USERPROFILE,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
  }
  process.env.HOME = fakeHome
  process.env.USERPROFILE = fakeHome
  process.env.XDG_CONFIG_HOME = join(fakeHome, '.config')
  t.after(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
    rmSync(fakeHome, { recursive: true, force: true, maxRetries: 4 })
  })

  const mock = makeMockOrca()
  await activate(mock.orca)

  assert.deepEqual(
    [...mock.handlers.keys()].sort(),
    ['cleanup-legacy', 'remove', 'save-routing', 'status', 'sync']
  )
  assert.match(mock.statusUpdates.at(-1).text, /not installed/)

  const syncRes = await mock.handlers.get('sync')({ hosts: ['codex'] })
  assert.equal(syncRes.ok, true)
  assert.match(mock.statusUpdates.at(-1).text, /v1\.0\.0/)

  const cfgPath = join(fakeHome, '.config', 'pstack-orca', 'config.json')
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
  cfg.pluginVersion = '0.9.9'
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2), 'utf8')

  const mock2 = makeMockOrca()
  await activate(mock2.orca)
  assert.ok(mock2.logs.some((l) => l.includes('auto-resync')))
  assert.equal(JSON.parse(readFileSync(cfgPath, 'utf8')).pluginVersion, '1.0.0')

  const rmRes = await mock2.handlers.get('remove')({ hosts: ['codex'] })
  assert.equal(rmRes.ok, true)
  assert.match(mock2.statusUpdates.at(-1).text, /not installed/)
})
