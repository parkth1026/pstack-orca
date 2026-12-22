import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { autoSync, install, pstackHome, registry, status, summarize, uninstall } from '../skill-placement.mjs'
import { contents, fingerprint } from '../runtime/integrity.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = path => readFileSync(path, 'utf8')
const pluginVersion = JSON.parse(read(join(root, 'orca-plugin.json'))).version

function fixture(t, profiles = []) {
  const home = mkdtempSync(join(tmpdir(), 'pstack journey '))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 4 }))
  for (const dir of profiles) mkdirSync(join(home, dir), { recursive: true })
  const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: join(home, '.codex') }
  for (const key of Object.keys(env)) if (/^ORCA_/i.test(key)) delete env[key]
  const run = (args, extra = {}) => {
    const script = args[0] === 'doctor' ? 'doctor.mjs' : 'place.mjs'
    const argv = script === 'doctor.mjs' ? [] : args
    return spawnSync(process.execPath, [join(root, 'scripts', script), ...argv, '--home', home], {
      env: { ...env, ...extra }, cwd: home, encoding: 'utf8', windowsHide: true,
    })
  }
  return { home, run, env }
}

function json(result, code = 0) {
  assert.equal(result.status, code, result.stderr || result.stdout)
  return JSON.parse(result.stdout)
}

test('empty installs and missing requested hosts fail before any write', t => {
  const { home, run } = fixture(t)
  assert.match(json(run(['install', '--json']), 1).error, /No supported host.*Start/)
  mkdirSync(join(home, '.codex'))
  const args = ['install', '--agent', 'codex', '--agent', 'claude', '--json']
  for (const flags of [[], ['--dry-run']]) {
    assert.match(json(run([...args, ...flags]), 1).error, /Claude Code profile missing.*Start Claude Code/)
    assert.ok(!existsSync(pstackHome(home)))
    assert.ok(!existsSync(join(home, '.codex/skills')))
  }
  assert.match(json(run(['install', '--agent', 'unknown-agent', '--json']), 1).error, /Unknown agent/)
})

test('Antigravity initialization errors identify the CLI check before writing', t => {
  const { home, run } = fixture(t, ['.gemini/antigravity-cli'])
  const result = json(run(['install', '--agent', 'antigravity', '--json']), 1)
  assert.match(result.error, /Initialize Antigravity CLI.*agy agents/)
  assert.ok(!existsSync(pstackHome(home)))
})

test('activation, status, preview and cancel are read-only. Only a reviewed selection may be applied once', t => {
  const { home, env } = fixture(t, ['.codex', '.claude', '.gemini/antigravity-cli'])
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval', `
    import assert from 'node:assert/strict'
    import { existsSync, mkdirSync, realpathSync } from 'node:fs'
    import { homedir } from 'node:os'
    import activate from '${new URL('../main.mjs', import.meta.url).href}'
    import { autoSync, registry, pstackHome, uninstall } from '${new URL('../skill-placement.mjs', import.meta.url).href}'
    import childProcess from 'node:child_process'
    import { syncBuiltinESMExports } from 'node:module'
    childProcess.execFileSync = (exe, args) => {
      assert.deepEqual(args, ['agent', 'installed', '--json'])
      return JSON.stringify({ok:true, result:{agents:[{id:'copilot'}]}})
    }
    syncBuiltinESMExports()
    assert.equal(realpathSync(homedir()), realpathSync(process.cwd()))
    const commands = new Map(), panels = new Map()
    activate({
      commands: { register: (key, run) => commands.set(key, run) },
      panels: { handle: (key, run) => panels.set(key, run) },
    })
    await new Promise(resolve => setImmediate(resolve))
    assert.match(commands.get('parkth1026-pstack.status')(), /not registered/)
    assert.match(commands.get('parkth1026-pstack.install')(), /pstack setup/)
    const request = (name, input) => panels.get(name)(input)
    assert.deepEqual(request('choices').agents.sort(), ['claude','codex','copilot'])
    for (const agents of [[], ['codex','codex'], ['../codex'], ['antigravity']])
      assert.throws(() => request('preview', { agents }), /selection/)
    const plan = request('preview', { agents: ['claude', 'copilot'], global: true })
    assert.match(plan.text, /Grok/)
    assert.match(plan.text, /shared .agents/)
    assert.match(plan.text, /claude roles:/)
    assert.match(plan.text, /\.claude/)
    request('cancel', plan)
    assert.throws(() => request('apply', plan), /Review/)
    assert.ok(!existsSync(pstackHome()))
    const codex = request('preview', { agents: ['codex'] })
    request('apply', codex)
    assert.deepEqual(registry(homedir()).hosts, ['codex'])
    assert.throws(() => request('apply', codex), /Review/)
    assert.throws(() => request('preview', { agents: ['claude'] }), /selection/)
    const stale = request('preview', { agents: ['codex', 'claude'] })
    assert.match(stale.text, /claude-profile/)
    uninstall({ only: ['codex'] })
    assert.throws(() => request('apply', stale), /changed/)
    assert.deepEqual(registry(homedir()).hosts, [])
    assert.equal(autoSync(), null)
  `], { cwd: home, env, encoding: 'utf8', windowsHide: true })
  assert.equal(result.status, 0, result.stderr || result.stdout)
})

test('updating preserves registered hosts and global Claude until explicit migration', t => {
  const { home } = fixture(t, ['.codex', '.claude'])
  const tree = join(home, 'previous')
  cpSync(join(root, 'tree'), tree, { recursive: true })
  writeFileSync(join(tree, 'README.md'), 'previous release')
  install({ home, tree, only: ['claude'], claudeProfile: 'global' })
  mkdirSync(join(home, '.zcode'))
  const upgraded = autoSync({ home, detected: ['copilot'] })
  assert.deepEqual(upgraded.agents.map(a => a.agent), ['claude'])
  assert.equal(upgraded.impact.hosts[0].profile, 'global')
  assert.equal(autoSync({ home }), null)
  uninstall({ home, only: ['claude'] })
  assert.equal(autoSync({ home }), null)
  assert.deepEqual(registry(home).hosts, [])
})

test('Claude defaults to an isolated profile. Migration protects personal files and rejects conflicting destinations', t => {
  const { home, run, env } = fixture(t, ['.claude'])
  const profile = join(pstackHome(home), 'claude-profile')
  const config = join(home, '.claude/settings.json')
  writeFileSync(config, '{"env":{"CUSTOM":"user"}}')
  const local = join(home, '.claude/skills/poteto-mode/SKILL.md')
  mkdirSync(join(home, '.claude/skills/poteto-mode'), { recursive: true })
  writeFileSync(local, 'user')
  const args = ['install', '--agent', 'claude', '--json']
  const first = json(run(args))
  const file = join(profile, 'skills/poteto-mode/SKILL.md')
  assert.ok(existsSync(file))
  assert.equal(first.impact.hosts[0].profile, 'private')
  assert.match(run(['status']).stdout, /CLAUDE_CONFIG_DIR/)
  const check = dir => spawnSync(process.execPath, [join(first.releaseRoot, 'runtime/check.mjs'), 'claude', 'poteto-mode'],
    { cwd: home, env: { ...env, CLAUDE_CONFIG_DIR: dir }, encoding: 'utf8', windowsHide: true })
  assert.match(check(join(home, '.claude')).stderr, /CLAUDE_CONFIG_DIR/)
  assert.equal(check(profile).status, 0)
  const switchTo = (mode, ...options) => run([...args, '--claude-profile', mode, ...options])
  const original = fingerprint(contents(home))
  assert.match(json(switchTo('global'), 1).error, /Cannot switch Claude profiles/)
  assert.equal(fingerprint(contents(home)), original)
  assert.equal(read(local), 'user')
  rmSync(join(home, '.claude/skills/poteto-mode'), { recursive: true })
  const preview = json(switchTo('global', '--dry-run'))
  assert.equal(preview.impact.hosts[0].priorRoot, profile)
  assert.ok(!existsSync(local))
  assert.deepEqual(json(switchTo('global')).impact, preview.impact)
  assert.match(run(['status']).stdout, /Grok/)
  assert.ok(!existsSync(file))
  assert.ok(existsSync(local))
  json(switchTo('private'))
  assert.ok(existsSync(file))
  assert.ok(!existsSync(local))
  writeFileSync(file, 'local edits')
  assert.ok(json(switchTo('global'), 1).error.includes(file))
  assert.equal(read(file), 'local edits')
  assert.ok(!existsSync(local))
  assert.equal(read(config), '{"env":{"CUSTOM":"user"}}')
})

test('preview and apply share one plan, including unchanged registered hosts and single-file repairs', t => {
  const { home, run } = fixture(t, ['.codex', '.claude'])
  const args = ['install', '--agent', 'claude', '--claude-profile', 'global', '--json']
  const preview = json(run([...args, '--dry-run']))
  assert.equal(preview.impact.installedRelease, null)
  assert.match(preview.impact.targetRelease, /^[0-9a-f]{64}$/)
  assert.ok(!existsSync(pstackHome(home)))
  const first = json(run(args))
  assert.deepEqual(first.impact, preview.impact)
  assert.ok(existsSync(join(home, '.claude/skills/poteto-mode/SKILL.md')))
  const add = json(run(['install', '--agent', 'codex', '--json']))
  assert.deepEqual(add.impact.hosts.map(h => [h.agent, h.registered, h.requested, h.affected]), [
    ['claude', true, false, false], ['codex', false, true, true],
  ])
  const repeat = json(run(args))
  assert.equal(repeat.impact.rendererMatch, true)
  assert.equal(repeat.impact.registryChanged, false)
  assert.ok(repeat.impact.hosts.every(h => !h.affected && h.filesChanged === 0))
  const text = run(['install', '--agent', 'claude']).stdout
  assert.match(text, /^Impact[\s\S]*codex: unchanged.*already registered[\s\S]*pstack home:/)
  assert.doesNotMatch(text, /updated|\d+ new\b/)
  const file = join(home, '.codex/skills/poteto-mode/SKILL.md')
  const original = read(file)
  rmSync(file)
  const repair = json(run(args))
  assert.equal(repair.impact.hosts.find(h => h.agent === 'codex').filesChanged, 1)
  assert.equal(repair.agents.find(a => a.agent === 'codex').updated, 1)
  assert.equal(read(file), original)
})

test('a release change with the same upstream version updates registered hosts outside --agent', t => {
  const { home } = fixture(t, ['.codex', '.claude'])
  const tree = join(home, 'previous')
  cpSync(join(root, 'tree'), tree, { recursive: true })
  writeFileSync(join(tree, 'README.md'), 'previous release')
  install({ home, tree, only: ['codex'] })
  const report = status({ home, only: ['codex'] })
  assert.equal(report.version, report.checkoutVersion)
  assert.equal(report.releaseMatch, false)
  assert.equal(report.agents[0].upgradeAvailable, true)
  assert.match(summarize(report), /upgrade available/)
  const options = { home, only: ['claude'] }
  const { impact } = install({ ...options, dryRun: true })
  const codex = impact.hosts.find(h => h.agent === 'codex')
  assert.ok(codex.registered && !codex.requested && codex.affected && codex.filesChanged > 0)
  assert.match(codex.reason, /release/)
  let before
  const applied = install({ ...options, onImpact(plan) {
    before = status({ home }).installedRelease
    assert.deepEqual(plan, impact)
  } })
  assert.equal(before, report.installedRelease)
  assert.deepEqual(applied.impact, impact)
  assert.equal(status({ home }).upgradeAvailable, false)
})

test('renderer drift alone updates the registry without reporting host file changes', t => {
  const { home } = fixture(t, ['.codex'])
  const options = { home, only: ['codex'] }
  install(options)
  const path = join(pstackHome(home), '.hosts.json')
  const registry = JSON.parse(read(path))
  registry.renderer = '0'.repeat(64)
  delete registry.pluginVersion
  writeFileSync(path, JSON.stringify(registry))
  const report = status(options)
  assert.equal(report.installedPluginVersion, 'unknown')
  assert.equal(report.upgradeAvailable, true)
  const { impact } = install(options)
  assert.equal(impact.rendererMatch, false)
  assert.equal(impact.releaseMatch, true)
  assert.equal(impact.registryChanged, true)
  assert.equal(impact.hosts[0].affected, false)
  assert.equal(impact.hosts[0].filesChanged, 0)
  assert.equal(status(options).upgradeAvailable, false)
})

test('status separates native commands, Orca and catalog from unverified runtime states', t => {
  const { home, run } = fixture(t, ['.codex', '.claude', '.gemini/config', '.gemini/antigravity-cli', '.omp/agent'])
  writeFileSync(join(home, '.gemini/config/.migrated'), '')
  const native = ['--agent', 'codex', '--agent', 'claude', '--agent', 'antigravity']
  const installed = run(['install', ...native])
  assert.equal(installed.status, 0, installed.stderr)
  for (const text of [installed.stdout, run(['status', ...native]).stdout]) {
    assert.match(text, /\$poteto-mode/)
    assert.doesNotMatch(text, /--plugin-dir|pstack-orca:/)
    assert.match(text, /Standalone Claude Code.*\/poteto-mode/)
    assert.match(text, /Antigravity CLI.*\/poteto-mode/)
    assert.doesNotMatch(text, /setup-pstack|worker eligible/)
  }
  const report = json(run(['status', ...native, '--json']))
  assert.equal(report.pluginVersion, pluginVersion)
  assert.match(report.version, /^pstack /)
  assert.equal(report.agents.length, 3)
  for (const host of report.agents) {
    assert.equal(host.mode, host.agent + '-native')
    assert.equal(host.installedVersion, report.checkoutVersion)
    assert.equal(host.installed, 'yes')
    assert.equal(host.loaded, 'unknown')
    assert.equal(host.executable, 'not checked')
    assert.equal(host.delegation, 'not checked')
  }
  const orca = run(['status', ...native], { ORCA_STRUCTURED_SESSION: 'true' })
  assert.match(orca.stdout, /mode orca.*loaded unknown.*executable not checked.*delegation not checked/)
  assert.doesNotMatch(orca.stdout, /pstack-orca:/)
  assert.match(orca.stdout, /\$poteto-help.*\$setup-pstack.*\$poteto-mode/)
  assert.match(orca.stdout, /Claude Code: \/poteto-help  \/setup-pstack  \/poteto-mode/)
  assert.doesNotMatch(orca.stdout, /Standalone|worker eligible/)
  assert.equal(run(['install', '--agent', 'omp']).status, 0)
  assert.match(run(['status', '--agent', 'omp']).stdout, /mode catalog[\s\S]*\/setup-pstack/)
})

test('partial installs identify the conflicting files and preserve local changes', t => {
  const { home, run } = fixture(t, ['.codex/skills/poteto-help'])
  const foreign = join(home, '.codex/skills/poteto-help')
  writeFileSync(join(foreign, 'SKILL.md'), 'personal')
  const first = run(['install', '--agent', 'codex'])
  assert.equal(first.status, 1)
  assert.ok(first.stdout.includes(foreign))
  const file = join(home, '.codex/skills/poteto-mode/SKILL.md')
  writeFileSync(file, 'local edit')
  const agent = json(run(['status', '--agent', 'codex', '--json'])).agents[0]
  assert.equal(agent.installed, 'partial')
  assert.ok(agent.conflicts.includes(file))
  for (const message of [run(['status']).stdout, run(['doctor']).stdout, json(run(['install', '--json']), 1).error]) {
    assert.ok(message.includes(file), message)
    assert.match(message, /Back up.*diff.*Restore.*overwrite/)
    assert.doesNotMatch(message, /installer again|\$poteto-mode/)
  }
  assert.equal(read(file), 'local edit')
  assert.equal(read(join(foreign, 'SKILL.md')), 'personal')
})

test('Orca entry points distinguish host roles from the nine model labels', t => {
  const {home} = fixture(t, ['.codex','.claude','.gemini/antigravity-cli','.gemini/config','.omp/agent','.zcode'])
  writeFileSync(join(home,'.gemini/config/.migrated'), '')
  const result = install({home})
  for (const {agent,root} of result.agents) {
    for (const name of ['poteto-mode','poteto-help','no-comments']) {
      const text = read(join(root, name, 'SKILL.md'))
      assert.ok(text.includes('check.mjs" ' + agent + ' role:comment-sicko'))
      assert.ok(text.includes('route ' + agent + ' --role "judgment and prose"'))
      assert.match(text, /absolute path for each input/)
      assert.doesNotMatch(text, /--role (?:role:)?comment-sicko/)
      if (name === 'poteto-mode') {
        assert.match(text, /Orca coordinators only[\s\S]*plan-worker.*start-worker.*inspect-worker/)
        assert.match(text, /current-cli.*without a parent model ID/)
        assert.match(text, /exact parent model ID.*stop.*ask/i)
        assert.match(text, /Never implement the delegated change yourself/)
      } else assert.doesNotMatch(text, /Orca coordinators only/)
    }
  }
})
