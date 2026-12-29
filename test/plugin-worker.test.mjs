import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { quickStartIndex } from '../ui/catalog.mjs'
import activate, { deactivate, detectAgents, listAgentModels, orcaLaunch } from '../main.mjs'

const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8'))
const PLUGIN_VERSION = manifest.version

test('the plugin contributes only setup, status and guide, with no shortcut or host grants', () => {
  assert.deepEqual(manifest.capabilities, [])
  assert.deepEqual(manifest.contributes.panels.map((p) => p.id), ['pstack-setup'])
  assert.deepEqual(manifest.contributes.commands.map((c) => c.id), ['parkth1026-pstack.status', 'parkth1026-pstack.guide'])
  assert.equal(manifest.contributes.keybindings, undefined)
})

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

test('plugin worker registers seven handlers, updates statusBar, and auto-resyncs drifted installs', async (t) => {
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
    ['agent-models', 'cleanup-legacy', 'open-guide', 'remove', 'save-routing', 'status', 'sync']
  )
  assert.deepEqual(
    [...mock.commands.keys()].sort(),
    ['parkth1026-pstack.guide', 'parkth1026-pstack.status']
  )
  await deactivate()
  assert.equal((await mock.handlers.get('agent-models')({ agent: 'x & calc' })).code, 'invalid_config')
  assert.match(mock.statusUpdates.at(-1).text, /not installed/)

  const syncRes = await mock.handlers.get('sync')({ hosts: ['codex'] })
  assert.equal(syncRes.ok, true)
  assert.match(mock.statusUpdates.at(-1).text, new RegExp(`v${PLUGIN_VERSION.replaceAll('.', '\\.')}`))

  const cfgPath = join(fakeHome, '.config', 'pstack-orca', 'config.json')
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
  cfg.pluginVersion = '0.6.0'
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2), 'utf8')

  const mock2 = makeMockOrca()
  await activate(mock2.orca)
  assert.ok(mock2.logs.some((l) => l.includes('auto-resync')))
  assert.equal(JSON.parse(readFileSync(cfgPath, 'utf8')).pluginVersion, PLUGIN_VERSION)

  const rmRes = await mock2.handlers.get('remove')({ hosts: ['codex'] })
  assert.equal(rmRes.ok, true)
  assert.match(mock2.statusUpdates.at(-1).text, /not installed/)
})

test('orcaLaunch resolves Windows Electron worker CLI binary and strips ELECTRON_RUN_AS_NODE', () => {
  const winExec = 'C:\\Users\\example-user\\AppData\\Local\\Programs\\orca\\orca.exe'
  const expectedCli = 'C:\\Users\\example-user\\AppData\\Local\\Programs\\orca\\resources\\bin\\orca.exe'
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

test('detectAgents passes sanitized launch command and env, and returns no agents on error', async () => {
  const winExec = 'C:\\Users\\example-user\\AppData\\Local\\Programs\\orca\\orca.exe'
  const expectedCli = 'C:\\Users\\example-user\\AppData\\Local\\Programs\\orca\\resources\\bin\\orca.exe'
  const calls = []
  const agents = await detectAgents(makeMockOrca().orca, {
    platform: 'win32',
    execPath: winExec,
    env: { PATH: 'C:\\Windows', ELECTRON_RUN_AS_NODE: '1' },
    pathExists: (p) => p === expectedCli,
    run: async (cmd, args, opts) => {
      calls.push({ cmd, args, opts })
      return JSON.stringify({
        ok: true,
        result: { agents: [{ id: 'codex', name: 'Codex' }, { id: 'opencode' }, { id: 'zcode' }, { id: 'codex' }] },
      })
    },
  })
  assert.deepEqual(agents, [
    { id: 'codex', name: 'Codex' },
    { id: 'opencode', name: 'OpenCode' },
    { id: 'zcode', name: 'zcode' },
  ])
  assert.equal(calls.length, 1)
  assert.equal(calls[0].cmd, expectedCli)
  assert.deepEqual(calls[0].args, ['agent', 'installed', '--json'])
  assert.equal('ELECTRON_RUN_AS_NODE' in calls[0].opts.env, false)
  assert.equal(calls[0].opts.env.PATH, 'C:\\Windows')

  const failMock = makeMockOrca()
  const fallback = await detectAgents(failMock.orca, {
    platform: 'win32',
    execPath: winExec,
    env: { ELECTRON_RUN_AS_NODE: '1' },
    pathExists: () => false,
    run: async () => {
      throw new Error('boom')
    },
  })
  assert.deepEqual(fallback, [])
  assert.ok(failMock.logs.some((l) => l.includes('agent probe failed')))
})

test('listAgentModels retries without --worktree when the current workspace probe fails', async () => {
  const calls = []
  const models = await listAgentModels('codex', {
    env: {},
    run: async (cmd, args) => {
      calls.push(args)
      if (args.includes('--worktree')) return JSON.stringify({ ok: false, error: { message: 'no workspace' } })
      return JSON.stringify({ ok: true, result: { models: [{ id: 'gpt-6.3-astra', efforts: [{ value: 'high' }, 'low'] }] } })
    },
  })
  assert.equal(calls.length, 2)
  assert.deepEqual(models, [{ id: 'gpt-6.3-astra', label: 'gpt-6.3-astra', isDefault: false, efforts: ['high', 'low'] }])
})

test('listAgentModels rejects invalid agent ids before invoking run', async () => {
  let called = 0
  const run = async () => {
    called += 1
    return JSON.stringify({ ok: true, result: { models: [] } })
  }
  for (const badAgent of ['x & calc', '', null, 123]) {
    await assert.rejects(
      () => listAgentModels(badAgent, { env: {}, run }),
      { message: `Invalid agent id: '${String(badAgent)}'` }
    )
  }
  assert.equal(called, 0)
})

test('Windows .cmd/.bat launch rejects unsafe cmd.exe metacharacters before spawning cmd.exe', { skip: process.platform !== 'win32' }, async () => {
  for (const unsafeCmd of [
    'C:\\orca"x.cmd',
    'C:\\orca%PATH%.cmd',
    'C:\\orca!VAR!.bat',
    'C:\\orca&calc.cmd',
    'C:\\orca|calc.cmd',
    'C:\\orca<in.cmd',
    'C:\\orca>out.cmd',
    'C:\\orca^x.cmd',
    'C:\\orca\rcalc.cmd',
    'C:\\orca\ncalc.cmd',
  ]) {
    await assert.rejects(
      () => listAgentModels('codex', { env: { ORCA_CLI_COMMAND: unsafeCmd } }),
      /Unsafe cmd\.exe argument/
    )
  }
  const mock = makeMockOrca()
  const agents = await detectAgents(mock.orca, { env: { ORCA_CLI_COMMAND: 'C:\\orca&calc.cmd' } })
  assert.deepEqual(agents, [])
  assert.ok(mock.logs.some((l) => l.includes('Unsafe cmd.exe argument')))
})

test('Quick Start passes literal UTF-8 to the clipboard utility and reports a failed write', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'pstack-copy-test-'))
  const saved = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = home
  const output = join(home, 'clipboard')
  const spawn = childProcess.spawn
  const command = '$poteto-mode <现象>。复现并验证。'
  let exitCode = 0
  const utility = t.mock.method(childProcess, 'spawn', (cmd, args, options) => {
    assert.ok(['powershell.exe', 'pbcopy', 'wl-copy', 'xclip'].includes(cmd))
    assert.ok(!args.join(' ').includes(command))
    return spawn(process.execPath, ['-e', `
      const fs = require('node:fs')
      fs.writeFileSync(process.argv[1], fs.readFileSync(0))
      process.exitCode = ${exitCode}
    `, output], options)
  })
  syncBuiltinESMExports()
  t.after(async () => {
    utility.mock.restore()
    syncBuiltinESMExports()
    await deactivate()
    if (saved === undefined) delete process.env.XDG_CONFIG_HOME
    else process.env.XDG_CONFIG_HOME = saved
    rmSync(home, { recursive: true, force: true })
  })
  const mock = makeMockOrca()
  await activate(mock.orca)
  const copy = (text) => mock.handlers.get('open-guide')({ action: 'copy-command', command: text })
  assert.equal((await copy('/how\n/why')).code, 'invalid_config')
  assert.equal(utility.mock.callCount(), 0)
  assert.deepEqual(await copy(command), { ok: true, copied: true })
  assert.equal(readFileSync(output, 'utf8'), command)
  exitCode = 1
  assert.equal((await copy('/how')).code, 'io_error')

  const writes = []
  utility.mock.mockImplementation(() => {
    const child = new EventEmitter()
    child.stdin = new EventEmitter()
    child.stdin.end = (value) => {
      writes.push(value)
      child.emit('close', 0)
    }
    return child
  })
  for (const lang of ['zh', 'en']) {
    for (const prefix of ['/', '$']) {
      const { groups } = quickStartIndex('', lang, prefix)
      const rows = groups.flatMap((group) => group.sections.flatMap((section) => section.items))
      assert.equal(rows.length, 74)
      for (const { code } of rows) {
        assert.deepEqual(await copy(code), { ok: true, copied: true }, code)
        assert.equal(writes.at(-1), code)
      }
    }
  }
  assert.equal(writes.length, 296)
})

test('concurrent open-guide calls share one server and deactivate stops it', async (t) => {
  const fakeHome = mkdtempSync(join(tmpdir(), 'pstack-worker-test-'))
  const cli = join(fakeHome, process.platform === 'win32' ? 'orca.cmd' : 'orca.sh')
  const reply = '{"ok":true,"result":{"tabs":[]}}'
  writeFileSync(cli, process.platform === 'win32' ? `@echo ${reply}\r\n` : `#!/bin/sh\necho '${reply}'\n`, { mode: 0o755 })
  const env = { HOME: fakeHome, USERPROFILE: fakeHome, XDG_CONFIG_HOME: join(fakeHome, '.config'), ORCA_CLI_COMMAND: cli }
  const savedEnv = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]))
  Object.assign(process.env, env)
  t.after(async () => {
    await deactivate()
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
    rmSync(fakeHome, { recursive: true, force: true, maxRetries: 4 })
  })

  const mock = makeMockOrca()
  await activate(mock.orca)
  const open = mock.handlers.get('open-guide')
  const [a, b] = await Promise.all([open({}), open({})])
  assert.equal(a.ok, true, a.message)
  assert.equal(a.url, b.url)
  assert.equal((await fetch(a.url)).status, 200)
  await deactivate()
  await assert.rejects(fetch(a.url))
})

test('open-guide navigates an already open guide tab to the requested language', async (t) => {
  const fakeHome = mkdtempSync(join(tmpdir(), 'pstack-worker-test-'))
  const calls = join(fakeHome, 'calls.jsonl')
  const script = join(fakeHome, 'orca.mjs')
  writeFileSync(script, `
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
const args = process.argv.slice(2)
const seen = existsSync(${JSON.stringify(calls)}) ? readFileSync(${JSON.stringify(calls)}, 'utf8').trim().split('\\n').map((l) => JSON.parse(l)) : []
appendFileSync(${JSON.stringify(calls)}, JSON.stringify(args) + '\\n')
if (args[0] === 'goto' && existsSync(${JSON.stringify(join(fakeHome, 'fail-goto'))})) process.exit(1)
const tabs = seen.filter((a) => a[0] === 'tab' && a[1] === 'create').map((a) => ({ browserPageId: 'page-1', url: a[a.indexOf('--url') + 1] }))
console.log(JSON.stringify({ ok: true, result: { tabs } }))
`)
  const cli = join(fakeHome, process.platform === 'win32' ? 'orca.cmd' : 'orca.sh')
  writeFileSync(cli, process.platform === 'win32' ? `@"${process.execPath}" "${script}" %*\r\n` : `#!/bin/sh\nexec '${process.execPath}' '${script}' "$@"\n`, { mode: 0o755 })
  const env = { HOME: fakeHome, USERPROFILE: fakeHome, XDG_CONFIG_HOME: join(fakeHome, '.config'), ORCA_CLI_COMMAND: cli }
  const savedEnv = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]))
  Object.assign(process.env, env)
  t.after(async () => {
    await deactivate()
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
    rmSync(fakeHome, { recursive: true, force: true, maxRetries: 4 })
  })

  const mock = makeMockOrca()
  await activate(mock.orca)
  const open = mock.handlers.get('open-guide')
  const first = await open({ lang: 'zh' })
  assert.deepEqual([first.reused, first.navigated], [false, true])
  const second = await open({ section: 'prompts', lang: 'en' })
  assert.deepEqual([second.reused, second.navigated], [true, true])
  assert.match(second.url, /#prompts\?lang=en$/)
  const sent = readFileSync(calls, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  assert.deepEqual(sent.at(-1), ['goto', '--url', second.url, '--page', 'page-1', '--json'])
  assert.equal(sent.filter((a) => a[1] === 'create').length, 1)

  writeFileSync(join(fakeHome, 'fail-goto'), '')
  const stuck = await open({ lang: 'zh' })
  assert.deepEqual([stuck.ok, stuck.reused, stuck.navigated], [true, true, false])
  assert.match(await mock.commands.get('parkth1026-pstack.guide')(), /could not move it to the requested section/)
  const after = readFileSync(calls, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  assert.equal(after.filter((a) => a[1] === 'create').length, 1)
  assert.match(mock.logs.at(-1), /guide tab reuse failed/)
})
