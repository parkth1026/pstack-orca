import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import activate, { detectAvailableAgents, orcaLaunch } from '../main.mjs'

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

test('orcaLaunch resolves Windows Electron worker CLI binary and strips ELECTRON_RUN_AS_NODE', () => {
  const winExec = 'C:\\Users\\parking\\AppData\\Local\\Programs\\orca\\orca.exe'
  const expectedCli = 'C:\\Users\\parking\\AppData\\Local\\Programs\\orca\\resources\\bin\\orca.exe'
  const winEnv = { PATH: 'C:\\Windows', ELECTRON_RUN_AS_NODE: '1' }
  const winLaunch = orcaLaunch(winEnv, winExec, {
    platform: 'win32',
    pathExists: (p) => p === expectedCli,
  })
  assert.equal(winLaunch.command, expectedCli)
  assert.equal('ELECTRON_RUN_AS_NODE' in winLaunch.env, false)
  assert.equal(winLaunch.env.PATH, 'C:\\Windows')
  assert.equal(winEnv.ELECTRON_RUN_AS_NODE, '1')

  const overrideLaunch = orcaLaunch(
    { ORCA_CLI_COMMAND: 'custom-orca', Electron_Run_As_Node: '1' },
    winExec,
    { platform: 'win32', pathExists: () => true }
  )
  assert.equal(overrideLaunch.command, 'custom-orca')
  assert.equal(Object.keys(overrideLaunch.env).some((k) => k.toLowerCase() === 'electron_run_as_node'), false)

  const devLaunch = orcaLaunch({ ORCA_DEV_REPO_ROOT: '/repo' }, '/usr/bin/node', { platform: 'linux' })
  assert.equal(devLaunch.command, 'orca-dev')

  const linuxOutside = orcaLaunch({}, '/usr/bin/node', { platform: 'linux' })
  assert.equal(linuxOutside.command, 'orca-ide')

  const linuxInside = orcaLaunch({ ORCA_TERMINAL_HANDLE: 'term-1' }, '/usr/bin/node', { platform: 'linux' })
  assert.equal(linuxInside.command, 'orca')

  const missingCli = orcaLaunch({}, winExec, { platform: 'win32', pathExists: () => false })
  assert.equal(missingCli.command, 'orca')
})

test('detectAvailableAgents passes sanitized launch command and env, and falls back on error', () => {
  const winExec = 'C:\\Users\\parking\\AppData\\Local\\Programs\\orca\\orca.exe'
  const expectedCli = 'C:\\Users\\parking\\AppData\\Local\\Programs\\orca\\resources\\bin\\orca.exe'
  const calls = []
  const agents = detectAvailableAgents(makeMockOrca().orca, {
    platform: 'win32',
    execPath: winExec,
    env: { PATH: 'C:\\Windows', ELECTRON_RUN_AS_NODE: '1' },
    pathExists: (p) => p === expectedCli,
    execFile: (cmd, args, opts) => {
      calls.push({ cmd, args, opts })
      return JSON.stringify({
        ok: true,
        result: { agents: [{ id: 'codex' }, { id: 'opencode' }, { id: 'copilot' }, { id: 'codex' }] },
      })
    },
  })
  assert.deepEqual(agents, ['codex', 'opencode', 'copilot'])
  assert.equal(calls.length, 1)
  assert.equal(calls[0].cmd, expectedCli)
  assert.deepEqual(calls[0].args, ['agent', 'installed', '--json'])
  assert.equal('ELECTRON_RUN_AS_NODE' in calls[0].opts.env, false)
  assert.equal(calls[0].opts.env.PATH, 'C:\\Windows')

  const failMock = makeMockOrca()
  const fallback = detectAvailableAgents(failMock.orca, {
    platform: 'win32',
    execPath: winExec,
    env: { ELECTRON_RUN_AS_NODE: '1' },
    pathExists: () => false,
    execFile: () => {
      throw new Error('boom')
    },
  })
  assert.deepEqual(fallback, ['claude', 'codex', 'antigravity'])
  assert.ok(failMock.logs.some((l) => l.includes('agent probe failed')))
})
