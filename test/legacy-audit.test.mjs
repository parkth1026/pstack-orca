import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { auditLegacy } from '../scripts/legacy-audit.mjs'

const cli = fileURLToPath(new URL('../scripts/legacy-audit.mjs', import.meta.url))

function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'audit-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const home = join(base, 'home')
  mkdirSync(home)
  function put(path, value) {
    const dest = join(home, path)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, typeof value === 'string' ? value : JSON.stringify(value))
    return dest
  }
  const root = home.replaceAll('\\', '/') + '/.pstack-orca'
  return { home, put, root, scan: () => auditLegacy({ home }) }
}

test('matches marker, target and version without claiming the installation or unrelated names', t => {
  const { put, root, scan } = fixture(t)
  put('.pstack-orca/VERSION', 'v1\n')
  put('.pstack-orca/docs/harness/orca.md', 'adapter')
  put('.pstack-orca/skills/tdd/SKILL.md', 'body')
  const path = '.agents/skills/pstack-tdd'
  put(path + '/.pstack-orca.json', { version: 'v1', skill: 'pstack-tdd', sourceSkill: 'tdd' })
  put(path + '/SKILL.md', 'name: pstack-tdd\nRead `' + root + '/docs/harness/orca.md` and `' + root + '/skills/tdd/SKILL.md`')
  put('.claude/skills/arena/.pstack-orca.json', { version: 'v1', skill: 'arena' })
  put('.claude/skills/arena/SKILL.md', 'unrelated')
  put('.agents/skills/arena/SKILL.md', 'mine')
  put('.agents/skills/private-secret/SKILL.md', 'mine')
  const report = scan()
  assert.deepEqual(report.shared.map(s => s.status).sort(), ['suspected-legacy', 'unattributed', 'user-same-name'])
  assert.doesNotMatch(JSON.stringify(report), /private-secret/)
  put('.pstack-orca/VERSION', 'v2')
  assert.ok(!scan().shared.some(s => s.status === 'suspected-legacy'))
})

test('independent skills matching official names require review before migration', t => {
  const { put, scan } = fixture(t)
  for (const name of ['tdd', 'teach', 'unslop']) put('.agents/skills/' + name + '/SKILL.md', 'mine')
  const report = scan()
  assert.equal(report.shared.length, 3)
  assert.ok(report.shared.every(item => item.status === 'user-same-name'))
  assert.ok(report.blockers.includes('shared-entry-review'))
})

test('checks exact prefixed role files independently of manifest claims', t => {
  const { put, root, scan } = fixture(t)
  put('.pstack-orca/VERSION', 'v1')
  put('.pstack-orca/docs/harness/orca.md', 'adapter')
  const dir = '.codex/agents/'
  const path = dir + '.pstack-orca-agents.json'
  put(path, { version: 'v1', files: ['pstack-poteto-agent.toml', 'pstack-comment-sicko.toml'] })
  put(dir + 'pstack-poteto-agent.toml', 'name = "pstack-poteto-agent"\nRead `' + root + '/docs/harness/orca.md`')
  put(dir + 'poteto-agent.toml', 'user')
  assert.deepEqual(scan().roles.map(r => r.status).sort(), ['missing', 'suspected-legacy', 'user-same-name'])
  put(path, { version: 'v1', files: ['pstack-poteto-agent.toml', '../../secret'] })
  const result = scan()
  assert.ok(result.roles.some(r => r.status === 'unattributed'))
  assert.doesNotMatch(JSON.stringify(result), /secret/)
})

test('does not follow junctions or read linked files', t => {
  const { put, home, scan } = fixture(t)
  const external = put('../private-secret/parking-agents-manual/tdd/SKILL.md', 'private-secret')
  mkdirSync(join(home, '.agents/skills'), { recursive: true })
  symlinkSync(dirname(external), join(home, '.agents/skills/tdd'), 'junction')
  symlinkSync(dirname(external), join(home, '.claude'), 'junction')
  mkdirSync(join(home, '.pstack-orca'))
  linkSync(external, join(home, '.pstack-orca/pstack-models.md'))
  const result = scan()
  assert.equal(result.shared.length, 1)
  assert.equal(result.shared[0].status, 'external-link')
  assert.equal(result.parkingAgents.linkHints, 1)
  assert.equal(result.models.legacy.kind, 'hardlink')
  assert.ok(result.blockers.includes('incomplete-scan'))
  assert.doesNotMatch(JSON.stringify(result), new RegExp('private-secret|' + createHash('sha256').update('private-secret').digest('hex')))
})

test('reports Grok origin and disk inventory separately from Claude registrations', t => {
  const { home, put, scan } = fixture(t)
  const key = 'plugins-pstack-abcd'
  const dir = '.grok/installed-plugins/' + key
  const item = { kind: { type: 'Git', url: 'https://github.com/cursor/plugins', commit: 'a'.repeat(40) },
    path: join(home, dir), plugins: { pstack: { subdir: 'pstack', version: '0.15.51' } } }
  put('.grok/installed-plugins/registry.json', { repos: { [key]: item } })
  put(dir + '/pstack/skills/arena/SKILL.md', 'body')
  put(dir + '/pstack/agents/poteto-agent.md', 'role')
  put('.claude/plugins/installed_plugins.json', { plugins: { 'pstack-orca@private-secret': [{}], 'private-secret': [{}] } })
  const result = scan()
  assert.equal(result.grok.official[0].skills.length, 1)
  assert.equal(result.grok.official[0].roles.length, 1)
  assert.equal(result.claudeRegistrations, 1)
  assert.doesNotMatch(JSON.stringify(result), /private-secret/)
  item.path = dirname(home)
  put('.grok/installed-plugins/registry.json', { repos: { [key]: item } })
  assert.equal(scan().grok.official.length, 0)
})

test('CLI is read-only, hides model contents and rejects mutation flags', t => {
  const { home, put } = fixture(t)
  const file = put('.pstack-orca/pstack-models.md', 'private-secret')
  put('.cursor/rules/pstack-models.mdc', 'official-secret')
  const snapshot = () => readdirSync(home, { recursive: true }).sort()
  const before = snapshot()
  const out = execFileSync(process.execPath, [cli, '--home', home, '--json'], { encoding: 'utf8' })
  assert.doesNotMatch(out, /secret|audit-/)
  const { models } = JSON.parse(out)
  assert.notEqual(models.legacy.sha256, models.official.sha256)
  assert.equal(spawnSync(process.execPath, [cli, '--home', home, '--apply']).status, 2)
  assert.deepEqual(snapshot(), before)
  assert.equal(readFileSync(file, 'utf8'), 'private-secret')
})

test('flags Orca publisher registrations even without a plugin folder and excludes other sources', t => {
  const { put, scan } = fixture(t)
  put('AppData/Roaming/orca/plugins/plugins.lock.json', { plugins: {
    'publisher.pstack-orca': { source: 'private-secret' },
    unrelated: { source: 'private-secret' }
  } })
  put('AppData/Roaming/orca/plugins/other.pstack-orca/orca-plugin.json', { id: 'pstack-orca' })
  const result = scan()
  assert.equal(result.orca.registrations, 1)
  assert.equal(result.orca.manifests.length, 1)
  assert.ok(result.blockers.includes('orca-plugin-review'))
  assert.doesNotMatch(JSON.stringify(result), /private-secret/)
})

test('does not misclassify current 0.4.0 managed Claude skills or five-host native roles as legacy or unattributed', async t => {
  const { install } = await import('../skill-placement.mjs')
  const { home, put, scan } = fixture(t)
  for (const dir of ['.claude', '.codex', '.omp/agent', '.zcode']) mkdirSync(join(home, dir), { recursive: true })
  put('.cursor/rules/pstack-models.mdc', 'official')
  install({ home })
  const report = scan()
  assert.deepEqual(report.shared, [])
  assert.deepEqual(report.roles, [])
  assert.ok(!report.blockers.includes('shared-entry-review'))
  assert.ok(!report.blockers.includes('role-review'))
})
