import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { agentRoots, autoUpdate, install, pstackHome, status, stubFiles, uninstall } from '../skill-placement.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TREE = join(ROOT, 'tree')
const DOCTOR = join(ROOT, 'scripts', 'doctor.mjs')
const PLACE = join(ROOT, 'scripts', 'place.mjs')

function makeScratchHome(agents = ['claude', 'codex', 'antigravity', 'omp', 'zcode']) {
  const home = mkdtempSync(join(tmpdir(), 'pstack-orca-test-'))
  for (const entry of agentRoots(home)) {
    if (agents.includes(entry.agent)) mkdirSync(entry.agentHome, { recursive: true })
  }
  if (agents.includes('antigravity')) {
    mkdirSync(join(home, '.gemini/config'), { recursive: true })
    writeFileSync(join(home, '.gemini/config/.migrated'), '')
  }
  return home
}

function runDoctor(home) {
  try {
    const stdout = execFileSync(process.execPath, [DOCTOR, '--home', home], { encoding: 'utf8' })
    return { code: 0, stdout }
  } catch (error) {
    return { code: error.status ?? 1, stdout: error.stdout ?? '', stderr: error.stderr ?? '' }
  }
}

function extractFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  assert.ok(match, 'expected YAML frontmatter')
  return match[1]
}

function classifyTreeSkills(tree = TREE) {
  const listed = new Set(['poteto-mode', 'interrogate', 'poteto-help'])
  const all = readdirSync(join(tree, 'skills')).sort()
  const manual = []
  const alwaysListed = []
  for (const name of all) {
    const fm = extractFrontmatter(readFileSync(join(tree, 'skills', name, 'SKILL.md'), 'utf8'))
    if (/^disable-model-invocation:\s*true\s*$/m.test(fm)) {
      if (!listed.has(name)) manual.push(name)
    } else {
      alwaysListed.push(name)
    }
  }
  return { all, listed: [...listed], manual, alwaysListed }
}

test('exactly the three listed entrypoints are visible across all five agents and all remaining manual skills stay manual', () => {
  const home = makeScratchHome()
  try {
    const { all, listed, manual, alwaysListed } = classifyTreeSkills()
    assert.ok(manual.length >= 50, `expected >= 50 remaining manual skills, got ${manual.length}`)
    assert.ok(manual.includes('arena') && manual.includes('swarm') && manual.includes('why'))

    const res = install({ claudeProfile: 'global', home })
    assert.equal(res.agents.length, 5)
    assert.equal(res.agents.find((a) => a.agent === 'claude').status, 'ok')
    assert.equal(res.agents.find((a) => a.agent === 'codex').status, 'ok')
    for (const host of ['antigravity', 'omp', 'zcode']) {
      assert.equal(res.agents.find((a) => a.agent === host).status, 'ok')
    }
    assert.equal(existsSync(join(home, '.gemini', 'config', 'skills')), false, 'must not shadow ~/.agents/skills')

    assert.ok(existsSync(join(home, '.gemini/config/agents/poteto-agent.md')))
    assert.equal(existsSync(join(home, '.claude', 'agents', 'poteto-agent.md')), true)
    assert.equal(existsSync(join(home, '.codex', 'agents', 'poteto-agent.toml')), true)
    assert.equal(existsSync(join(home, '.omp', 'agent', 'agents', 'poteto-agent.md')), true)
    assert.doesNotMatch(
      readFileSync(join(home, '.omp', 'agent', 'agents', 'poteto-agent.md'), 'utf8'),
      /autoloadSkills/,
    )
    assert.equal(existsSync(join(home, '.zcode', 'agents', 'poteto-agent.md')), true)
    assert.equal(existsSync(join(home, '.gemini', 'agents')), false)

    for (const { agent, skills: root, codexPolicy } of agentRoots(home)) {
      for (const name of listed) {
        const placed = name
        const stubMd = readFileSync(join(root, placed, 'SKILL.md'), 'utf8')
        const fm = extractFrontmatter(stubMd)
        assert.doesNotMatch(
          fm,
          /^disable-model-invocation:/m,
          `${agent}/${placed} should not disable model invocation`,
        )
        assert.equal(
          existsSync(join(root, placed, 'agents', 'openai.yaml')),
          false,
          `${agent}/${placed} should not write Codex implicit-invocation block`,
        )
      }

      for (const name of manual) {
        const placed = name
        const stubMd = readFileSync(join(root, placed, 'SKILL.md'), 'utf8')
        const fm = extractFrontmatter(stubMd)
        assert.match(fm, /^disable-model-invocation:\s*true\s*$/m, `${agent}/${placed} must remain manual`)
        const hasPolicy = existsSync(join(root, placed, 'agents', 'openai.yaml'))
        assert.equal(hasPolicy, Boolean(codexPolicy), `${agent}/${placed} Codex policy presence`)
      }

      for (const name of alwaysListed) {
        const placed = name
        const stubMd = readFileSync(join(root, placed, 'SKILL.md'), 'utf8')
        const fm = extractFrontmatter(stubMd)
        assert.doesNotMatch(fm, /^disable-model-invocation:/m, `${agent}/${placed} stays auto-listed`)
        assert.equal(existsSync(join(root, placed, 'agents', 'openai.yaml')), false)
      }
    }

    // tree/ keeps upstream frontmatter untouched
    for (const name of listed) {
      const upstream = readFileSync(join(TREE, 'skills', name, 'SKILL.md'), 'utf8')
      assert.match(extractFrontmatter(upstream), /^disable-model-invocation:\s*true\s*$/m)
    }

    const doc = runDoctor(home)
    assert.equal(doc.code, 0, doc.stdout + (doc.stderr ?? ''))
    assert.match(doc.stdout, /antigravity: \d+ stubs, 0 broken, 0 stale, 0 outdated/)
    assert.match(doc.stdout, /codex: \d+ stubs, 0 broken, 0 stale, 0 outdated/)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('poteto-help stub acts as compact routing catalog for remaining manual skills alone under 1024 chars', () => {
  const home = makeScratchHome(['claude', 'codex'])
  try {
    const { listed, manual, alwaysListed } = classifyTreeSkills()
    const placement = install({ claudeProfile: 'global', home })
    const target = placement.releaseRoot.split('\\').join('/')
    for (const root of [join(home, '.claude', 'skills'), join(home, '.codex', 'skills')]) {
      const md = readFileSync(join(root, 'poteto-help', 'SKILL.md'), 'utf8')
      const fm = extractFrontmatter(md)
      const descMatch = fm.match(/^description:\s*(".*")$/m)
      assert.ok(descMatch, 'poteto-help stub description must be valid double-quoted YAML')
      const desc = JSON.parse(descMatch[1])
      assert.ok(desc.length <= 1024, `description length ${desc.length} exceeds 1024-char Agent Skills limit`)

      const tail = desc.split('Also locates manual pstack skills when the user names one: ')[1] ?? ''
      assert.ok(tail.length > 0, 'expected manual skill catalog suffix')
      const tailItems = new Set(tail.replace(/\.$/, '').split(', '))

      for (const name of manual.filter((n) => !n.startsWith('principle-'))) {
        assert.ok(tailItems.has(`/${name}`), `poteto-help catalog should list /${name}`)
      }
      assert.ok(tailItems.has('/principle-*'), 'poteto-help catalog should include /principle-*')

      for (const name of [...listed, ...alwaysListed]) {
        assert.ok(
          !tailItems.has(`/${name}`),
          `poteto-help catalog must not list non-manual or already-listed /${name}`,
        )
      }

      assert.ok(md.includes(`This is a stub. pstack is installed at \`${target}\`.`))
      assert.ok(md.includes(`\`${target}/skills/<name>/SKILL.md\``))
    }
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('poteto-help description preserves $-patterns and emits valid YAML for block scalars with blank lines and multiline plain scalars', () => {
  const cases = [
    {
      name: 'dollar-patterns',
      frontmatter: 'name: poteto-help\ndescription: Save $$ and $& on $1 tokens.\ndisable-model-invocation: true',
      expectedBase: 'Save $$ and $& on $1 tokens.',
    },
    {
      name: 'block-scalar-with-blank-line',
      frontmatter:
        'name: poteto-help\ndescription: >\n  Helps pick a pstack skill.\n\n  Type /poteto-help with a question.\ndisable-model-invocation: true',
      expectedBase: 'Helps pick a pstack skill. Type /poteto-help with a question.',
    },
    {
      name: 'multiline-plain-scalar',
      frontmatter:
        'name: poteto-help\ndescription: Helps pick a pstack skill\n  and playbook.\ndisable-model-invocation: true',
      expectedBase: 'Helps pick a pstack skill and playbook.',
    },
  ]

  for (const { name, frontmatter, expectedBase } of cases) {
    const fakeTree = mkdtempSync(join(tmpdir(), `pstack-orca-yaml-${name}-`))
    try {
      mkdirSync(join(fakeTree, 'skills', 'poteto-help'), { recursive: true })
      mkdirSync(join(fakeTree, 'skills', 'tdd'), { recursive: true })
      writeFileSync(
        join(fakeTree, 'skills', 'poteto-help', 'SKILL.md'),
        `---\n${frontmatter}\n---\n\n# Poteto help\n`,
      )
      writeFileSync(
        join(fakeTree, 'skills', 'tdd', 'SKILL.md'),
        '---\nname: tdd\ndescription: TDD\ndisable-model-invocation: true\n---\n\n# tdd\n',
      )

      const files = stubFiles('poteto-help', '/tmp/fake-pstack', { listed: ['poteto-help'] }, fakeTree)
      const fm = extractFrontmatter(files['SKILL.md'])
      const fmLines = fm.split('\n')
      assert.deepEqual(
        fmLines.map((line) => line.split(':')[0]),
        ['name', 'description'],
        `${name}: frontmatter must have no orphaned indented lines`,
      )
      const desc = JSON.parse(fmLines[1].slice('description: '.length))
      assert.equal(desc, `${expectedBase} Also locates manual pstack skills when the user names one: /tdd.`)
    } finally {
      rmSync(fakeTree, { recursive: true, force: true })
    }
  }
})

test('poteto-help description truncates cleanly at <= 1024 chars when a tree has many manual skills', () => {
  const fakeTree = mkdtempSync(join(tmpdir(), 'pstack-orca-many-'))
  try {
    mkdirSync(join(fakeTree, 'skills', 'poteto-help'), { recursive: true })
    writeFileSync(
      join(fakeTree, 'skills', 'poteto-help', 'SKILL.md'),
      '---\nname: poteto-help\ndescription: Helps pick a pstack skill.\ndisable-model-invocation: true\n---\n\n# Poteto help\n',
    )
    for (let i = 0; i < 120; i += 1) {
      const name = `very-long-manual-skill-name-${String(i).padStart(3, '0')}`
      mkdirSync(join(fakeTree, 'skills', name), { recursive: true })
      writeFileSync(
        join(fakeTree, 'skills', name, 'SKILL.md'),
        `---\nname: ${name}\ndescription: Manual skill ${i}.\ndisable-model-invocation: true\n---\n\n# ${name}\n`,
      )
    }
    const files = stubFiles('poteto-help', '/tmp/fake-pstack', { listed: ['poteto-help'] }, fakeTree)
    const fm = extractFrontmatter(files['SKILL.md'])
    const descMatch = fm.match(/^description:\s*(".*")$/m)
    assert.ok(descMatch)
    const desc = JSON.parse(descMatch[1])
    assert.ok(desc.length <= 1024, `expected <= 1024, got ${desc.length}`)
    assert.match(desc, /, and \d+ more\.$/)
  } finally {
    rmSync(fakeTree, { recursive: true, force: true })
  }
})

test('doctor detects edited stubs and foreign policy, install leaves both alone', () => {
  const home = makeScratchHome(['claude', 'codex'])
  try {
    install({ claudeProfile: 'global', home })
    const claudeStub = join(home, '.claude', 'skills', 'poteto-mode', 'SKILL.md')
    const original = readFileSync(claudeStub, 'utf8')
    writeFileSync(claudeStub, original.replace('icon: crown', 'disable-model-invocation: true\nicon: crown'))
    const codexPolicyDir = join(home, '.codex', 'skills', 'poteto-mode', 'agents')
    mkdirSync(codexPolicyDir, { recursive: true })
    writeFileSync(join(codexPolicyDir, 'openai.yaml'), 'policy:\n  allow_implicit_invocation: false\n')

    const before = runDoctor(home)
    assert.equal(before.code, 1)
    assert.match(before.stdout, /claude: \d+ stubs, 0 broken, 0 stale, 1 outdated/)
    assert.match(before.stdout, /codex: \d+ stubs, 0 broken, 0 stale, 1 outdated/)
    assert.match(before.stdout, /agents\/openai\.yaml should not be there: poteto-mode/)

    assert.throws(() => install({ home }), /modified/)
    assert.equal(existsSync(join(codexPolicyDir, 'openai.yaml')), true)
    writeFileSync(claudeStub, original)
    assert.throws(() => install({ home }), /Unmanaged policy/)
    rmSync(codexPolicyDir, { recursive: true })
    install({ home })
    assert.doesNotMatch(readFileSync(claudeStub, 'utf8'), /^disable-model-invocation:/m)

    const after = runDoctor(home)
    assert.equal(after.code, 0, after.stdout)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('doctor flags missing or outdated installed docs/harness/orca.md even when stubs match', () => {
  const home = makeScratchHome(['antigravity'])
  try {
    const { releaseRoot } = install({ home })
    const installedAdapter = join(releaseRoot, 'docs', 'harness', 'orca.md')

    writeFileSync(installedAdapter, 'stale adapter content\n')
    const drifted = runDoctor(home)
    assert.equal(drifted.code, 1)
    assert.match(drifted.stdout, /adapter: docs\/harness\/orca\.md differs from what this checkout ships/)
    assert.match(drifted.stdout, /Release missing or modified/)

    rmSync(installedAdapter)
    const missing = runDoctor(home)
    assert.equal(missing.code, 1)
    assert.match(missing.stdout, /adapter: docs\/harness\/orca\.md is missing/)

    assert.throws(() => install({ home }), /Release missing or modified/)
    cpSync(join(TREE, 'docs/harness/orca.md'), installedAdapter)
    install({ home })
    const fixed = runDoctor(home)
    assert.equal(fixed.code, 0, fixed.stdout)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('autoUpdate upgrades a previous release and never repairs user edits silently', (t) => {
  const home = makeScratchHome(['claude', 'codex', 'antigravity'])
  t.after(() => rmSync(home, { recursive: true, force: true }))
  assert.equal(autoUpdate({ home }), null)
  assert.ok(!existsSync(pstackHome(home)))
  const tree = join(home, 'previous')
  cpSync(TREE, tree, { recursive: true })
  const adapter = join(tree, 'docs/harness/orca.md')
  writeFileSync(adapter, 'previous adapter')
  const previous = install({ claudeProfile: 'global', home, tree, only: ['claude'] })
  assert.equal(autoUpdate({ home, tree }), null)
  const upgraded = autoUpdate({ home })
  assert.deepEqual(
    upgraded.agents.map((a) => a.agent),
    ['claude'],
  )
  assert.ok(!existsSync(join(home, '.codex/skills')))
  assert.equal(readFileSync(join(previous.releaseRoot, 'docs/harness/orca.md'), 'utf8'), 'previous adapter')
  assert.equal(runDoctor(home).code, 0)
  writeFileSync(join(upgraded.releaseRoot, 'VERSION'), 'local edits')
  assert.throws(() => autoUpdate({ home }), /modified/)
  assert.equal(readFileSync(join(upgraded.releaseRoot, 'VERSION'), 'utf8'), 'local edits')
})

test('dropping a manual skill updates poteto-help catalog and passes doctor', () => {
  const home = makeScratchHome(['antigravity'])
  const treeCopy = mkdtempSync(join(tmpdir(), 'pstack-orca-tree-'))
  try {
    cpSync(TREE, treeCopy, { recursive: true })
    install({ home })
    const helpPath = join(home, '.gemini/antigravity-cli/skills/poteto-help/SKILL.md')
    assert.ok(readFileSync(helpPath, 'utf8').includes('/tdd'))

    rmSync(join(treeCopy, 'skills', 'tdd'), { recursive: true, force: true })
    const updated = install({ home, tree: treeCopy })
    const ag = updated.agents.find((a) => a.agent === 'antigravity')
    assert.equal(ag.orphans.length, 1)
    assert.equal(ag.orphans[0].skill, 'tdd')
    assert.equal(ag.orphans[0].outcome, 'removed')
    assert.ok(!readFileSync(helpPath, 'utf8').includes('/tdd'))

    const doc = runDoctor(home)
    assert.equal(doc.code, 0, doc.stdout)
  } finally {
    rmSync(home, { recursive: true, force: true })
    rmSync(treeCopy, { recursive: true, force: true })
  }
})

test('CLI place.mjs round-trip preserves pstack-models.md and user-owned skills', () => {
  const home = makeScratchHome(['claude', 'antigravity'])
  try {
    const userSkillDir = join(home, '.gemini/antigravity-cli/skills/tdd')
    mkdirSync(userSkillDir, { recursive: true })
    writeFileSync(join(userSkillDir, 'SKILL.md'), 'user owned skill\n')

    const installOut = spawnSync(process.execPath, [PLACE, 'install', '--home', home], { encoding: 'utf8' })
    assert.equal(installOut.status, 1)
    assert.match(installOut.stdout, /kept your own tdd/)

    const modelsPath = join(pstackHome(home), 'config/pstack-models.md')
    writeFileSync(modelsPath, 'bug-fix: antigravity gemini-4-neon xhigh\n')

    const st = status({ home })
    assert.equal(
      st.agents.find((a) => a.agent === 'antigravity').placed,
      readdirSync(join(TREE, 'skills')).length - 1,
    )

    const doc = runDoctor(home)
    assert.equal(doc.code, 1, doc.stdout)
    assert.match(doc.stdout, /missing or foreign skills: tdd/)

    const uninstallOut = execFileSync(process.execPath, [PLACE, 'uninstall', '--home', home], { encoding: 'utf8' })
    assert.match(uninstallOut, /kept your model choices/)
    assert.equal(readFileSync(modelsPath, 'utf8'), 'bug-fix: antigravity gemini-4-neon xhigh\n')
    assert.equal(readFileSync(join(userSkillDir, 'SKILL.md'), 'utf8'), 'user owned skill\n')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
test('compiled names and help links keep the upstream skill names', () => {
  const help = readFileSync(join(TREE, 'skills', 'poteto-help', 'SKILL.md'), 'utf8')
  for (const name of ['tdd', 'teach', 'unslop']) {
    assert.equal(existsSync(join(TREE, 'skills', 'pstack-' + name)), false)
    const skill = readFileSync(join(TREE, 'skills', name, 'SKILL.md'), 'utf8')
    assert.ok(extractFrontmatter(skill).split(/\r?\n/).includes('name: ' + name))
    assert.ok(help.includes('](../' + name + '/SKILL.md)'))
  }
  assert.doesNotMatch(help, /add-plugin|plugin install|\/pstack:/)
  assert.match(help, /scripts\/place.mjs install/)
  for (const file of readdirSync(TREE, { recursive: true }).filter((f) => f.endsWith('.md'))) {
    assert.doesNotMatch(readFileSync(join(TREE, file), 'utf8'), /\bpstack-(tdd|teach|unslop)\b/, file)
  }
})

test('upgrading five hosts retires managed prefixes and verifies official names in Orca', t => {
  const home = makeScratchHome()
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 4 }))
  const tree = join(home, 'prior')
  cpSync(TREE, tree, { recursive: true })
  const names = ['tdd', 'teach', 'unslop']
  for (const name of names) {
    const dir = join(tree, 'skills', 'pstack-' + name)
    renameSync(join(tree, 'skills', name), dir)
    const path = join(dir, 'SKILL.md')
    writeFileSync(path, readFileSync(path, 'utf8').replace('name: ' + name, 'name: pstack-' + name))
  }
  const prior = install({ claudeProfile: 'global', home, tree })
  const shared = join(home, '.agents/skills/tdd')
  mkdirSync(shared, { recursive: true })
  writeFileSync(join(shared, 'SKILL.md'), 'independent')
  const checkWithShared = install({ home, dryRun: true })
  assert.equal(checkWithShared.impact.installedRelease, prior.impact.targetRelease)
  assert.equal(readFileSync(join(shared, 'SKILL.md'), 'utf8'), 'independent')
  renameSync(shared, join(home, 'independent'))
  const preview = install({ home, dryRun: true })
  assert.equal(preview.impact.installedRelease, prior.impact.targetRelease)
  const updated = install({ home })
  assert.deepEqual(updated.impact, preview.impact)
  assert.equal(updated.agents.length, 5)
  for (const { agent, root, orphans } of updated.agents) {
    assert.deepEqual(orphans.map(o => o.skill).sort(), names.map(n => 'pstack-' + n))
    for (const name of names) {
      assert.ok(!existsSync(join(root, 'pstack-' + name)))
      const path = join(root, name, 'SKILL.md')
      assert.ok(readFileSync(path, 'utf8').includes('/skills/' + name + '/SKILL.md'))
      const entry = JSON.parse(execFileSync(process.execPath, [join(updated.releaseRoot, 'runtime/check.mjs'), agent, name], {
        cwd: home, env: { ...process.env, ORCA_STRUCTURED_SESSION: 'true' }, encoding: 'utf8',
      }))
      assert.equal(entry.mode, 'orca')
      assert.equal(entry.entry, name)
      assert.equal(entry.path, path)
    }
  }
  assert.ok(install({ home, dryRun: true }).impact.hosts.every(h => !h.filesChanged))
  uninstall({ home })
  for (const { root } of updated.agents)
    for (const name of names) assert.ok(!existsSync(join(root, name)))
})

test('partial uninstall removes only its native directory and deactivates the last release', (t) => {
  const home = makeScratchHome()
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const hosts = ['codex', 'omp', 'antigravity', 'zcode']
  const { releaseRoot } = install({ home, only: hosts })
  const roots = Object.fromEntries(agentRoots(home).map((h) => [h.agent, h.skills]))
  for (const agent of hosts.slice(0, -1)) {
    assert.equal(uninstall({ home, only: [agent] }).keptHome, true)
    assert.ok(!existsSync(join(roots[agent], 'poteto-mode')))
    assert.equal(readdirSync(roots.zcode).length, 61)
    assert.ok(existsSync(join(releaseRoot, 'VERSION')))
  }
  assert.equal(uninstall({ home, only: ['zcode'], dryRun: true }).keptHome, false)
  assert.equal(readdirSync(roots.zcode).length, 61)
  assert.equal(uninstall({ home, only: ['zcode'] }).keptHome, false)
  assert.ok(!existsSync(join(roots.zcode, 'poteto-mode')))
  assert.equal(autoUpdate({ home }), null)
})

test('foreign stubs survive install and removal, native Codex names match the playbook', (t) => {
  const home = makeScratchHome(['codex'])
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const dir = join(home, '.codex', 'skills', 'poteto-mode')
  mkdirSync(dir, { recursive: true })
  for (const marker of ['.pstack-orca.json', '.parkth1026-pstack-orca.json'])
    writeFileSync(join(dir, marker), JSON.stringify({ skill: 'poteto-mode', version: 'old' }))
  const file = join(dir, 'SKILL.md')
  writeFileSync(file, 'foreign')
  install({ home })
  assert.equal(readFileSync(file, 'utf8'), 'foreign')
  assert.match(readFileSync(join(home, '.codex', 'agents', 'poteto-agent.toml'), 'utf8'), /^name = "poteto-agent"/)
  uninstall({ home })
  assert.equal(readFileSync(file, 'utf8'), 'foreign')
})
