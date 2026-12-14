import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { install, pstackHome, status, summarize, uninstall } from '../skill-placement.mjs'

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'codex solo '))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 4 }))
  const env = { ...process.env, USERPROFILE: home, HOME: home, CODEX_HOME: join(home, '.codex') }
  for (const key of Object.keys(env)) if (/^ORCA_/i.test(key)) delete env[key]
  env.ORCA_CLI_COMMAND = join(home, 'absent-orca')
  const run = (file, args, extra = {}) => spawnSync(process.execPath, [file, ...args], {
    cwd: home, env: { ...env, ...extra }, encoding: 'utf8', windowsHide: true,
  })
  const options = { home, only: ['codex'] }
  const start = () => {
    mkdirSync(env.CODEX_HOME)
    return install(options)
  }
  return { home, run, options, start }
}

function json(result) {
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

test('fresh Codex installs, selects a local route and uninstalls without an Orca catalog or settings', t => {
  const { home, run, options, start } = fixture(t)
  const installed = start()
  const { releaseRoot } = installed
  const model = join(releaseRoot, 'runtime/models.mjs')
  const check = join(releaseRoot, 'runtime/check.mjs')
  const settings = join(pstackHome(home), 'config/pstack-models.md')
  assert.match(summarize(installed), /\$poteto-mode/)
  const cli = fileURLToPath(new URL('../scripts/place.mjs', import.meta.url))
  const summary = run(cli, ['status', '--agent', 'codex'])
  assert.equal(summary.status, 0, summary.stderr)
  assert.match(summary.stdout, /61\/61 skills, 2\/2 native roles, standalone Codex/)
  assert.doesNotMatch(summary.stdout, /setup-pstack|worker eligible/)
  for (const entry of ['poteto-mode', 'poteto-help', 'setup-pstack', 'role:poteto-agent', 'role:comment-sicko']) {
    const result = json(run(check, ['codex', entry]))
    assert.equal(result.mode, 'codex-native')
    assert.equal(result.adapter, join(releaseRoot, 'docs/harness/codex.md'))
    assert.match(readFileSync(result.adapter, 'utf8'), /spawn_agent/)
  }
  const { state, ...policy } = json(run(model, ['setup', 'codex']))
  assert.equal(state, 'native')
  assert.equal(policy.policy, 'inherit-parent')
  assert.equal(policy.model, null)
  assert.equal(policy.effort, null)
  const local = ['route', 'codex', 'inherit-parent']
  assert.deepEqual(json(run(model, local)), policy)
  for (const args of [['setup', 'codex', 'medium'], ['route', 'codex', 'claude'], ['route', 'codex', 'codex', 'other']])
    assert.match(run(model, args).stderr, /Standalone Codex/)
  assert.equal(existsSync(settings), false)
  assert.match(run(model, ['setup', 'claude']).stderr, /unavailable/i)
  writeFileSync(settings, 'invalid old Orca settings')
  assert.deepEqual(json(run(model, local)), policy)
  assert.equal(readFileSync(settings, 'utf8'), 'invalid old Orca settings')
  assert.match(run(model, ['read']).stderr, /invalid/i)
  uninstall(options)
  assert.match(run(model, local).stderr, /inactive/)
  assert.notEqual(run(check, ['codex', 'poteto-mode']).status, 0)
})

test('Orca sessions keep catalog gates even when Orca is unavailable', t => {
  const { start, run } = fixture(t)
  const { releaseRoot } = start()
  const check = join(releaseRoot, 'runtime/check.mjs')
  const model = join(releaseRoot, 'runtime/models.mjs')
  for (const env of [{ ORCA_AGENT_SESSION_ID: 'session' }, { ORCA_STRUCTURED_SESSION: 'true' }, { ORCA_TERMINAL_HANDLE: 'terminal' }]) {
    const result = json(run(check, ['codex', 'poteto-mode'], env))
    assert.equal(result.mode, 'orca')
    assert.equal(result.adapter, join(releaseRoot, 'docs/harness/orca.md'))
    assert.match(run(model, ['route', 'codex', 'inherit-parent'], env).stderr, /setup-pstack/)
    assert.match(run(model, ['setup', 'codex'], env).stderr, /ENOENT/)
  }
})

test('standalone guidance applies to setup, help, playbook, workers and both registered roles', t => {
  const { start, home } = fixture(t)
  const { releaseRoot } = start()
  const bundled = path => readFileSync(join(releaseRoot, path), 'utf8')
  assert.match(bundled('skills/setup-pstack/SKILL.md'), /codex-native[\s\S]*Stop here[\s\S]*Check or preview/)
  assert.match(bundled('skills/poteto-help/SKILL.md'), /\$poteto-mode.*No setup is required/)
  assert.match(bundled('skills/poteto-mode/SKILL.md'), /fork_turns="none"/)
  assert.match(bundled('skills/poteto-mode/worker.md'), /codex-native/)
  for (const role of ['poteto-agent', 'comment-sicko']) {
    const body = readFileSync(join(home, '.codex/agents', role + '.toml'), 'utf8')
    assert.match(body, /docs\/harness\/codex.md/)
    assert.doesNotMatch(body, /^model\s*=/m)
  }
})

test('explicit Codex install reports an uninitialized profile and hides the quick start for damaged entries', t => {
  const { run, start, options, home } = fixture(t)
  const result = run(fileURLToPath(new URL('../scripts/place.mjs', import.meta.url)), ['install', '--agent', 'codex', '--home', home])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Codex profile missing/)
  start()
  writeFileSync(join(home, '.codex/skills/poteto-mode/SKILL.md'), 'changed')
  assert.doesNotMatch(summarize(status(options)), /\$poteto-mode/)
})
