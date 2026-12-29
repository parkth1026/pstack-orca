import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import activate, { collectTargets, deactivate, detectAgents, dispatchPrompt, listAgentModels, orcaLaunch } from '../main.mjs'

const PLUGIN_VERSION = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8')).version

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

test('plugin worker registers 10 handlers, updates statusBar, and auto-resyncs drifted installs', async (t) => {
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
    ['agent-models', 'cleanup-legacy', 'dispatch', 'open-guide', 'prompts', 'remove', 'save-routing', 'status', 'sync', 'targets']
  )
  assert.deepEqual(
    [...mock.commands.keys()].sort(),
    ['parkth1026-pstack.guide', 'parkth1026-pstack.prompts', 'parkth1026-pstack.status']
  )
  const listedPrompts = await mock.handlers.get('prompts')({ action: 'list', lang: 'zh' })
  assert.equal(listedPrompts.ok, true)
  assert.ok(listedPrompts.items.length >= 15)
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

test('detectAgents passes sanitized launch command and env, and returns no agents on error', async () => {
  const winExec = 'C:\\Users\\parking\\AppData\\Local\\Programs\\orca\\orca.exe'
  const expectedCli = 'C:\\Users\\parking\\AppData\\Local\\Programs\\orca\\resources\\bin\\orca.exe'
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

test('collectTargets and dispatchPrompt fill terminal without Enter, send with Enter, launch agent, and reject invalid inputs', async () => {
  const calls = []
  const orca = {
    log: () => {},
    host: {
      call: async (method, params) => {
        calls.push({ method, params })
        if (method === 'workspace.readContext') {
          return { workspaceId: 'ws-1', displayName: 'demo', branch: 'main', terminals: [{ id: 'term-1', title: 'Codex' }] }
        }
        if (method === 'agents.list') {
          return { agents: [{ terminalId: 'term-1', title: 'Codex CLI', agent: 'codex', state: 'waiting' }] }
        }
        if (method === 'terminal.sendText') return { accepted: true }
        if (method === 'agent.launch') return { terminalId: 'term-new' }
        return { ok: true }
      },
    },
  }

  const targets = await collectTargets(orca, async () => [{ id: 'codex', name: 'Codex' }])
  assert.equal(targets.ok, true)
  assert.equal(targets.terminals[0].id, 'term-1')
  assert.equal(targets.terminals[0].title, 'Codex CLI')

  const fill = await dispatchPrompt(orca, { mode: 'fill-terminal', targetId: 'term-1', text: '/poteto-mode fix bug' })
  assert.equal(fill.ok, true)
  assert.deepEqual(calls.at(-1), { method: 'terminal.sendText', params: { terminalId: 'term-1', text: '/poteto-mode fix bug', enter: false } })

  const send = await dispatchPrompt(orca, { mode: 'send-terminal', targetId: 'term-1', text: '/poteto-mode fix bug' })
  assert.equal(send.ok, true)
  assert.deepEqual(calls.at(-1), { method: 'terminal.sendText', params: { terminalId: 'term-1', text: '/poteto-mode fix bug', enter: true } })

  const launch = await dispatchPrompt(orca, { mode: 'launch-agent', agent: 'codex', text: '/poteto-mode build' })
  assert.equal(launch.ok, true)
  assert.equal(launch.terminalId, 'term-new')

  assert.equal((await dispatchPrompt(orca, { mode: 'fill-terminal', targetId: 'term-1', text: '   ' })).code, 'invalid_config')
  assert.equal((await dispatchPrompt(orca, { mode: 'send-chat', targetId: 'bad', text: 'hi' })).code, 'invalid_config')
  assert.equal((await dispatchPrompt(orca, { mode: 'launch-agent', agent: 'bad & cli', text: 'hi' })).code, 'invalid_config')
})

test('collectTargets reports a failure only when no target source answers', async (t) => {
  const savedCli = process.env.ORCA_CLI_COMMAND
  process.env.ORCA_CLI_COMMAND = join(tmpdir(), 'pstack-missing-orca.exe')
  t.after(() => {
    if (savedCli === undefined) delete process.env.ORCA_CLI_COMMAND
    else process.env.ORCA_CLI_COMMAND = savedCli
  })
  const orcaWith = (answers) => ({
    log: () => {},
    host: {
      call: async (method) => {
        if (!(method in answers)) throw new Error(`${method} is down`)
        return answers[method]
      },
    },
  })
  const collect = (answers, agentsCache) => {
    const orca = orcaWith(answers)
    return collectTargets(orca, agentsCache ?? (() => detectAgents(orca)))
  }

  const down = await collect({})
  assert.deepEqual([down.ok, down.code], [false, 'io_error'])
  assert.match(down.message, /workspace\.readContext is down/)
  assert.equal((await collect({}, async () => { throw new Error('cache is down') })).ok, false)
  assert.equal((await collectTargets({}, async () => [])).ok, false)

  const nothing = { ok: true, workspace: null, terminals: [], chats: [], agents: [] }
  assert.deepEqual(await collect({ 'workspace.readContext': null }), nothing)
  assert.deepEqual(await collect({ 'agents.list': { agents: [] } }), nothing)
  assert.deepEqual(await collect({}, async () => [{ id: 'codex', name: 'Codex' }]), { ...nothing, agents: [{ id: 'codex', name: 'Codex' }] })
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
