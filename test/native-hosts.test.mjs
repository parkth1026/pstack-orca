import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import test from 'node:test'
import { install, pstackHome } from '../skill-placement.mjs'

const read = path => readFileSync(path, 'utf8')

function fixture(t, only) {
  const home = mkdtempSync(join(tmpdir(), 'native hosts '))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 4 }))
  for (const dir of ['.claude', '.gemini/antigravity-cli', '.gemini/config', '.omp/agent', '.zcode'])
    mkdirSync(join(home, dir), { recursive: true })
  writeFileSync(join(home, '.gemini/config/.migrated'), '')
  const { releaseRoot } = install({ home, only, ...(only.includes('claude') && { claudeProfile: 'global' }) })
  const env = { ...process.env, USERPROFILE: home, HOME: home, CODEX_HOME: join(home, '.codex') }
  for (const key of Object.keys(env)) if (/^ORCA_/i.test(key)) delete env[key]
  env.ORCA_CLI_COMMAND = join(home, 'absent-orca')
  function run(file, args, extra = {}) {
    return spawnSync(process.execPath, [join(releaseRoot, 'runtime', file + '.mjs'), ...args], {
      cwd: home, env: { ...env, ...extra }, encoding: 'utf8', windowsHide: true,
    })
  }
  return { home, releaseRoot, release: basename(releaseRoot), run }
}

function json(result) {
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

for (const [host, tool, command] of [
  ['claude', 'Agent', '/poteto-mode'],
  ['antigravity', 'invoke_subagent', '/poteto-mode'],
]) {
  test(host + ' selects its own adapter and inherits without a catalog', t => {
    const { home, releaseRoot, release, run } = fixture(t, [host])
    const mode = host + '-native'
    const adapter = join(releaseRoot, 'docs/harness', host + '.md')
    const settings = join(pstackHome(home), 'config/pstack-models.md')
    const policy = { mode, agent: host, model: null, effort: null, policy: 'inherit-parent', release }
    assert.deepEqual(json(run('models', ['setup', host])), { ...policy, state: 'native' })
    assert.equal(existsSync(settings), false)
    writeFileSync(settings, 'invalid catalog configuration')
    assert.deepEqual(json(run('models', ['route', host, 'inherit-parent'])), policy)
    for (const args of [['setup', host, 'medium'], ['route', host, 'codex'], ['route', host, 'auto'],
      ['route', host, 'inherit-parent', 'other', 'high']]) {
      const result = run('models', args)
      assert.notEqual(result.status, 0)
      assert.match(result.stderr, /inherit-parent/)
    }
    assert.equal(read(settings), 'invalid catalog configuration')
    assert.match(run('models', ['setup', 'codex']).stderr, /unavailable/i)
    const guidance = read(adapter)
    assert.ok(guidance.includes(command))
    assert.ok(guidance.includes(tool))
    assert.match(guidance, /local shell/)
    assert.match(guidance, /Never substitute a direct edit/)
    if (host === 'claude') {
      assert.match(guidance, /start `claude`/)
      for (const text of [guidance, read(join(releaseRoot, 'skills/poteto-help/SKILL.md')), read(join(releaseRoot, 'skills/setup-pstack/SKILL.md'))]) {
        assert.doesNotMatch(text, /--plugin-dir|pstack-orca:/)
      }
      assert.match(guidance, /subagent_type.*"poteto-agent"/)
    } else assert.match(guidance, /invoke_subagent.*registered `poteto-agent`/)
    for (const entry of ['poteto-mode', 'poteto-help', 'setup-pstack', 'role:poteto-agent', 'role:comment-sicko']) {
      const result = json(run('check', [host, entry]))
      assert.equal(result.mode, mode)
      assert.equal(result.adapter, adapter)
      const body = read(result.path)
      assert.ok(body.includes('docs/harness/' + host + '.md'))
      assert.doesNotMatch(body, /^(model|effort):/m)
    }
    const role = json(run('check', [host, 'role:poteto-agent']))
    assert.match(read(role.path), /verify the parent entry.*Never delegate/i)
    writeFileSync(role.path, 'changed')
    assert.match(run('check', [host, 'role:poteto-agent']).stderr, /modified/)
  })
}

test('native instructions precede catalog setup, editing triggers and panel work', t => {
  const { releaseRoot } = fixture(t, ['claude'])
  const skill = name => read(join(releaseRoot, 'skills', name, 'SKILL.md'))
  for (const mode of ['codex-native', 'claude-native', 'antigravity-native']) {
    assert.ok(skill('setup-pstack').split('## Check or preview')[0].includes(mode))
    assert.ok(read(join(releaseRoot, 'skills/poteto-mode/worker.md')).includes(mode))
  }
  for (const command of ['$poteto-mode', '/poteto-mode']) {
    assert.ok(skill('poteto-help').includes('`' + command + '`'))
    assert.ok(skill('setup-pstack').includes('`' + command + '`'))
  }
  assert.doesNotMatch(skill('poteto-help'), /pstack-orca:/)
  assert.doesNotMatch(skill('setup-pstack'), /pstack-orca:/)
  for (const name of ['poteto-mode', 'interrogate']) {
    const first = skill(name).split('## ')[0]
    assert.match(first, /read-only.*requested scope.*file, line, evidence.*simulate reviewers/)
  }
  assert.match(skill('arena').split('## ')[0], /stop here before any fan-out/)
  for (const host of ['codex', 'claude', 'antigravity']) {
    const adapter = read(join(releaseRoot, 'docs/harness', host + '.md'))
    assert.match(adapter, /bug fix or feature.*failing test.*poteto-agent/)
    assert.match(adapter, /rerun[s]? the original/)
    assert.doesNotMatch(adapter, /pstack-(tdd|teach|unslop)/)
  }
})

test('Orca markers override native hosts and OMP and ZCode stay on the catalog outside Orca', t => {
  const { releaseRoot, run } = fixture(t, ['claude', 'antigravity', 'omp', 'zcode'])
  const adapter = join(releaseRoot, 'docs/harness/orca.md')
  for (const host of ['claude', 'antigravity', 'omp', 'zcode']) {
    const markers = [{ ORCA_AGENT_SESSION_ID: 's' }, { ORCA_STRUCTURED_SESSION: '1' }, { ORCA_TERMINAL_HANDLE: 't' }]
    if (['omp', 'zcode'].includes(host)) markers.push({})
    for (const env of markers) {
      const entry = json(run('check', [host, 'poteto-mode'], env))
      assert.equal(entry.mode, Object.keys(env).length ? 'orca' : 'catalog')
      assert.equal(entry.adapter, adapter)
      assert.match(run('models', ['route', host, 'inherit-parent'], env).stderr, /setup-pstack/)
    }
  }
})
