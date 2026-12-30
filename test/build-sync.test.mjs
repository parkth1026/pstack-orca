import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { LOCAL_SKILLS, TEAM_KIT_SKILLS } from '../bundle-sources.mjs'
import { skillGroups, principleGroups } from '../ui/catalog.mjs'
import { catalogProblems, DEFAULT_GUIDE_OUT, DATA_SLOT, renderTemplate, SOURCE_HASHES, TRANSLATIONS_DIR } from '../scripts/build-guide.mjs'
import { buildTree, readPinnedVersion, render, sha256Normalized, UPSTREAM_ANCHORS, validate } from '../scripts/build-tree.mjs'
import { transforms } from '../scripts/orca-transforms.mjs'
import { BUILTIN_PROMPTS } from '../scripts/prompts.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const BUILD_SCRIPT = join(ROOT, 'scripts', 'build-tree.mjs')
const SYNC_SCRIPT = join(ROOT, 'scripts', 'sync-upstream.mjs')
const ADAPTER_PATH = join(ROOT, 'adapter', 'orca.md')
const TEMPLATE_PATH = join(ROOT, 'guide', 'template.html')
const HOSTILE_TEXT = "</script><script>alert(1)</script> </head> $& $$ $` $' <!-- \\ "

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
  const guide = {
    'README.md': '# Guide\n\n[Setup](./01-setup.md#first-run) and [route](../../skills/poteto-mode/SKILL.md).\n',
    '01-setup.md': `# Setup\n\n## First run\n\n${HOSTILE_TEXT}\n`,
    '02-poteto-mode.md': '# Route\n\n```mermaid\nA --> B[poteto-mode]\n```\n',
    '04-design.md': '# Design\n\n```mermaid\nC --> F[Cross-judge]\n```\n',
    '07-overnight.md': '# Overnight\n\n```mermaid\nE --> G[Log one decision row]\n```\n',
  }
  for (const name of ['03-understand', '05-build', '06-verify', '08-principles', '09-yours', '10-recipes']) guide[`${name}.md`] = `# ${name}\n`
  for (const [name, text] of Object.entries(guide)) writeFileSync(join(source, 'pstack', 'docs', 'guide', name), text)
  const extras = new Set([...LOCAL_SKILLS, ...TEAM_KIT_SKILLS])
  const regular = skillGroups.flatMap(({ items }) => items).filter(({ name }) => !extras.has(name))
  for (const name of readdirSync(join(ROOT, 'tree', 'skills'))) {
    const dir = join(source, 'pstack', 'skills', name)
    if (extras.has(name) || existsSync(dir)) continue
    mkdirSync(dir)
    writeFileSync(join(dir, 'SKILL.md'), '---\nname: ' + name + '\n---\n')
  }
  const table = (summary, row) => `<details>\n<summary>${summary}</summary>\n\n${row}\n</details>\n`
  writeFileSync(join(source, 'pstack', 'README.md'), [
    table('the twenty-two playbooks', '| Feature | Build it |'),
    table('all skills', regular.map(({ name }) => '| /' + name + ' | Explain it |').join('\n')),
    table('all twenty-four principles', principleGroups.flatMap(({ id, items }) =>
      items.map(({ name }) => '| ' + name.slice('principle-'.length) + ' | ' + id + ' | Rule |')).join('\n')),
  ].join('\n'))
  for (const [path, rules] of Object.entries(transforms)) {
    const target = join(source, 'pstack', path)
    mkdirSync(dirname(target), { recursive: true })
    const name = path.split('/')[1]
    const heading = path.endsWith('/SKILL.md') ? '---\nname: ' + name + '\ndescription: synthetic\n---\n\n# ' + name : '### Playbook'
    writeFileSync(target, [
      heading,
      ...rules.spans.map(([from]) => from),
      ...(rules.dropBlocks ?? []),
      ...(rules.sections ?? []).flatMap(([from, until]) => [from, 'Upstream section.', until]),
      '',
    ].join('\n'))
  }
  writeFileSync(join(source, 'pstack/skills/poteto-mode/playbooks/authoring-a-skill.md'), '### Authoring\n')
  writeFileSync(join(source, 'pstack/skills/how/SKILL.md'), [
    '---', 'name: how', '---', '', '# How', '',
    'Uses AskQuestion, todolist, poteto-agent, comment-sicko, generalPurpose,',
    'environment: "cloud", cloud_base_branch, `resume`, file_attachments, pstack-models.mdc,',
    'inherit-parent, .cursor/skills, agent-transcripts, create-skill, /deslop, control-ui,',
    'control-cli, `/loop`, and Bugbot.',
  ].join('\n'))
  writeFileSync(
    join(source, 'pstack', 'skills', 'setup-pstack', 'SKILL.md'),
    '---\nname: setup-pstack\ndescription: upstream setup\n---\n\n# Setup pstack\n'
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

function writeTranslations(source, guideDir) {
  const upstream = join(source, 'pstack', 'docs', 'guide')
  const dir = join(guideDir, TRANSLATIONS_DIR)
  mkdirSync(dir, { recursive: true })
  const hashes = {}
  for (const name of readdirSync(upstream).filter((n) => n.endsWith('.md'))) {
    const english = readFileSync(join(upstream, name), 'utf8').replace(/\r\n/g, '\n')
    let inDiagram = false
    const chinese = english.split('\n').map((line) => {
      if (line.startsWith('```')) inDiagram = line === '```mermaid'
      return inDiagram || /^\/[\w-]+$|^\/add-plugin pstack$/.test(line) || line.trim() === '' || line.startsWith('```') ? line : `${line} 中文`
    })
    writeFileSync(join(dir, name), chinese.join('\n'))
    hashes[name] = sha256Normalized(english)
  }
  writeFileSync(join(dir, SOURCE_HASHES), JSON.stringify(hashes))
  return dir
}

function runNode(script, args) {
  return spawnSync(process.execPath, [script, ...args], { cwd: ROOT, encoding: 'utf8' })
}

test('clean build + --check + sync-upstream dry-run pass against isolated fixture', () => {
  const fixture = createFixture()
  const outDir = join(fixture.base, 'tree-out')
  const watch = 'skills/poteto-mode/scripts/watch-pr'
  const source = join(fixture.source, 'pstack', watch)
  try {
    mkdirSync(source, { recursive: true })
    writeFileSync(join(source, 'sample.test.ts'), 'import "bun:test"\n')
    const built = buildTree({ source: fixture.source, outDir, anchors: fixture.anchors })
    assert.equal(built.ok, true, built.problems?.join('\n'))
    assert.equal(existsSync(join(outDir, 'VERSION')), true)
    assert.equal(existsSync(join(outDir, watch, 'sample.test.ts')), false)
    assert.equal(readFileSync(join(outDir, watch, 'sample.spec.ts'), 'utf8'), 'import "bun:test"\n')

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

test('incomplete adapter fails closed on missing Cursor-term coverage and real adapter blocks missing prerequisites with worktree rules', () => {
  const realAdapter = readFileSync(ADAPTER_PATH, 'utf8').replace(/\r\n/g, '\n')
  assert.match(realAdapter, /Mandatory verification, independent review and authorization.*BLOCKED/)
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

function guideFixture(t) {
  const fixture = createFixture()
  t.after(() => rmSync(fixture.base, { recursive: true, force: true }))
  const outDir = join(fixture.base, 'tree-out')
  const guideDir = join(fixture.base, 'guide')
  const guideTemplate = join(guideDir, 'template.html')
  mkdirSync(guideDir)
  cpSync(TEMPLATE_PATH, guideTemplate)
  const translationsDir = writeTranslations(fixture.source, guideDir)
  return {
    ...fixture,
    outDir,
    guideDir,
    guideTemplate,
    translation: (name) => join(translationsDir, name),
    guideOut: join(guideDir, 'index.html'),
    chapter: (name) => join(fixture.source, 'pstack', 'docs', 'guide', name),
    build: (options) => buildTree({ source: fixture.source, outDir, guideOut: join(guideDir, 'index.html'), guideTemplate, anchors: fixture.anchors, ...options }),
  }
}

function guideData(html) {
  return JSON.parse(/<script type="application\/json" id="pstack-guide-data">(.*?)<\/script>/s.exec(html)[1])
}

test('the guide builds to one file, twice the same, and keeps its template and neighbors', (t) => {
  const f = guideFixture(t)
  writeFileSync(join(f.guideDir, 'notes.txt'), 'mine')
  const readTranslations = () => Object.fromEntries(readdirSync(f.translation('')).sort().map((name) => [name, readFileSync(f.translation(name), 'utf8')]))
  const translations = readTranslations()
  assert.equal(f.build().ok, true)
  const first = readFileSync(f.guideOut)
  assert.equal(f.build().ok, true)
  assert.ok(readFileSync(f.guideOut).equals(first))
  assert.equal(first.includes('\r'), false)
  assert.deepEqual(readdirSync(f.guideDir).sort(), ['chapters-zh', 'index.html', 'notes.txt', 'template.html'])
  assert.deepEqual(readTranslations(), translations)
  assert.ok(readFileSync(f.guideTemplate).equals(readFileSync(TEMPLATE_PATH)))
  assert.equal(f.build({ check: true }).ok, true)
  const data = guideData(first.toString('utf8'))
  assert.deepEqual(data.chapters.map((c) => c.number), ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10'])
  assert.deepEqual(data.chapters.flatMap((c) => c.diagrams), ['router', 'arena', 'overnight'])
  assert.deepEqual(data.chapters.map((c) => c.markdownZh), data.chapters.map((c) => translations[c.file]))
  assert.equal(data.builtinPrompts.length, 25)
})

test('a custom tree output leaves the guide alone unless a guide output is named', (t) => {
  const f = guideFixture(t)
  assert.equal(buildTree({ source: f.source, outDir: f.outDir, anchors: f.anchors }).ok, true)
  assert.equal(existsSync(f.guideOut), false)
})

test('text that looks like markup or a replacement pattern survives into the guide data unchanged', () => {
  const template = readFileSync(TEMPLATE_PATH, 'utf8')
  const html = renderTemplate(template, { text: HOSTILE_TEXT, slot: DATA_SLOT })
  assert.deepEqual(guideData(html), { text: HOSTILE_TEXT, slot: DATA_SLOT })
  assert.equal(html.split('</script>').length, template.split('</script>').length)
})

test('--check reports a stale or missing guide/index.html', (t) => {
  const f = guideFixture(t)
  assert.equal(f.build().ok, true)
  const good = readFileSync(f.guideOut)
  for (const spoil of [() => writeFileSync(f.guideOut, 'stale'), () => writeFileSync(f.guideOut, `${good}\n`), () => rmSync(f.guideOut)]) {
    spoil()
    const checked = f.build({ check: true })
    assert.deepEqual([checked.ok, checked.code, checked.drifted], [false, 'guide_drifted', ['index.html']])
  }
})

test('a broken template or upstream guide fails before tree/ or the guide is touched', (t) => {
  const f = guideFixture(t)
  mkdirSync(f.outDir)
  writeFileSync(join(f.outDir, 'existing.md'), 'keep')
  writeFileSync(f.guideOut, 'old guide')
  const template = readFileSync(TEMPLATE_PATH, 'utf8')
  const chapterFile = readdirSync(join(f.source, 'pstack', 'docs', 'guide')).find((name) => name.startsWith('03-'))
  const chapter = readFileSync(f.chapter(chapterFile), 'utf8')
  const setTemplate = (text) => () => writeFileSync(f.guideTemplate, text)
  const setChapter = (text) => () => writeFileSync(f.chapter(chapterFile), text)
  const cases = [
    [/Missing guide template/, () => rmSync(f.guideTemplate)],
    [/__PSTACK_GUIDE_DATA__ exactly once/, setTemplate(template.replace(DATA_SLOT, ''))],
    [/__PSTACK_GUIDE_DATA__ exactly once/, setTemplate(template.replace(DATA_SLOT, DATA_SLOT.repeat(2)))],
    [/the data slot before its script/, setTemplate(template.replace(DATA_SLOT, '').replace('</body>', () => `${DATA_SLOT}</body>`))],
    [/Missing upstream guide chapter: .*03-/, () => rmSync(f.chapter(chapterFile))],
    [/Duplicate upstream guide chapter 03-/, () => writeFileSync(f.chapter('03-again.md'), '# Again\n')],
    [/Unexpected upstream guide chapter: .*11-extra\.md/, () => writeFileSync(f.chapter('11-extra.md'), '# Extra\n')],
    [/no title/, setChapter('text only\n')],
    [/Unmapped Mermaid diagram/, setChapter(`${chapter}\n\n\`\`\`mermaid\nA --> B\n\`\`\`\n`)],
    [/Invalid link .*\.\/99-gone\.md/, setChapter(`${chapter}\n\n[x](./99-gone.md)\n`)],
    [/Invalid link .*#no-such-heading/, setChapter(`${chapter}\n\n[x](./01-setup.md#no-such-heading)\n`)],
    [/Invalid link .*javascript:/, setChapter(`${chapter}\n\n[x](javascript:alert)\n`)],
    [/Leftover guide\/generated\//, () => mkdirSync(join(f.guideDir, 'generated'))],
  ]
  for (const [expected, spoil] of cases) {
    spoil()
    for (const mode of [{ dryRun: true }, { check: true }, {}]) {
      const res = f.build(mode)
      assert.equal(res.code, 'validation_failed', String(expected))
      assert.ok(res.problems.some((p) => expected.test(p)), `${expected}: ${res.problems.join('\n')}`)
    }
    assert.deepEqual(readdirSync(f.outDir), ['existing.md'])
    assert.equal(readFileSync(f.guideOut, 'utf8'), 'old guide')
    writeFileSync(f.guideTemplate, template)
    writeFileSync(f.chapter(chapterFile), chapter)
    for (const extra of ['03-again.md', '11-extra.md']) rmSync(f.chapter(extra), { force: true })
  }
  rmSync(join(f.guideDir, 'generated'), { recursive: true })
  assert.equal(f.build().ok, true)
})

test('a Chinese chapter that is missing, extra, incomplete, or older than its source fails the build', (t) => {
  const f = guideFixture(t)
  writeFileSync(f.guideOut, 'old guide')
  const ninth = readdirSync(f.translation('')).find((name) => name.startsWith('09-'))
  const append = (text) => {
    for (const path of [f.chapter(ninth), f.translation(ninth)]) writeFileSync(path, `${readFileSync(path, 'utf8').trimEnd()}\n\n${text}\n`)
  }
  append('## Prune 精简\n\nCovers `.cursor/rules/**` and `.cursor/skills/**`, 见 [setup 配置](./01-setup.md).\n\n- First 一\n- Second 二\n\n```text\n/verify-<app> 检查 check.sh --json\n```')
  const recordHashes = () => {
    const hashes = Object.fromEntries(readdirSync(f.translation('')).filter((n) => n.endsWith('.md')).map((n) => [n, sha256Normalized(readFileSync(f.chapter(n), 'utf8'))]))
    writeFileSync(f.translation(SOURCE_HASHES), JSON.stringify(hashes))
  }
  recordHashes()
  assert.equal(f.build({ dryRun: true }).ok, true, f.build({ dryRun: true }).problems?.join('\n'))

  const names = [ninth, SOURCE_HASHES, ...['02-', '04-', '07-'].map((prefix) => readdirSync(f.translation('')).find((name) => name.startsWith(prefix)))]
  const saved = names.map((name) => [f.translation(name), readFileSync(f.translation(name))])
  const savedSource = readFileSync(f.chapter(ninth))
  const edit = (name, from, to) => () => {
    const text = readFileSync(f.translation(name), 'utf8')
    assert.ok(text.includes(from), from)
    writeFileSync(f.translation(name), text.replace(from, () => to))
  }
  const cases = [
    [/Missing or empty Chinese chapter: .*09-/, () => rmSync(f.translation(ninth))],
    [/Missing or empty Chinese chapter: .*09-/, () => writeFileSync(f.translation(ninth), ' \n')],
    [/Unexpected file in chapters-zh\/: 11-extra\.md/, () => writeFileSync(f.translation('11-extra.md'), '# 多余\n')],
    [/Missing chapters-zh\/source-hashes\.json/, () => rmSync(f.translation(SOURCE_HASHES))],
    [/Upstream chapter changed since its translation: .*09-.*[0-9a-f]{64} \(recorded [0-9a-f]{64}\)/, () => writeFileSync(f.chapter(ninth), `${savedSource}\n`)],
    [/missing \[`\.cursor\/rules\/\*\*`\]/, edit(ninth, '`.cursor/rules/**`', '规则目录')],
    [/missing \[`\.cursor\/skills\/\*\*`\], added \[`\.cursor\/skills\/`\]/, edit(ninth, '`.cursor/skills/**`', '`.cursor/skills/`')],
    [/missing \[\]\(\.\/01-setup\.md\)\]/, edit(ninth, '[setup 配置](./01-setup.md)', '配置')],
    [/missing \[<app>\]/, edit(ninth, '/verify-<app> 检查', '/verify- 检查')],
    [/must be - like the upstream text "- Second/, edit(ninth, '\n- Second 二', '')],
    [/must be ## like the upstream text "## Prune/, edit(ninth, '## Prune 精简', 'Prune 精简')],
    [/is not translated: "- First/, edit(ninth, '- First 一', '- First')],
    [/has no upstream counterpart/, () => writeFileSync(f.translation(ninth), `${readFileSync(f.translation(ninth), 'utf8')}\n多余的一段。\n`)],
    ...names.slice(2).map((name) => [/must be ```mermaid/, () => writeFileSync(f.translation(name), readFileSync(f.translation(name), 'utf8').replace(/```mermaid\n[\s\S]*?```\n/, ''))]),
    [/changes commands, code, links, or diagram edges/, edit(names[2], '-->', '---')],
  ]
  for (const [expected, spoil] of cases) {
    spoil()
    for (const mode of [{ dryRun: true }, { check: true }, {}]) {
      const res = f.build(mode)
      assert.equal(res.code, 'validation_failed', String(expected))
      assert.ok(res.problems.some((p) => expected.test(p)), `${expected}: ${res.problems.join('\n')}`)
    }
    assert.equal(readFileSync(f.guideOut, 'utf8'), 'old guide')
    for (const [path, bytes] of saved) writeFileSync(path, bytes)
    writeFileSync(f.chapter(ninth), savedSource)
    rmSync(f.translation('11-extra.md'), { force: true })
  }
  assert.equal(f.build().ok, true)
})

test('the six translation regressions stop dry run, write and check before either output changes', (t) => {
  const f = guideFixture(t)
  const { chapters } = guideData(readFileSync(DEFAULT_GUIDE_OUT, 'utf8'))
  const names = readdirSync(f.translation('')).filter((name) => name.endsWith('.md'))
  const hashes = {}
  for (const name of names) {
    const chapter = chapters.find((c) => name.startsWith(c.number))
    if (chapter) {
      for (const [path, text] of [[f.chapter(name), chapter.markdown], [f.translation(name), chapter.markdownZh]]) {
        const examples = text.match(/^```text\n[\s\S]*?^```$|^\*\*.*\/architect.*$/gm) ?? []
        writeFileSync(path, [readFileSync(path, 'utf8'), ...examples, ''].join('\n\n'))
      }
    }
    hashes[name] = sha256Normalized(readFileSync(f.chapter(name), 'utf8'))
  }
  writeFileSync(f.translation(SOURCE_HASHES), JSON.stringify(hashes))
  const baseline = f.build({ dryRun: true })
  assert.equal(baseline.ok, true, baseline.problems?.join('\n'))
  writeFileSync(f.guideOut, 'old guide')
  mkdirSync(f.outDir)
  writeFileSync(join(f.outDir, 'existing.md'), 'keep')

  for (const [number, pattern, replacement, expected] of [
    ['01', /\/add-plugin pstack/, '/add-plugin', /command/],
    ['02', /先用 \/architect/, '先用', /missing \[\/architect\]/],
    ['02', /^继续$/m, '', /empty/],
    ['04', /packages\//, 'services/', /missing \[packages\//],
    ['07', /^完成标准是旧调用方.*\n/m, '', /lines/],
    ['10', /^\/interrogate .+$/m, chapters[10].markdown.match(/^\/interrogate .+$/m)[0], /not translated/],
  ]) {
    const file = names.find((name) => name.startsWith(number))
    const path = f.translation(file)
    const original = readFileSync(path, 'utf8')
    const broken = original.replace(pattern, replacement)
    assert.notEqual(broken, original, String(pattern))
    writeFileSync(path, broken)
    for (const mode of [{ dryRun: true }, {}, { check: true }]) {
      const res = f.build(mode)
      assert.equal(res.code, 'validation_failed', String(pattern))
      assert.ok(res.problems.some((p) => p.includes(file) && expected.test(p)), res.problems.join('\n'))
      assert.equal(readFileSync(f.guideOut, 'utf8'), 'old guide')
      assert.deepEqual(readdirSync(f.outDir), ['existing.md'])
      assert.equal(readFileSync(join(f.outDir, 'existing.md'), 'utf8'), 'keep')
    }
    writeFileSync(path, original)
  }
})

test('the merged tree rejects a new, removed or renamed skill before writing either output', (t) => {
  const f = guideFixture(t)
  const dir = join(f.source, 'pstack', 'skills')
  const original = join(dir, 'how', 'SKILL.md')
  const extra = join(dir, 'new-skill', 'SKILL.md')
  mkdirSync(dirname(extra))
  writeFileSync(extra, '# New skill\n')
  const reject = (...errors) => {
    const result = f.build()
    assert.equal(result.code, 'validation_failed')
    for (const label of ['Quick Start', 'Visual Guide']) {
      for (const error of errors) assert.ok(result.problems.includes(label + ' ' + error), result.problems.join('\n'))
    }
    assert.equal(existsSync(f.guideOut), false)
    assert.equal(existsSync(f.outDir), false)
  }
  reject('missing: new-skill')
  rmSync(original)
  reject('missing: new-skill', 'orphan: how')
  rmSync(extra)
  reject('orphan: how')
})

test('catalog validation names duplicate, misplaced, malformed and untranslated entries', () => {
  const data = guideData(readFileSync(DEFAULT_GUIDE_OUT, 'utf8'))
  const regular = structuredClone(skillGroups)
  const rules = structuredClone(principleGroups)
  regular[0].items.push({ ...regular[0].items[0], en: ' ' })
  regular[1].id = 'unknown'
  regular[1].items[0].zh = ''
  regular[1].items[1].keywords = ['sharpen']
  rules[0].items[0].name = 'laziness-protocol'
  data.skills.push(data.skills[0])
  data.skills[1].name = '$poteto-help'
  data.principles[1].group = 'invalid'
  data.skills.find(({ name }) => name === '/deslop').zh = ''
  const problems = catalogProblems(data, { regular, rules }).join('\n')
  for (const pattern of [
    /Quick Start duplicate: poteto-mode/, /bilingual scenario: poteto-mode/, /bilingual scenario: in-your-own-words/, /bilingual search aliases: sharpen/,
    /Invalid Quick Start group unknown: in-your-own-words/, /Invalid Quick Start command in core: laziness-protocol/,
    /Invalid guide skill: \/deslop/, /Visual Guide duplicate: poteto-mode/, /Invalid guide skill: \$poteto-help/, /Invalid guide principle: invalid\/foundational-thinking/,
  ]) assert.match(problems, pattern)
})

test('the committed guide matches its template, its translations, the built-in prompts, and the pinned upstream', () => {
  const committed = readFileSync(join(ROOT, 'guide', 'index.html'), 'utf8')
  const data = guideData(committed)
  assert.ok(renderTemplate(readFileSync(TEMPLATE_PATH, 'utf8'), data) === committed, 'guide/index.html is stale, run scripts/build-tree.mjs')
  assert.ok(Buffer.byteLength(committed) < 380_000)
  const translations = join(ROOT, 'guide', TRANSLATIONS_DIR)
  for (const { file, markdownZh } of data.chapters) assert.ok(readFileSync(join(translations, file), 'utf8') === markdownZh, `${file} is stale in guide/index.html, run scripts/build-tree.mjs`)
  assert.deepEqual(JSON.parse(readFileSync(join(translations, SOURCE_HASHES), 'utf8')), Object.fromEntries(data.chapters.map(({ file, markdown }) => [file, sha256Normalized(markdown)])))
  assert.deepEqual(data.builtinPrompts, BUILTIN_PROMPTS)
  assert.deepEqual([data.skills.length, data.playbooks.length, data.principles.length], [40, 22, 24])
  assert.deepEqual(catalogProblems(data), [])
  const pinned = readPinnedVersion()
  assert.deepEqual([data.version, data.commit], [pinned.version, pinned.commit])
  assert.equal(existsSync(join(ROOT, 'guide', 'generated')), false)
})

test('the build and sync commands regenerate the guide, and --check names a stale one', (t) => {
  const fixture = createFixture()
  t.after(() => rmSync(fixture.base, { recursive: true, force: true }))
  const repo = join(fixture.base, 'repo')
  for (const path of ['scripts', 'ui/catalog.mjs', 'adapter', 'local-skills', 'guide/template.html', 'bundle-sources.mjs', 'orca-plugin.json', 'LICENSE', 'NOTICE.md']) {
    cpSync(join(ROOT, path), join(repo, path), { recursive: true })
  }
  writeTranslations(fixture.source, join(repo, 'guide'))
  const script = join(repo, 'scripts', 'build-tree.mjs')
  let source = readFileSync(script, 'utf8')
  for (const [rel, hash] of Object.entries(UPSTREAM_ANCHORS)) source = source.replace(hash, fixture.anchors[rel])
  writeFileSync(script, source)

  const sync = () => runNode(join(repo, 'scripts', 'sync-upstream.mjs'), ['--source', fixture.source, '--no-fetch', '--skip-tests', '--json'])
  const nested = join('pstack-autopilot', 'references', 'details.md')
  const sourceNote = join(repo, 'local-skills', nested)
  mkdirSync(dirname(sourceNote), { recursive: true })
  writeFileSync(sourceNote, 'one\r\ntwo\r\n')
  const synced = sync()
  assert.equal(synced.status, 0, synced.stdout)
  assert.equal(readFileSync(join(repo, 'tree', 'skills', nested), 'utf8'), 'one\ntwo\n')
  const index = join(repo, 'guide', 'index.html')
  const local = join('pstack-autopilot', 'SKILL.md')
  assert.equal(existsSync(join(fixture.source, 'pstack', 'skills', local)), false)
  const bundled = join(repo, 'tree', 'skills', local)
  assert.deepEqual(readFileSync(bundled), readFileSync(join(repo, 'local-skills', local)))
  const good = readFileSync(index)
  assert.equal(runNode(script, [fixture.source, '--check']).status, 0)

  writeFileSync(index, 'stale')
  const checked = runNode(script, [fixture.source, '--check'])
  assert.equal(checked.status, 1)
  assert.equal(checked.stderr, 'guide/index.html\nguide/ is out of date. Run scripts/build-tree.mjs and commit the result.\n')
  assert.equal(sync().status, 0)
  assert.ok(readFileSync(index).equals(good))
  assert.deepEqual(readFileSync(bundled), readFileSync(join(repo, 'local-skills', local)))

  rmSync(join(repo, 'guide', 'template.html'))
  const failed = sync()
  assert.equal(failed.status, 1)
  assert.match(JSON.parse(failed.stdout).error, /Missing guide template/)
  assert.ok(readFileSync(index).equals(good))
})

test('REPLACE drift and stale or duplicate transform matches block writes', (t) => {
  const { base, source, anchors } = createFixture()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const outDir = join(base, 'blocked')
  const build = () => buildTree({ source, outDir, anchors })
  for (const rel of ['cursor-team-kit/skills/deslop/SKILL.md', 'pstack/skills/poteto-mode/playbooks/authoring-a-skill.md']) {
    const path = join(source, rel)
    const original = readFileSync(path)
    writeFileSync(path, original + '\nChanged upstream requirements\n')
    assert.ok(build().problems.some(p => p.includes('Upstream anchor drifted: ' + rel)))
    writeFileSync(path, original)
  }
  const rel = 'pstack/skills/poteto-mode/playbooks/bug-fix.md'
  const path = join(source, rel)
  const original = readFileSync(path, 'utf8')
  for (const text of [original.replace("with Cursor's `/loop` command", ''), original + "\nwith Cursor's `/loop` command"]) {
    writeFileSync(path, text)
    const result = buildTree({ source, outDir, anchors: { ...anchors, [rel]: sha256Normalized(text) } })
    assert.ok(result.problems.some(p => p.includes('bug-fix.md: expected exactly one hit')))
  }
  rmSync(path)
  assert.ok(build().problems.some(p => p.includes('Missing transform source')))
  assert.equal(existsSync(outDir), false)
})
