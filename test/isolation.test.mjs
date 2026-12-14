import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  cpSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { install, uninstall, status, summarize, autoUpdate, pstackHome, agentRoots } from '../skill-placement.mjs'

const tree = fileURLToPath(new URL('../tree', import.meta.url))
const read = (p) => readFileSync(p, 'utf8')
function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'pstack native '))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 4 }))
  for (const dir of [
    '.codex',
    '.claude',
    '.omp/agent',
    '.gemini/antigravity-cli',
    '.gemini/config',
    '.zcode',
    '.cursor/rules',
    '.grok',
    '.agents/skills',
  ])
    mkdirSync(join(home, dir), { recursive: true })
  writeFileSync(join(home, '.gemini/config/.migrated'), '')
  writeFileSync(join(home, '.cursor/rules/pstack-models.mdc'), 'official')
  return home
}

test('private plugin plus four native roots, no changes to Grok discovery directories', (t) => {
  const home = fixture(t)
  const roots = agentRoots(home)
  assert.equal(new Set(roots.map((x) => x.skills)).size, 5)
  assert.equal(
    install({ home, dryRun: true }).agents.every((x) => x.placed === 61),
    true,
  )
  assert.ok(!existsSync(pstackHome(home)))
  const r = install({ home })
  assert.match(summarize(r), /\/setup-pstack/)
  assert.match(summarize(status({ home })), /\/pstack-orca:setup-pstack/)
  assert.match(r.releaseRoot, /releases[\\/][a-f0-9]{64}$/)
  assert.ok(existsSync(join(r.releaseRoot, 'runtime/models.mjs')))
  assert.equal(JSON.parse(read(join(r.claudePlugin, '.claude-plugin/plugin.json'))).name, 'pstack-orca')
  for (const path of [
    '.codex',
    '.gemini/antigravity-cli',
    '.omp/agent',
    '.zcode',
    '.parkth1026-pstack-orca/claude-plugin',
  ]) {
    const file = join(home, path, 'skills/poteto-mode/SKILL.md')
    assert.ok(read(file).includes(r.releaseRoot.replaceAll('\\', '/')))
  }
  assert.deepEqual(readdirSync(join(home, '.claude')), ['settings.json'])
  const settings = JSON.parse(read(join(home, '.claude/settings.json')))
  assert.equal(settings.extraKnownMarketplaces['pstack-orca-private'].source.path, r.claudePlugin)
  assert.equal(settings.enabledPlugins['pstack-orca@pstack-orca-private'], true)
  assert.deepEqual(readdirSync(join(home, '.agents/skills')), [])
  assert.deepEqual(readdirSync(join(home, '.grok')), [])
  assert.equal(read(join(home, '.cursor/rules/pstack-models.mdc')), 'official')
  assert.ok(!read(join(home, '.omp/agent/agents/poteto-agent.md')).includes('autoloadSkills'))
  assert.ok(!read(join(home, '.codex/agents/poteto-agent.toml')).includes('~/.cursor/plugins/'))
  assert.equal(
    status({ home }).agents.every((x) => x.placed === 61),
    true,
  )
  uninstall({ home, only: ['claude'] })
  assert.ok(!existsSync(join(r.claudePlugin, '.claude-plugin/plugin.json')))
  assert.ok(existsSync(join(home, '.codex/skills/poteto-mode/SKILL.md')))
  install({ home, only: ['claude'] })
  assert.ok(existsSync(join(r.claudePlugin, '.claude-plugin/plugin.json')))
})

test('status distinguishes active bundle, native roles, and Orca routing in text and JSON', (t) => {
  const home = fixture(t)
  assert.match(summarize(status({ home })), /codex: not registered/)
  install({ home })
  const result = status({ home })
  assert.equal(result.bundle.pstackSkills, 60)
  assert.deepEqual(result.bundle.extraSkills, ['deslop'])
  assert.deepEqual(result.bundle.roles, ['comment-sicko', 'poteto-agent'])
  const text = summarize(result)
  assert.match(text, /60 pstack skills .*deslop.*2 role definitions/)
  for (const host of ['claude', 'codex', 'omp', 'zcode', 'antigravity']) {
    assert.match(text, new RegExp(host + ': 61/61 skills, 2/2 native roles'))
  }
  assert.match(text, /zcode: .*source only/)
  const cli = fileURLToPath(new URL('../scripts/place.mjs', import.meta.url))
  const response = spawnSync(process.execPath, [cli, 'status', '--home', home, '--agent', 'claude', '--json'], {
    encoding: 'utf8',
  })
  assert.equal(response.status, 0, response.stderr)
  const { agents } = JSON.parse(response.stdout)
  assert.equal(agents.length, 1)
  assert.deepEqual(agents[0].nativeRoles.valid, ['pstack-orca:comment-sicko', 'pstack-orca:poteto-agent'])
  assert.deepEqual(result.agents.find(x => x.agent === 'antigravity').nativeRoles.valid, ['comment-sicko', 'poteto-agent'])
})

test('doctor reports the same native role coverage as status, including damaged registrations', (t) => {
  const home = fixture(t)
  install({ home })
  rmSync(join(home, '.codex/agents/comment-sicko.toml'))
  const cli = fileURLToPath(new URL('../scripts/doctor.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [cli, '--home', home], { encoding: 'utf8' })
  assert.equal(result.status, 1)
  assert.match(result.stdout, /codex: .*1\/2 native roles/)
  assert.match(result.stdout, /comment-sicko.*missing/)
  assert.match(result.stdout, /claude: .*2\/2 native roles/)
  assert.match(result.stdout, /antigravity: .*2\/2 native roles/)
})

test('status never counts a foreign, edited, missing or linked role as installed', (t) => {
  const home = fixture(t)
  const dir = join(home, '.codex/agents')
  mkdirSync(dir)
  const foreign = join(dir, 'poteto-agent.toml')
  const managed = join(dir, 'comment-sicko.toml')
  writeFileSync(foreign, 'user-owned')
  install({ home, only: ['codex'] })
  const report = () => summarize(status({ home, only: ['codex'] }))
  assert.match(report(), /1\/2 native roles.*poteto-agent.*unmanaged/)
  writeFileSync(managed, 'edited')
  assert.match(report(), /0\/2 native roles.*comment-sicko.*modified/)
  rmSync(managed)
  assert.match(report(), /comment-sicko.*missing/)
  rmSync(foreign)
  rmSync(dir, { recursive: true })
  symlinkSync(join(home, '.cursor'), dir, 'junction')
  assert.match(report(), /0\/2 native roles.*unsafe/)
})

test('status checks skill content and Claude plugin manifest, not just markers', (t) => {
  const home = fixture(t)
  const { claudePlugin } = install({ home, only: ['codex', 'claude'] })
  rmSync(join(home, '.codex/skills/poteto-mode/SKILL.md'))
  writeFileSync(join(claudePlugin, '.claude-plugin/plugin.json'), '{}')
  const text = summarize(status({ home }))
  assert.match(text, /codex: 60\/61 skills.*poteto-mode/)
  assert.match(text, /claude: 0\/61 skills, 0\/2 native roles.*manifest/)
})

test('foreign legacy installations are a migration blocker, never overwritten or adopted', (t) => {
  const home = fixture(t)
  const dest = join(home, '.agents/skills/poteto-mode')
  mkdirSync(dest)
  writeFileSync(join(dest, 'SKILL.md'), 'old')
  writeFileSync(join(dest, '.pstack-orca.json'), '{}')
  assert.throws(() => install({ home }), /shared|legacy/i)
  assert.ok(!existsSync(pstackHome(home)))
  assert.equal(read(join(dest, 'SKILL.md')), 'old')
})

test('linked parent, linked policy subdirectory and unmanaged Claude plugin are not write targets', (t) => {
  const home = fixture(t)
  const shared = join(home, '.agents/skills')
  const root = join(home, '.codex/skills')
  symlinkSync(shared, root, 'junction')
  assert.throws(() => install({ home, only: ['codex'] }), /link|unsafe/i)
  assert.deepEqual(readdirSync(shared), [])
  rmSync(root)
  install({ home, only: ['codex'] })
  const dir = join(root, 'arena/agents')
  rmSync(dir, { recursive: true })
  symlinkSync(shared, dir, 'junction')
  assert.throws(() => install({ home, only: ['codex'] }), /link|unsafe/i)
  assert.throws(() => uninstall({ home }), /link|unsafe/i)
  assert.deepEqual(readdirSync(shared), [])
  rmSync(dir)
  const folder = join(pstackHome(home), 'claude-plugin')
  mkdirSync(folder)
  writeFileSync(join(folder, 'foreign'), 'keep')
  assert.throws(() => install({ home, only: ['claude'] }), /unmanaged|foreign/i)
  assert.equal(read(join(folder, 'foreign')), 'keep')
})

test('AGY keeps roles in config while CLI skills stay private, checks shadowing and uninstalls independently', (t) => {
  const home = fixture(t)
  const roles = join(home, '.gemini/config/agents')
  const cli = join(home, '.gemini/antigravity-cli')
  const cwd = join(home, 'work')
  mkdirSync(cwd)
  const options = { home, only: ['antigravity'] }
  assert.equal(install({ ...options, dryRun: true }).roles[0].dir, roles)
  assert.ok(!existsSync(roles))
  const result = install(options)
  const verify = (entry) => spawnSync(process.execPath, [join(result.releaseRoot, 'runtime/check.mjs'),
    'antigravity', entry], { cwd, encoding: 'utf8' })
  for (const name of ['poteto-agent', 'comment-sicko']) {
    const path = join(roles, name + '.md')
    assert.match(read(path), /mainAgent: true\nsubagent: true/)
    assert.match(read(path), /tools: \[read_file, run_command, manage_task, edit_file, write_file\]/)
    assert.ok(read(path).includes('antigravity role:' + name))
    const check = verify('role:' + name)
    assert.equal(check.status, 0, check.stderr)
    assert.equal(JSON.parse(check.stdout).path, path)
  }
  assert.equal(JSON.parse(verify('arena').stdout).path, join(cli, 'skills/arena/SKILL.md'))
  assert.ok(!existsSync(join(cli, 'agents')))
  assert.ok(!existsSync(join(home, '.gemini/config/skills')))
  assert.ok(!existsSync(join(home, '.agents/agents')))
  const shadow = join(cwd, '.agents/agents/poteto-agent')
  mkdirSync(shadow, { recursive: true })
  writeFileSync(join(shadow, 'agent.md'), 'foreign')
  assert.match(verify('role:poteto-agent').stderr, /ambiguous/i)
  assert.equal(verify('role:comment-sicko').status, 0)
  install({ home, only: ['codex'] })
  assert.equal(uninstall(options).roles[0].removed, 2)
  assert.deepEqual(readdirSync(roles), [])
  assert.ok(existsSync(join(home, '.codex/agents/poteto-agent.toml')))
  assert.match(verify('role:poteto-agent').stderr, /inactive/i)
})

test('AGY protects flat and nested user roles, edits and junction targets', (t) => {
  const home = fixture(t)
  const roles = join(home, '.gemini/config/agents')
  const one = join(roles, 'poteto-agent.md')
  const two = join(roles, 'comment-sicko')
  const options = { home, only: ['antigravity'] }
  symlinkSync(join(home, '.cursor'), roles, 'junction')
  assert.throws(() => install(options), /unsafe/i)
  assert.deepEqual(readdirSync(join(home, '.cursor')), ['rules'])
  rmSync(roles)
  mkdirSync(two, { recursive: true })
  writeFileSync(one, 'user')
  writeFileSync(join(two, 'agent.md'), 'user')
  assert.equal(install(options).roles[0].skipped.length, 2)
  assert.match(summarize(status(options)), /0\/2 native roles/)
  rmSync(one)
  assert.equal(install(options).roles[0].placed, 1)
  writeFileSync(one, 'edited')
  assert.match(summarize(status(options)), /poteto-agent .*modified/)
  assert.throws(() => uninstall(options), /modified/)
  assert.equal(read(join(two, 'agent.md')), 'user')
})

test('existing AGY migration junction may point only at the native config skills root', (t) => {
  const home = fixture(t)
  const dest = join(home, '.gemini/config/skills')
  mkdirSync(dest)
  const link = join(home, '.gemini/antigravity-cli/skills')
  symlinkSync(dest, link, 'junction')
  install({ home, only: ['antigravity'] })
  assert.ok(existsSync(join(dest, 'poteto-help/SKILL.md')))
  assert.match(summarize(status({ home })), /antigravity: .*2\/2 native roles/)
  uninstall({ home })
  assert.ok(existsSync(link))
  assert.deepEqual(readdirSync(dest), [])
})

test('edits block refresh and uninstall without changing other managed files, locks block races', (t) => {
  const home = fixture(t)
  const first = install({ home, only: ['codex'] })
  const role = join(home, '.codex/agents/poteto-agent.toml')
  const stub = join(home, '.codex/skills/arena/SKILL.md')
  const prev = read(stub)
  const lock = join(first.home, '.install.lock')
  writeFileSync(lock, 'busy')
  assert.throws(() => uninstall({ home }), /lock|EEXIST/i)
  rmSync(lock)
  writeFileSync(role, 'my edits')
  assert.throws(() => install({ home }), /modified|changed/i)
  assert.throws(() => uninstall({ home }), /modified|changed/i)
  assert.equal(read(role), 'my edits')
  assert.equal(read(stub), prev)
  assert.ok(!existsSync(join(home, '.zcode/skills')))
})

test('updates are content-addressed, keep prior releases and do not add new hosts', (t) => {
  const home = fixture(t)
  const original = install({ home, only: ['codex'] })
  const copy = join(home, 'new')
  cpSync(tree, copy, { recursive: true })
  const skill = 'skills/arena/SKILL.md'
  writeFileSync(join(copy, skill), read(join(copy, skill)) + '\nRevision\n')
  const updated = autoUpdate({ home, tree: copy })
  assert.notEqual(updated.releaseRoot, original.releaseRoot)
  assert.equal(read(join(original.releaseRoot, skill)), read(join(tree, skill)))
  assert.ok(read(join(updated.releaseRoot, skill)).endsWith('Revision\n'))
  assert.ok(!existsSync(join(home, '.zcode/skills')))
  assert.equal(autoUpdate({ home, tree: copy }), null)
  assert.equal(install({ home, only: ['codex'] }).releaseRoot, original.releaseRoot)
})

test('runtime refuses project shadowing, a modified entry, inactive host and changed release', (t) => {
  const home = fixture(t)
  const { releaseRoot } = install({ home, only: ['codex', 'omp'] })
  const cwd = join(home, 'repo', 'src')
  mkdirSync(cwd, { recursive: true })
  mkdirSync(join(home, 'repo/.git'))
  const verify = (name, host = 'codex') =>
    spawnSync(process.execPath, [join(releaseRoot, 'runtime/check.mjs'), host, name], { cwd, encoding: 'utf8' })
  const clean = verify('poteto-mode')
  assert.equal(clean.status, 0, clean.stderr)
  assert.equal(verify('role:poteto-agent').status, 0)
  assert.notEqual(verify('poteto-mode', 'grok').status, 0)
  assert.notEqual(verify('../arena').status, 0)
  const shadow = join(home, 'repo/.agents/skills/poteto-mode')
  mkdirSync(shadow, { recursive: true })
  writeFileSync(join(shadow, 'SKILL.md'), 'project')
  assert.match(verify('poteto-mode').stderr, /ambiguous/i)
  assert.equal(verify('setup-pstack').status, 0)
  uninstall({ home, only: ['omp'] })
  assert.match(verify('setup-pstack', 'omp').stderr, /inactive/i)
  writeFileSync(join(home, '.codex/skills/arena/SKILL.md'), 'edited')
  assert.match(verify('arena').stderr, /modified/i)
  writeFileSync(join(releaseRoot, 'agents/comment-sicko.md'), 'foreign')
  assert.match(verify('setup-pstack').stderr, /modified/i)
})
