import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { agentRoots, autoUpdate, install, placedSkillName, pstackHome, status, stubFiles, uninstall } from '../skill-placement.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TREE = join(ROOT, 'tree')
const DOCTOR = join(ROOT, 'scripts', 'doctor.mjs')
const PLACE = join(ROOT, 'scripts', 'place.mjs')

function makeScratchHome(agents = ['claude', 'codex', 'antigravity', 'omp', 'zcode']) {
  const home = mkdtempSync(join(tmpdir(), 'pstack-orca-test-'))
  for (const entry of agentRoots(home)) {
    if (agents.includes(entry.agent)) mkdirSync(entry.agentHome, { recursive: true })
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

    const res = install({ home })
    assert.equal(res.agents.length, 5)
    assert.equal(res.agents.find((a) => a.agent === 'claude').status, 'ok')
    assert.equal(res.agents.find((a) => a.agent === 'codex').status, 'ok')
    for (const shared of ['antigravity', 'omp', 'zcode']) {
      assert.equal(res.agents.find((a) => a.agent === shared).status, 'shared')
    }
    assert.equal(existsSync(join(home, '.gemini', 'config', 'skills')), false, 'must not shadow ~/.agents/skills')

    // Host-native agent roles: Claude, Codex, OMP, ZCode registered; Antigravity intentionally skipped (4x quota guard)
    assert.equal(existsSync(join(home, '.claude', 'agents', 'poteto-agent.md')), true)
    assert.equal(existsSync(join(home, '.codex', 'agents', 'pstack-poteto-agent.toml')), true)
    assert.equal(existsSync(join(home, '.omp', 'agent', 'agents', 'poteto-agent.md')), true)
    assert.match(readFileSync(join(home, '.omp', 'agent', 'agents', 'poteto-agent.md'), 'utf8'), /autoloadSkills:\n  - poteto-mode/)
    assert.equal(existsSync(join(home, '.zcode', 'agents', 'poteto-agent.md')), true)
    assert.equal(existsSync(join(home, '.gemini', 'agents')), false)

    for (const { agent, skills: root, codexPolicy } of agentRoots(home)) {
      for (const name of listed) {
        const placed = placedSkillName(name)
        const stubMd = readFileSync(join(root, placed, 'SKILL.md'), 'utf8')
        const fm = extractFrontmatter(stubMd)
        assert.doesNotMatch(fm, /^disable-model-invocation:/m, `${agent}/${placed} should not disable model invocation`)
        assert.equal(
          existsSync(join(root, placed, 'agents', 'openai.yaml')),
          false,
          `${agent}/${placed} should not write Codex implicit-invocation block`
        )
      }

      for (const name of manual) {
        const placed = placedSkillName(name)
        const stubMd = readFileSync(join(root, placed, 'SKILL.md'), 'utf8')
        const fm = extractFrontmatter(stubMd)
        assert.match(fm, /^disable-model-invocation:\s*true\s*$/m, `${agent}/${placed} must remain manual`)
        const hasPolicy = existsSync(join(root, placed, 'agents', 'openai.yaml'))
        assert.equal(hasPolicy, Boolean(codexPolicy), `${agent}/${placed} Codex policy presence`)
      }

      for (const name of alwaysListed) {
        const placed = placedSkillName(name)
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
    install({ home })
    const target = pstackHome(home).split('\\').join('/')
    for (const root of [join(home, '.claude', 'skills'), join(home, '.agents', 'skills')]) {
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
        assert.ok(tailItems.has(`/${placedSkillName(name)}`), `poteto-help catalog should list /${placedSkillName(name)}`)
      }
      assert.ok(tailItems.has('/principle-*'), 'poteto-help catalog should include /principle-*')

      for (const name of [...listed, ...alwaysListed]) {
        assert.ok(!tailItems.has(`/${name}`), `poteto-help catalog must not list non-manual or already-listed /${name}`)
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
      expectedBase: 'Save $$ and $& on $1 tokens.'
    },
    {
      name: 'block-scalar-with-blank-line',
      frontmatter: 'name: poteto-help\ndescription: >\n  Helps pick a pstack skill.\n\n  Type /poteto-help with a question.\ndisable-model-invocation: true',
      expectedBase: 'Helps pick a pstack skill. Type /poteto-help with a question.'
    },
    {
      name: 'multiline-plain-scalar',
      frontmatter: 'name: poteto-help\ndescription: Helps pick a pstack skill\n  and playbook.\ndisable-model-invocation: true',
      expectedBase: 'Helps pick a pstack skill and playbook.'
    }
  ]

  for (const { name, frontmatter, expectedBase } of cases) {
    const fakeTree = mkdtempSync(join(tmpdir(), `pstack-orca-yaml-${name}-`))
    try {
      mkdirSync(join(fakeTree, 'skills', 'poteto-help'), { recursive: true })
      mkdirSync(join(fakeTree, 'skills', 'tdd'), { recursive: true })
      writeFileSync(join(fakeTree, 'skills', 'poteto-help', 'SKILL.md'), `---\n${frontmatter}\n---\n\n# Poteto help\n`)
      writeFileSync(join(fakeTree, 'skills', 'tdd', 'SKILL.md'), '---\nname: tdd\ndescription: TDD\ndisable-model-invocation: true\n---\n\n# tdd\n')

      const files = stubFiles('poteto-help', '/tmp/fake-pstack', { listed: ['poteto-help'] }, fakeTree)
      const fm = extractFrontmatter(files['SKILL.md'])
      const fmLines = fm.split('\n')
      assert.deepEqual(
        fmLines.map((line) => line.split(':')[0]),
        ['name', 'description'],
        `${name}: frontmatter must have no orphaned indented lines`
      )
      const desc = JSON.parse(fmLines[1].slice('description: '.length))
      assert.equal(desc, `${expectedBase} Also locates manual pstack skills when the user names one: /pstack-tdd.`)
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
      '---\nname: poteto-help\ndescription: Helps pick a pstack skill.\ndisable-model-invocation: true\n---\n\n# Poteto help\n'
    )
    for (let i = 0; i < 120; i += 1) {
      const name = `very-long-manual-skill-name-${String(i).padStart(3, '0')}`
      mkdirSync(join(fakeTree, 'skills', name), { recursive: true })
      writeFileSync(
        join(fakeTree, 'skills', name, 'SKILL.md'),
        `---\nname: ${name}\ndescription: Manual skill ${i}.\ndisable-model-invocation: true\n---\n\n# ${name}\n`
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

test('upgrade from legacy stubs removes stale Codex openai.yaml on listed skills and passes doctor', () => {
  const home = makeScratchHome(['claude', 'codex'])
  try {
    install({ home })
    const claudeStub = join(home, '.claude', 'skills', 'poteto-mode', 'SKILL.md')
    writeFileSync(claudeStub, readFileSync(claudeStub, 'utf8').replace('icon: crown', 'disable-model-invocation: true\nicon: crown'))
    const codexPolicyDir = join(home, '.agents', 'skills', 'poteto-mode', 'agents')
    mkdirSync(codexPolicyDir, { recursive: true })
    writeFileSync(join(codexPolicyDir, 'openai.yaml'), 'policy:\n  allow_implicit_invocation: false\n')

    const before = runDoctor(home)
    assert.equal(before.code, 1)
    assert.match(before.stdout, /claude: \d+ stubs, 0 broken, 0 stale, 1 outdated/)
    assert.match(before.stdout, /codex: \d+ stubs, 0 broken, 0 stale, 1 outdated/)
    assert.match(before.stdout, /agents\/openai\.yaml should not be there: poteto-mode/)

    install({ home })
    assert.equal(existsSync(join(codexPolicyDir, 'openai.yaml')), false)
    assert.equal(existsSync(codexPolicyDir), false, 'empty agents/ directory should be removed')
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
    install({ home })
    const installedAdapter = join(pstackHome(home), 'docs', 'harness', 'orca.md')

    writeFileSync(installedAdapter, 'stale adapter content\n')
    const drifted = runDoctor(home)
    assert.equal(drifted.code, 1)
    assert.match(drifted.stdout, /adapter: docs\/harness\/orca\.md differs from what this checkout ships/)
    assert.match(drifted.stdout, /Run the installer again to update docs\/harness\/orca\.md\./)

    rmSync(installedAdapter)
    const missing = runDoctor(home)
    assert.equal(missing.code, 1)
    assert.match(missing.stdout, /adapter: docs\/harness\/orca\.md is missing/)

    install({ home })
    const fixed = runDoctor(home)
    assert.equal(fixed.code, 0, fixed.stdout)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('autoUpdate updates older VERSION or stale adapter for existing agents alone and writes nothing otherwise', () => {
  const home = makeScratchHome(['claude', 'codex', 'antigravity'])
  try {
    // Never installed: must return null and write nothing
    assert.equal(autoUpdate({ home }), null)
    assert.equal(existsSync(pstackHome(home)), false)

    // Install for claude alone; codex/antigravity have no stubs
    install({ home, only: ['claude'] })
    assert.equal(autoUpdate({ home }), null, 'up-to-date install must not reinstall')

    // Case 1: same VERSION, stale adapter + legacy stub
    const installedAdapter = join(pstackHome(home), 'docs', 'harness', 'orca.md')
    const claudePoteto = join(home, '.claude', 'skills', 'poteto-mode', 'SKILL.md')
    writeFileSync(installedAdapter, 'old v0.3.0 adapter\n')
    writeFileSync(claudePoteto, readFileSync(claudePoteto, 'utf8').replace('icon: crown', 'disable-model-invocation: true\nicon: crown'))

    const adapterRes = autoUpdate({ home })
    assert.ok(adapterRes, 'autoUpdate must trigger when installed docs/harness/orca.md differs')
    assert.deepEqual(adapterRes.agents.map((a) => a.agent), ['claude'], 'only agents with existing stubs get updated')
    assert.equal(existsSync(join(home, '.agents', 'skills')), false, 'must not give first stubs to shared agents')
    assert.doesNotMatch(readFileSync(claudePoteto, 'utf8'), /^disable-model-invocation:/m)
    assert.equal(runDoctor(home).code, 0)

    // Case 2: older VERSION file
    writeFileSync(join(pstackHome(home), 'VERSION'), 'pstack 0.15.46\n')
    const versionRes = autoUpdate({ home })
    assert.ok(versionRes, 'autoUpdate must trigger when installed VERSION differs')
    assert.deepEqual(versionRes.agents.map((a) => a.agent), ['claude'])
    assert.equal(existsSync(join(home, '.agents', 'skills')), false)
    assert.equal(runDoctor(home).code, 0)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('dropping a manual skill updates poteto-help catalog and passes doctor', () => {
  const home = makeScratchHome(['antigravity'])
  const treeCopy = mkdtempSync(join(tmpdir(), 'pstack-orca-tree-'))
  try {
    cpSync(TREE, treeCopy, { recursive: true })
    install({ home })
    const helpPath = join(home, '.agents', 'skills', 'poteto-help', 'SKILL.md')
    assert.ok(readFileSync(helpPath, 'utf8').includes('/pstack-tdd'))

    rmSync(join(treeCopy, 'skills', 'tdd'), { recursive: true, force: true })
    const updated = install({ home, tree: treeCopy })
    const ag = updated.agents.find((a) => a.agent === 'antigravity')
    assert.equal(ag.orphans.length, 1)
    assert.equal(ag.orphans[0].skill, 'pstack-tdd')
    assert.equal(ag.orphans[0].outcome, 'removed')
    assert.ok(!readFileSync(helpPath, 'utf8').includes('/pstack-tdd'))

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
    const userSkillDir = join(home, '.agents', 'skills', 'pstack-tdd')
    mkdirSync(userSkillDir, { recursive: true })
    writeFileSync(join(userSkillDir, 'SKILL.md'), 'user owned skill\n')

    const installOut = execFileSync(process.execPath, [PLACE, 'install', '--home', home], { encoding: 'utf8' })
    assert.match(installOut, /kept your own pstack-tdd/)

    const modelsPath = join(pstackHome(home), 'pstack-models.md')
    writeFileSync(modelsPath, 'bug-fix: antigravity gemini-4-neon xhigh\n')

    const st = status({ home })
    assert.equal(st.agents.find((a) => a.agent === 'antigravity').placed, readdirSync(join(TREE, 'skills')).length - 1)

    const doc = runDoctor(home)
    assert.equal(doc.code, 0, doc.stdout)

    const uninstallOut = execFileSync(process.execPath, [PLACE, 'uninstall', '--home', home], { encoding: 'utf8' })
    assert.match(uninstallOut, /kept your model choices/)
    assert.equal(readFileSync(modelsPath, 'utf8'), 'bug-fix: antigravity gemini-4-neon xhigh\n')
    assert.equal(readFileSync(join(userSkillDir, 'SKILL.md'), 'utf8'), 'user owned skill\n')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
