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

test('five standard native roots, uniform unprefixed commands and untouched Claude settings.json', (t) => {
  const home = fixture(t)
  const roots = agentRoots(home)
  assert.equal(new Set(roots.map((x) => x.skills)).size, 5)
  assert.equal(
    install({ claudeProfile: 'global', home, dryRun: true }).agents.every((x) => x.placed === 61),
    true,
  )
  assert.ok(!existsSync(pstackHome(home)))
  const r = install({ claudeProfile: 'global', home })
  assert.match(summarize(r), /\/setup-pstack/)
  assert.doesNotMatch(summarize(status({ home })), /pstack-orca:/)
  assert.match(r.releaseRoot, /releases[\\/][a-f0-9]{64}$/)
  assert.ok(existsSync(join(r.releaseRoot, 'runtime/models.mjs')))
  assert.equal(existsSync(join(pstackHome(home), 'claude-plugin')), false)
  assert.equal(existsSync(join(home, '.claude/settings.json')), false)
  for (const path of [
    '.claude',
    '.codex',
    '.gemini/antigravity-cli',
    '.omp/agent',
    '.zcode',
  ]) {
    const file = join(home, path, 'skills/poteto-mode/SKILL.md')
    assert.ok(read(file).includes(r.releaseRoot.replaceAll('\\', '/')))
    assert.doesNotMatch(read(file), /pstack-orca:/)
  }
  assert.deepEqual(readdirSync(join(home, '.claude')).sort(), ['agents', 'skills'])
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
  assert.ok(!existsSync(join(home, '.claude/skills/poteto-mode/SKILL.md')))
  assert.ok(!existsSync(join(home, '.claude/agents/poteto-agent.md')))
  assert.ok(existsSync(join(home, '.codex/skills/poteto-mode/SKILL.md')))
  install({ claudeProfile: 'global', home, only: ['claude'] })
  assert.ok(existsSync(join(home, '.claude/skills/poteto-mode/SKILL.md')))
  assert.ok(existsSync(join(home, '.claude/agents/poteto-agent.md')))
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
  assert.match(text, /zcode: .*Orca host defaults only/)
  const cli = fileURLToPath(new URL('../scripts/place.mjs', import.meta.url))
  const response = spawnSync(process.execPath, [cli, 'status', '--home', home, '--agent', 'claude', '--json'], {
    encoding: 'utf8',
  })
  assert.equal(response.status, 0, response.stderr)
  const { agents } = JSON.parse(response.stdout)
  assert.equal(agents.length, 1)
  assert.deepEqual(agents[0].nativeRoles.valid, ['comment-sicko', 'poteto-agent'])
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

test('status checks skill content and role files, not just markers', (t) => {
  const home = fixture(t)
  install({ claudeProfile: 'global', home, only: ['codex', 'claude'] })
  rmSync(join(home, '.codex/skills/poteto-mode/SKILL.md'))
  writeFileSync(join(home, '.claude/agents/poteto-agent.md'), 'edited')
  const text = summarize(status({ home }))
  assert.match(text, /codex: 60\/61 skills.*poteto-mode/)
  assert.match(text, /claude: 61\/61 skills, 1\/2 native roles.*poteto-agent \(modified\)/)
})

test('user-owned entries in ~/.agents/skills or ~/.claude/skills are skipped consistently across install, status and runtime check', (t) => {
  const home = fixture(t)
  const shared = join(home, '.agents/skills/tdd')
  mkdirSync(shared, { recursive: true })
  writeFileSync(join(shared, 'SKILL.md'), 'old-shared')
  const claudeOwned = join(home, '.claude/skills/teach')
  mkdirSync(claudeOwned, { recursive: true })
  writeFileSync(join(claudeOwned, 'SKILL.md'), 'my-claude-teach')
  const result = install({ claudeProfile: 'global', home })
  assert.equal(read(join(shared, 'SKILL.md')), 'old-shared')
  assert.equal(read(join(claudeOwned, 'SKILL.md')), 'my-claude-teach')
  const claude = result.agents.find((a) => a.agent === 'claude')
  assert.equal(claude.placed, 60)
  assert.deepEqual(claude.skipped, ['teach'])
  const codex = result.agents.find((a) => a.agent === 'codex')
  assert.equal(codex.placed, 60)
  assert.deepEqual(codex.skipped, ['tdd'])
  assert.equal(existsSync(join(home, '.codex/skills/tdd')), false)
  const reportText = summarize(status({ home }))
  assert.match(reportText, /codex: 60\/61 skills.*tdd \(shadowed\)/)
  assert.match(reportText, /claude: 60\/61 skills.*teach \(unmanaged\)/)
  const check = (host, name) =>
    spawnSync(process.execPath, [join(result.releaseRoot, 'runtime/check.mjs'), host, name], { cwd: home, encoding: 'utf8' })
  assert.equal(check('codex', 'poteto-mode').status, 0)
  assert.notEqual(check('codex', 'tdd').status, 0)
  assert.equal(check('claude', 'tdd').status, 0)
})

test('a blocked global host does not block other hosts during an explicit bulk install', (t) => {
  const home = fixture(t)
  const claudeSkills = join(home, '.claude/skills')
  symlinkSync(join(home, '.agents/skills'), claudeSkills, 'junction')
  const synced = install({ home, claudeProfile: 'global' })
  assert.ok(synced)
  assert.equal(synced.agents.find((a) => a.agent === 'claude').status, 'blocked')
  assert.equal(synced.agents.find((a) => a.agent === 'codex').placed, 61)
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
  const claudeSkills = join(home, '.claude/skills')
  symlinkSync(shared, claudeSkills, 'junction')
  assert.throws(() => install({ claudeProfile: 'global', home, only: ['claude'] }), /link|unsafe/i)
  assert.deepEqual(readdirSync(shared), [])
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
  install({ claudeProfile: 'global', home, only: ['claude'] })
  const codexOnlyProjectSkill = join(home, 'repo/.codex/skills/teach')
  mkdirSync(codexOnlyProjectSkill, { recursive: true })
  writeFileSync(join(codexOnlyProjectSkill, 'SKILL.md'), 'codex-project-only')
  assert.match(verify('teach', 'codex').stderr, /ambiguous/i)
  assert.equal(verify('teach', 'claude').status, 0)
  assert.equal(verify('setup-pstack').status, 0)
  uninstall({ home, only: ['omp'] })
  assert.match(verify('setup-pstack', 'omp').stderr, /inactive/i)
  writeFileSync(join(home, '.codex/skills/arena/SKILL.md'), 'edited')
  assert.match(verify('arena').stderr, /modified/i)
  writeFileSync(join(releaseRoot, 'agents/comment-sicko.md'), 'foreign')
  assert.match(verify('setup-pstack').stderr, /modified/i)
})

test('OS mount link ancestor above home works end to end while links at or inside home are rejected', async (t) => {
  const { auditLegacy } = await import('../scripts/legacy-audit.mjs')
  const repoRoot = fileURLToPath(new URL('..', import.meta.url))
  const base = mkdtempSync(join(tmpdir(), 'pstack os mount '))
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 4 }))
  const realTmp = join(base, 'real-tmp')
  const aliasTmp = join(base, 'alias-tmp')
  mkdirSync(realTmp)
  symlinkSync(realTmp, aliasTmp, 'junction')

  const makeHome = (dir) => {
    for (const sub of ['.codex', '.claude', '.cursor/rules', '.agents/skills']) {
      mkdirSync(join(dir, sub), { recursive: true })
    }
    writeFileSync(join(dir, '.cursor/rules/pstack-models.mdc'), 'official')
    return dir
  }

  await t.test('legacy-audit accepts an OS-linked ancestor above home and CLI invocation via linked path', () => {
    const home = makeHome(join(aliasTmp, 'audit-home'))
    const report = auditLegacy({ home })
    assert.ok(!report.blockers.includes('incomplete-scan'), report.blockers.join(', '))
    assert.equal(report.models.official.kind, 'file')

    const aliasRepo = join(base, 'repo-alias')
    symlinkSync(repoRoot, aliasRepo, 'junction')
    const cliOut = spawnSync(process.execPath, [join(aliasRepo, 'scripts/legacy-audit.mjs'), '--home', home, '--json'], {
      encoding: 'utf8',
      windowsHide: true,
    })
    assert.equal(cliOut.status, 0, cliOut.stderr)
    const parsed = JSON.parse(cliOut.stdout)
    assert.ok(!parsed.blockers.includes('incomplete-scan'), parsed.blockers.join(', '))

    const realTarget = makeHome(join(realTmp, 'linked-audit-target'))
    const linkedHome = join(aliasTmp, 'linked-audit-home')
    symlinkSync(realTarget, linkedHome, 'junction')
    assert.ok(auditLegacy({ home: linkedHome }).blockers.includes('incomplete-scan'))
  })

  await t.test('models.mjs accepts an OS-linked ancestor above home while rejecting a linked home', () => {
    const realHome = makeHome(join(realTmp, 'models-home'))
    const installed = install({ claudeProfile: 'global', home: realHome, only: ['codex', 'claude'] })
    const aliasRelease = installed.releaseRoot.replace(realTmp, aliasTmp)
    const aliasModels = join(aliasRelease, 'runtime/models.mjs')
    const env = {
      ...process.env,
      TMPDIR: aliasTmp,
      TEMP: aliasTmp,
      TMP: aliasTmp,
      HOME: join(aliasTmp, 'models-home'),
      USERPROFILE: join(aliasTmp, 'models-home'),
    }
    const ok = spawnSync(process.execPath, [aliasModels, 'read'], { env, encoding: 'utf8', windowsHide: true })
    assert.equal(ok.status, 0, ok.stderr)
    assert.equal(JSON.parse(ok.stdout).sha256, 'missing')

    const linkedHome = join(aliasTmp, 'evil-models-home')
    symlinkSync(realHome, linkedHome, 'junction')
    const evilModels = installed.releaseRoot.replace(realHome, linkedHome)
    const bad = spawnSync(process.execPath, [join(evilModels, 'runtime/models.mjs'), 'read'], {
      env: { ...env, HOME: linkedHome, USERPROFILE: linkedHome },
      encoding: 'utf8',
      windowsHide: true,
    })
    assert.notEqual(bad.status, 0)
    assert.match(bad.stderr, /Unsafe (?:path|runtime path)/)
  })

  await t.test('portable entries keep their registered paths under a linked TMPDIR', () => {
    const home = makeHome(join(aliasTmp, 'portable-home'))
    const env = {
      ...process.env, TMPDIR: aliasTmp, TEMP: aliasTmp, TMP: aliasTmp, HOME: home, USERPROFILE: home,
      ORCA_STRUCTURED_SESSION: '1',
    }
    const run = (...args) => spawnSync(process.execPath, args, { env, cwd: home, encoding: 'utf8', windowsHide: true })
    const placed = run(join(repoRoot, 'scripts/place.mjs'), 'install', '--home', home,
      '--agent', 'copilot', '--agent', 'aider', '--json')
    assert.equal(placed.status, 0, placed.stderr || placed.stdout)
    const { releaseRoot, agents } = JSON.parse(placed.stdout)
    const models = join(releaseRoot, 'runtime/models.mjs')
    const check = join(releaseRoot, 'runtime/check.mjs')
    const result = run(models, 'read')
    assert.equal(result.status, 0, result.stderr)
    for (const { agent, gateway } of agents) {
      const verified = run(check, agent, 'poteto-mode')
      assert.equal(verified.status, 0, verified.stderr)
      const info = JSON.parse(verified.stdout)
      assert.equal(info.gateway, gateway)
      assert.equal(info.path, join(releaseRoot, 'skills/poteto-mode/SKILL.md'))
      assert.equal(info.adapter, join(releaseRoot, 'docs/harness/orca.md'))
    }
    const file = join(pstackHome(home), '.hosts.json')
    const registry = JSON.parse(read(file))
    registry.entries.copilot.root = join(home, '.other')
    writeFileSync(file, JSON.stringify(registry))
    assert.match(run(models, 'read').stderr, /Invalid registration/)
    assert.match(run(check, 'copilot', 'poteto-mode').stderr, /Invalid portable registration/)
  })

  await t.test('install, status, doctor, check.mjs, models.mjs and legacy-audit succeed under linked TMPDIR', () => {
    const home = makeHome(join(aliasTmp, 'user-home'))
    const workspace = join(home, 'workspace')
    mkdirSync(workspace, { recursive: true })
    const env = {
      ...process.env,
      TMPDIR: aliasTmp,
      TEMP: aliasTmp,
      TMP: aliasTmp,
      HOME: home,
      USERPROFILE: home,
      CODEX_HOME: join(home, '.codex'),
    }
    for (const key of Object.keys(env)) if (/^ORCA_/i.test(key)) delete env[key]

    const runNode = (args, cwd = home) =>
      spawnSync(process.execPath, args, { env, cwd, encoding: 'utf8', windowsHide: true })

    const installed = runNode([join(repoRoot, 'scripts/place.mjs'), 'install', '--home', home, '--json'])
    assert.equal(installed.status, 0, installed.stderr || installed.stdout)
    const installJson = JSON.parse(installed.stdout)
    const releaseRoot = installJson.releaseRoot
    env.CLAUDE_CONFIG_DIR = join(home, '.parkth1026-pstack-orca', 'claude-profile')

    const statusOut = runNode([join(repoRoot, 'scripts/place.mjs'), 'status', '--home', home, '--json'])
    assert.equal(statusOut.status, 0, statusOut.stderr || statusOut.stdout)
    const statusJson = JSON.parse(statusOut.stdout)
    assert.equal(statusJson.agents.find((a) => a.agent === 'codex').placed, 61)
    assert.equal(statusJson.agents.find((a) => a.agent === 'claude').placed, 61)

    const configDir = join(home, '.parkth1026-pstack-orca/config')
    mkdirSync(configDir, { recursive: true })
    writeFileSync(
      join(configDir, 'pstack-models.md'),
      [
        '# defaults: 3',
        '# budget: medium (high)',
        'feature, refactoring: inherit-parent',
        'bug-fix: inherit-parent',
        'perf-issue: inherit-parent',
        'hillclimb: inherit-parent',
        'judgment and prose: inherit-parent',
        'arena runners: codex, claude',
        'arena cross-judge pool: disabled',
        'swarm workers: inherit-parent',
        'interrogate reviewers: peer-1, peer-2',
        '',
      ].join('\n'),
    )

    const doctorOut = runNode([join(repoRoot, 'scripts/doctor.mjs'), '--home', home])
    assert.equal(doctorOut.status, 0, doctorOut.stderr || doctorOut.stdout)
    assert.match(doctorOut.stdout, /Models: valid private configuration\./)

    const modelsOut = runNode([join(releaseRoot, 'runtime/models.mjs'), 'read'])
    assert.equal(modelsOut.status, 0, modelsOut.stderr)
    assert.equal(JSON.parse(modelsOut.stdout).budget, 'medium')

    for (const host of ['codex', 'claude']) {
      for (const entry of ['poteto-mode', 'role:poteto-agent']) {
        for (const cwd of [home, workspace]) {
          const checkOut = runNode([join(releaseRoot, 'runtime/check.mjs'), host, entry], cwd)
          assert.equal(checkOut.status, 0, `${host} ${entry} (${cwd}): ${checkOut.stderr}`)
          assert.equal(JSON.parse(checkOut.stdout).adapter, join(releaseRoot, 'docs/harness', host + '.md'))
        }
      }
    }

    const auditOut = runNode([join(repoRoot, 'scripts/legacy-audit.mjs'), '--home', home, '--json'])
    assert.equal(auditOut.status, 0, auditOut.stderr)
    const auditJson = JSON.parse(auditOut.stdout)
    assert.ok(!auditJson.blockers.includes('incomplete-scan'), auditJson.blockers.join(', '))
    assert.deepEqual(auditJson.shared, [])
    assert.deepEqual(auditJson.roles, [])

    const realTarget = makeHome(join(realTmp, 'real-rejected-home'))
    const linkedHome = join(aliasTmp, 'linked-home')
    symlinkSync(realTarget, linkedHome, 'junction')
    const rejectedHome = runNode([join(repoRoot, 'scripts/place.mjs'), 'install', '--home', linkedHome, '--json'])
    assert.notEqual(rejectedHome.status, 0)
    assert.match(rejectedHome.stdout + rejectedHome.stderr, /Unsafe directory or link/)

    const innerHome = makeHome(join(aliasTmp, 'inner-link-home'))
    rmSync(join(innerHome, '.claude'), { recursive: true, force: true })
    symlinkSync(join(innerHome, '.agents'), join(innerHome, '.claude'), 'junction')
    const rejectedClaude = runNode([
      join(repoRoot, 'scripts/place.mjs'),
      'install',
      '--home',
      innerHome,
      '--agent',
      'claude',
      '--json',
    ])
    assert.notEqual(rejectedClaude.status, 0)
    assert.match(rejectedClaude.stdout + rejectedClaude.stderr, /Unsafe directory or link/)

    symlinkSync(join(innerHome, '.agents/skills'), join(innerHome, '.codex/skills'), 'junction')
    const rejectedCodex = runNode([
      join(repoRoot, 'scripts/place.mjs'),
      'install',
      '--home',
      innerHome,
      '--agent',
      'codex',
      '--json',
    ])
    assert.notEqual(rejectedCodex.status, 0)
    assert.match(rejectedCodex.stdout + rejectedCodex.stderr, /Unsafe directory or link/)
  })
})
