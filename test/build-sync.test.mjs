import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildTree, render, sha256Normalized, UPSTREAM_ANCHORS, validate } from '../scripts/build-tree.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const BUILD_SCRIPT = join(ROOT, 'scripts', 'build-tree.mjs')
const SYNC_SCRIPT = join(ROOT, 'scripts', 'sync-upstream.mjs')
const ADAPTER_PATH = join(ROOT, 'adapter', 'orca.md')

function findLocalUpstream() {
  const candidates = [
    join(ROOT, '.references', 'upstream'),
    resolve(ROOT, '..', 'pstack-orca', '.references', 'upstream'),
  ]
  return candidates.find((p) => existsSync(join(p, 'pstack', 'plugin.json'))) || null
}

function initGitRepo(dir) {
  execFileSync('git', ['init', '-q'], { cwd: dir })
  execFileSync('git', ['config', 'core.autocrlf', 'false'], { cwd: dir })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir })
  execFileSync('git', ['add', 'pstack/plugin.json'], { cwd: dir })
  execFileSync('git', ['commit', '-q', '-m', 'fixture'], { cwd: dir })
}

function copyFiltered(src, dest) {
  if (!existsSync(src)) return
  mkdirSync(dirname(dest), { recursive: true })
  cpSync(src, dest, {
    recursive: true,
    filter: (p) => {
      const normalized = p.replaceAll('\\', '/')
      return !normalized.includes('/skills/statechart/scripts/test')
    },
  })
}

function createFixture() {
  const base = mkdtempSync(join(tmpdir(), 'pstack-build-sync-'))
  const source = join(base, 'upstream')
  const localUpstream = findLocalUpstream()

  if (localUpstream) {
    copyFiltered(join(localUpstream, 'pstack', 'plugin.json'), join(source, 'pstack', 'plugin.json'))
    copyFiltered(join(localUpstream, 'pstack', 'LICENSE'), join(source, 'pstack', 'LICENSE'))
    copyFiltered(join(localUpstream, 'pstack', 'README.md'), join(source, 'pstack', 'README.md'))
    copyFiltered(join(localUpstream, 'pstack', 'assets', 'logo.png'), join(source, 'pstack', 'assets', 'logo.png'))
    copyFiltered(join(localUpstream, 'pstack', 'agents'), join(source, 'pstack', 'agents'))
    copyFiltered(join(localUpstream, 'pstack', 'skills'), join(source, 'pstack', 'skills'))
    copyFiltered(join(localUpstream, 'pstack', 'docs', 'guide'), join(source, 'pstack', 'docs', 'guide'))
    copyFiltered(join(localUpstream, 'cursor-team-kit', 'LICENSE'), join(source, 'cursor-team-kit', 'LICENSE'))
    copyFiltered(join(localUpstream, 'cursor-team-kit', 'skills', 'deslop'), join(source, 'cursor-team-kit', 'skills', 'deslop'))
    initGitRepo(source)
    return { base, source, anchors: UPSTREAM_ANCHORS, usesRealUpstream: true }
  }

  mkdirSync(join(source, 'pstack', 'skills', 'poteto-mode'), { recursive: true })
  mkdirSync(join(source, 'pstack', 'skills', 'setup-pstack'), { recursive: true })
  mkdirSync(join(source, 'pstack', 'skills', 'poteto-help'), { recursive: true })
  mkdirSync(join(source, 'pstack', 'docs', 'guide'), { recursive: true })
  mkdirSync(join(source, 'pstack', 'agents'), { recursive: true })
  mkdirSync(join(source, 'cursor-team-kit', 'skills', 'deslop'), { recursive: true })

  writeFileSync(join(source, 'pstack', 'plugin.json'), JSON.stringify({ version: '0.15.51' }) + '\n')
  writeFileSync(join(source, 'pstack', 'LICENSE'), 'MIT\n')
  writeFileSync(join(source, 'cursor-team-kit', 'LICENSE'), 'MIT\n')
  writeFileSync(
    join(source, 'cursor-team-kit', 'skills', 'deslop', 'SKILL.md'),
    '---\nname: deslop\ndescription: Remove slop\n---\n\n# Deslop\n'
  )
  writeFileSync(join(source, 'pstack', 'docs', 'guide', '01-setup.md'), '# Setup\n')
  writeFileSync(
    join(source, 'pstack', 'skills', 'poteto-mode', 'SKILL.md'),
    [
      '---',
      'name: poteto-mode',
      'description: synthetic',
      '---',
      '',
      '# Poteto mode',
      '',
      'Uses `Task`, AskQuestion, todolist, poteto-agent, comment-sicko, generalPurpose,',
      'environment: "cloud", cloud_base_branch, `resume`, file_attachments, pstack-models.mdc,',
      'inherit-parent, .cursor/skills, agent-transcripts, create-skill, /deslop, control-ui,',
      'control-cli, `/loop`, and Bugbot.',
      '',
    ].join('\n')
  )
  writeFileSync(
    join(source, 'pstack', 'skills', 'setup-pstack', 'SKILL.md'),
    '---\nname: setup-pstack\ndescription: upstream setup\n---\n\n# Setup pstack\n'
  )
  writeFileSync(
    join(source, 'pstack', 'skills', 'poteto-help', 'SKILL.md'),
    [
      '---',
      'name: poteto-help',
      'description: help',
      '---',
      '',
      '# Poteto help',
      '',
      '## Get set up',
      '',
      'Upstream setup text.',
      '',
      '## Start a task with poteto-mode',
      '',
      'Run `/poteto-mode`.',
      '',
    ].join('\n')
  )
  writeFileSync(
    join(source, 'pstack', 'agents', 'poteto-agent.md'),
    [
      '---',
      'name: poteto-agent',
      'description: delegate',
      'is_background: true',
      'model: claude-opus-5-5-xhigh-fast',
      '---',
      '',
      '# Poteto subagent',
      '',
      'With no path, before any other work, search `~/.cursor/plugins/` for a file whose path ends in `skills/poteto-mode/SKILL.md`. If more than one file matches, use the copy whose `.cursor-plugin/plugin.json` has the highest `version`.',
      '',
    ].join('\n')
  )
  writeFileSync(
    join(source, 'pstack', 'agents', 'comment-sicko.md'),
    '---\nname: comment-sicko\ndescription: comments\n---\n\n# Comment Sicko\n'
  )

  const anchors = {}
  for (const rel of Object.keys(UPSTREAM_ANCHORS)) {
    anchors[rel] = sha256Normalized(readFileSync(join(source, rel), 'utf8'))
  }
  initGitRepo(source)
  return { base, source, anchors, usesRealUpstream: false }
}

function runNode(script, args) {
  return spawnSync(process.execPath, [script, ...args], { cwd: ROOT, encoding: 'utf8' })
}

test('clean build + --check + sync-upstream dry-run pass against isolated fixture', () => {
  const fixture = createFixture()
  const outDir = join(fixture.base, 'tree-out')
  try {
    const built = buildTree({ source: fixture.source, outDir, anchors: fixture.anchors })
    assert.equal(built.ok, true, built.problems?.join('\n'))
    assert.equal(existsSync(join(outDir, 'VERSION')), true)

    const checked = buildTree({ source: fixture.source, outDir, check: true, anchors: fixture.anchors })
    assert.equal(checked.ok, true)

    if (fixture.usesRealUpstream) {
      const cliDry = runNode(BUILD_SCRIPT, [fixture.source, '--dry-run'])
      assert.equal(cliDry.status, 0, cliDry.stderr)

      const synced = runNode(SYNC_SCRIPT, ['--source', fixture.source, '--no-fetch', '--dry-run', '--skip-tests', '--json'])
      assert.equal(synced.status, 0, synced.stderr)
      const payload = JSON.parse(synced.stdout)
      assert.equal(payload.ok, true)
      assert.deepEqual(payload.anchorsChanged, [])
      assert.deepEqual(payload.agentsChanged, [])
    }
  } finally {
    rmSync(fixture.base, { recursive: true, force: true })
  }
})

test('mutating pstack/skills/setup-pstack/SKILL.md triggers anchor-drift failure with file and both hashes', () => {
  const fixture = createFixture()
  const targetRel = 'pstack/skills/setup-pstack/SKILL.md'
  const targetAbs = join(fixture.source, targetRel)
  try {
    const mutated = readFileSync(targetAbs, 'utf8') + '\nUpstream drift line.\n'
    writeFileSync(targetAbs, mutated)
    const actualHash = sha256Normalized(mutated)
    const expectedHash = fixture.anchors[targetRel]

    const res = buildTree({ source: fixture.source, dryRun: true, anchors: fixture.anchors })
    assert.equal(res.ok, false)
    assert.equal(res.code, 'validation_failed')
    const driftMsg = res.problems.find((p) => p.includes(targetRel))
    assert.ok(driftMsg, `expected anchor drift error for ${targetRel}, got: ${res.problems.join('\n')}`)
    assert.match(driftMsg, new RegExp(expectedHash))
    assert.match(driftMsg, new RegExp(actualHash))
    assert.match(driftMsg, /git -C .* diff .* -- pstack\/skills\/setup-pstack\/SKILL\.md/)
    assert.match(driftMsg, /preset/i)

    const synced = runNode(SYNC_SCRIPT, ['--source', fixture.source, '--no-fetch', '--dry-run', '--skip-tests', '--json'])
    assert.notEqual(synced.status, 0)
    const payload = JSON.parse(synced.stdout)
    assert.equal(payload.ok, false)
    assert.equal(payload.stage, 'build')
    assert.equal(payload.anchorsChanged.includes(targetRel), true)
    assert.match(payload.error, new RegExp(targetRel.replaceAll('/', '\\/')))
    assert.match(payload.error, new RegExp(actualHash))
  } finally {
    rmSync(fixture.base, { recursive: true, force: true })
  }
})

test('adding pstack/agents/new-role.md triggers unexpected-agent failure', () => {
  const fixture = createFixture()
  try {
    writeFileSync(
      join(fixture.source, 'pstack', 'agents', 'new-role.md'),
      '---\nname: new-role\ndescription: extra role\n---\n\n# New role\n'
    )

    const res = buildTree({ source: fixture.source, dryRun: true, anchors: fixture.anchors })
    assert.equal(res.ok, false)
    assert.ok(
      res.problems.some((p) => p.includes('Unexpected upstream agent') && p.includes('new-role.md')),
      `expected unexpected-agent error, got: ${res.problems.join('\n')}`
    )

    const synced = runNode(SYNC_SCRIPT, ['--source', fixture.source, '--no-fetch', '--dry-run', '--skip-tests', '--json'])
    assert.notEqual(synced.status, 0)
    const payload = JSON.parse(synced.stdout)
    assert.equal(payload.ok, false)
    assert.equal(payload.agentsChanged.includes('+pstack/agents/new-role.md'), true)
    assert.match(payload.error, /new-role\.md/)
  } finally {
    rmSync(fixture.base, { recursive: true, force: true })
  }
})

test('mutating pstack/agents/poteto-agent.md catches anchor drift and leaked Cursor refs or frontmatter fields', () => {
  const fixture = createFixture()
  const agentPath = join(fixture.source, 'pstack', 'agents', 'poteto-agent.md')
  try {
    const leaked = readFileSync(agentPath, 'utf8') + '\nFallback: ~/.cursor/plugins/pstack/skills/poteto-mode/SKILL.md\n'
    writeFileSync(agentPath, leaked)

    const res = buildTree({ source: fixture.source, dryRun: true, anchors: fixture.anchors })
    assert.equal(res.ok, false)
    assert.ok(res.problems.some((p) => p.includes('Upstream anchor drifted: pstack/agents/poteto-agent.md')))
    assert.ok(res.problems.some((p) => p.includes('tree/agents/poteto-agent.md') && p.includes('~/.cursor/plugins/')))
    assert.ok(res.problems.some((p) => p.includes('tree/skills/poteto-mode/poteto-agent.md') && p.includes('~/.cursor/plugins/')))

    const rendered = render({ source: fixture.source })
    rendered.files.set(
      'agents/poteto-agent.md',
      Buffer.from('---\nname: poteto-agent\nmodel: claude-opus-5-5-xhigh-fast\nis_background: true\n---\n\nRun claude-opus-5-5-xhigh-fast.\n')
    )
    const postProblems = validate(rendered.files, {
      adapterText: rendered.adapterText,
      upstreamSkillMarkdown: rendered.upstreamSkillMarkdown,
    })
    assert.ok(postProblems.some((p) => p.includes('agents/poteto-agent.md') && p.includes('model:')))
    assert.ok(postProblems.some((p) => p.includes('agents/poteto-agent.md') && p.includes('is_background:')))
    assert.ok(postProblems.some((p) => p.includes('agents/poteto-agent.md') && p.includes('Cursor model slug')))
  } finally {
    rmSync(fixture.base, { recursive: true, force: true })
  }
})

test('incomplete adapter fails closed on missing Cursor-term coverage and real adapter stays <= 120 lines with worktree rules', () => {
  const realAdapter = readFileSync(ADAPTER_PATH, 'utf8').replace(/\r\n/g, '\n')
  assert.ok(realAdapter.split('\n').length <= 120, 'adapter/orca.md must stay <= 120 lines')
  assert.match(realAdapter, /--worktree current/)
  assert.match(realAdapter, /--worktree new-child/)
  assert.match(realAdapter, /--worktree new-top-level/)

  const fixture = createFixture()
  try {
    const strippedAdapter = realAdapter
      .split('\n')
      .filter((line) => !line.includes('agent-transcripts') && !line.includes('control-ui'))
      .join('\n')
    const altAdapterPath = join(fixture.base, 'incomplete-orca.md')
    writeFileSync(altAdapterPath, strippedAdapter)

    const res = buildTree({
      source: fixture.source,
      adapterPath: altAdapterPath,
      dryRun: true,
      anchors: fixture.anchors,
    })
    assert.equal(res.ok, false)
    assert.ok(
      res.problems.some((p) => p.includes('Missing adapter/orca.md mapping') && p.includes('"transcripts"')),
      `expected transcripts coverage error, got: ${res.problems.join('\n')}`
    )
    assert.ok(
      res.problems.some((p) => p.includes('Missing adapter/orca.md mapping') && p.includes('"control-ui-cli"')),
      `expected control-ui-cli coverage error, got: ${res.problems.join('\n')}`
    )
  } finally {
    rmSync(fixture.base, { recursive: true, force: true })
  }
})

test('missing upstream guide image fails dry-run and leaves the existing tree untouched', () => {
  const fixture = createFixture()
  const outDir = join(fixture.base, 'tree-out')
  const guideOutDir = join(fixture.base, 'guide-out')
  try {
    rmSync(join(fixture.source, 'pstack', 'docs', 'guide', 'images', 'router.jpg'), { force: true })
    mkdirSync(outDir)
    writeFileSync(join(outDir, 'existing.md'), 'keep')
    for (const dryRun of [true, false]) {
      const res = buildTree({ source: fixture.source, outDir, guideOutDir, dryRun, anchors: fixture.anchors })
      assert.equal(res.ok, false)
      assert.ok(res.problems.some((p) => p.includes('images/router.jpg')), res.problems.join('\n'))
    }
    assert.equal(readFileSync(join(outDir, 'existing.md'), 'utf8'), 'keep')
    assert.equal(existsSync(guideOutDir), false)
  } finally {
    rmSync(fixture.base, { recursive: true, force: true })
  }
})

test('the --check command lists stale guide files when tree/ is current', (t) => {
  const fixture = createFixture()
  t.after(() => rmSync(fixture.base, { recursive: true, force: true }))
  if (!fixture.usesRealUpstream) return t.skip('the CLI pins the real upstream anchors')
  const repo = join(fixture.base, 'repo')
  for (const path of ['scripts', 'adapter', 'bundle-sources.mjs', 'orca-plugin.json', 'LICENSE', 'NOTICE.md']) {
    cpSync(join(ROOT, path), join(repo, path), { recursive: true })
  }
  const script = join(repo, 'scripts', 'build-tree.mjs')
  const built = runNode(script, [fixture.source])
  assert.equal(built.status, 0, built.stderr)
  assert.equal(runNode(script, [fixture.source, '--check']).status, 0)

  writeFileSync(join(repo, 'guide', 'generated', 'data.js'), 'stale')
  const checked = runNode(script, [fixture.source, '--check'])
  assert.equal(checked.status, 1)
  assert.equal(checked.stderr, 'guide/generated/data.js\nguide/generated/ is out of date. Run scripts/build-tree.mjs and commit the result.\n')
})
