import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { sha256Normalized } from '../scripts/upstream.mjs'
import { buildTree, render, validate } from '../scripts/build-tree.mjs'
import { BUILTIN_PROMPTS } from '../scripts/prompts.mjs'
import { quickStartIndex } from '../ui/catalog.mjs'
import { createFixture } from './build-fixture.mjs'

const files = new Map(readdirSync('tree', { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => {
    const path = join(entry.parentPath, entry.name)
    return [path.slice('tree/'.length).replaceAll('\\', '/'), readFileSync(path)]
  }))

const shipping = 'skills/poteto-mode/playbooks/shipping.md'
const change = (path, edit) => new Map(files).set(path, Buffer.from(edit(files.get(path).toString())))

test('the committed tree clears all post-compile checks', () => {
  assert.deepEqual(validate(files), [])
})

const skills = [...files.keys()].filter(path => /^skills\/[^/]+\/SKILL\.md$/.test(path))
const principles = skills.filter(path => path.startsWith('skills/principle-')).length
const regular = skills.length - principles

test('cover alt text describes routing, blind review and the offline guide', () => {
  const { cover } = JSON.parse(readFileSync('orca-plugin.json', 'utf8'))
  assert.match(cover.alt, /Claude Code, Codex and Antigravity routing/)
  assert.match(cover.alt, /Bot autopilot with blind review/)
  assert.match(cover.alt, /Quick Start with an offline English and Chinese guide/)
  assert.doesNotMatch(cover.alt, /\d+\s+skills\b/i)
})

test('cover artwork counts match Quick Start, bundled playbooks and copy-ready templates', () => {
  const artwork = readFileSync('scripts/store-art.html', 'utf8').replace(/<[^>]+>/g, ' ')
  const counts = pattern => [...artwork.matchAll(pattern)].map(match => Number(match[1]))
  const playbooks = [...files.keys()].filter(path => /^skills\/poteto-mode\/playbooks\/[^/]+\.md$/.test(path))
  assert.deepEqual(counts(/(\d+)\s+entries in the sidebar/g), [quickStartIndex('', 'en', '/').counts.all])
  assert.deepEqual(counts(/(\d+)\s+Playbooks/g), [playbooks.length])
  assert.deepEqual(counts(/(\d+)\s+Copy-ready templates/g), [BUILTIN_PROMPTS.length])
  assert.doesNotMatch(artwork, /\d+\s+skills\b/i)
})

for (const [path, totals, groups] of [
  ['README.md', 1, 1],
  ['README.zh-CN.md', 1, 1],
  ['docs/reference.md', 0, 2],
  ['docs/reference.zh-CN.md', 0, 2],
  ['docs/release-checklist.md', 1, 0],
  ['NOTICE.md', 1, 0],
  ['AGENTS.md', 1, 0],
  ['CHANGELOG.md', 0, 1],
]) {
  test('skill counts match the bundle in ' + path, () => {
    const doc = readFileSync(path, 'utf8')
    const text = path === 'CHANGELOG.md' ? doc.split(/^## (?!Unreleased)/m)[0] : doc
    const counts = pattern => [...text.matchAll(pattern)].map(match => Number(match[1]))
    assert.deepEqual(counts(/(\d+) (?:Markdown skill entries|个 Markdown 技能入口|skills, zero legacy)/g), Array(totals).fill(skills.length))
    assert.deepEqual(counts(/(\d+) (?:skills (?:and|\()|个普通技能)/g), Array(groups).fill(regular))
    const principleCounts = counts(/(\d+) (?:(?:callable )?principles|(?:条 )?`principle-\*`|条(?:可手动调用的工程)?原则)/g)
    assert.deepEqual(principleCounts, Array(groups).fill(principles))
  })
}

for (const [name, addition, expected] of [
  ['unmapped tool', 'Call `Canvas` and `update_state`.', /unmapped/i],
  ['new Task field', 'Pass `new_field: true` to `Task`.', /Task/],
  ['mandatory Bugbot', 'Require Bugbot approval before merge.', /Bugbot/],
  ['unbundled control', 'Verify with `control-mobile`.', /control-mobile/],
]) {
  test('reject upstream mutation: ' + name, () => {
    assert.match(validate(change('skills/how/SKILL.md', text => text + '\n' + addition)).join('\n'), expected)
  })
}

test('reject shipping author self-signoff', () => {
  const changed = change(shipping, text => text.replace(
    'Only a verdict from an agent that did not write the code counts', 'The author can sign off their own code'))
  assert.notDeepEqual(changed.get(shipping), files.get(shipping))
  assert.match(validate(changed).join('\n'), /shipping.*independent/i)
})

const babysit = 'skills/poteto-mode/playbooks/babysit.md'
const mutations = [
  ['Require Bugbot approval before merge.', /Bugbot/],
  ['Do not merge until Bugbot passes.', /Bugbot/],
  ['Bugbot is a required check.', /Bugbot/],
  ['Merging needs a clean Bugbot run.', /Bugbot/],
  ['Bugbot must be green before you land.', /Bugbot/],
  ['# Bugbot triage', /Bugbot/],
  ['[see](./missing.md#x)', /Dangling relative link.*babysit.*missing/],
  ['[x](./nope.md "t")', /Dangling relative link.*babysit.*nope/],
]

for (const [line, expected] of mutations) {
  test('validate rejects ' + line, () => {
    assert.match(validate(change(babysit, text => text + '\n' + line)).join('\n'), expected)
  })
}

test('buildTree blocks unreviewed upstream changes before writing output', async t => {
  const { base, source, inputHashes } = createFixture()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const path = join(source, 'pstack', babysit)
  const original = existsSync(path) ? readFileSync(path, 'utf8') : '### Babysit\n'
  const clean = buildTree({ source, outDir: join(base, 'clean'), inputHashes, dryRun: true })
  assert.equal(clean.ok, true, clean.problems?.join('\n'))
  for (const [index, [line, expected]] of mutations.entries()) {
    await t.test(line, () => {
      const outDir = join(base, 'blocked-' + index)
      writeFileSync(path, original + '\n' + line + '\n')
      const result = buildTree({ source, outDir, inputHashes })
      assert.equal(result.code, 'validation_failed')
      assert.match(result.problems.join('\n'), expected)
      assert.equal(existsSync(outDir), false)
    })
  }
})

const brokenAdapter = readFileSync('adapter/orca.md', 'utf8').replace('../control-ui/SKILL.md', '../gone/SKILL.md')
const danglingAdapterLink = 'Dangling relative link in tree/skills/poteto-mode/orca.md: ../gone/SKILL.md -> skills/gone/SKILL.md'

test('validate rejects a dangling adapter link', () => {
  const problems = validate(change('skills/poteto-mode/orca.md', () => brokenAdapter))
  assert.deepEqual(problems, [danglingAdapterLink])
})

test('buildTree rejects a dangling adapter link before writing output', t => {
  const { base, source, inputHashes } = createFixture()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const adapterPath = join(base, 'orca.md')
  const outDir = join(base, 'tree')
  writeFileSync(adapterPath, brokenAdapter)
  const result = buildTree({ source, outDir, inputHashes, adapterPath })
  assert.equal(result.code, 'validation_failed')
  assert.deepEqual(result.problems, [danglingAdapterLink])
  assert.equal(existsSync(outDir), false)
})

test('guide links keep their titles when the build rewrites their destinations', t => {
  const { base, source, inputHashes } = createFixture()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const outDir = join(base, 'tree')
  const link = '[mode](../../skills/poteto-mode/SKILL.md "Start here")'
  const rel = 'pstack/docs/guide/titled.md'
  writeFileSync(join(source, rel), link)
  inputHashes[rel] = sha256Normalized(link)
  const result = buildTree({ source, outDir, inputHashes })
  assert.equal(result.ok, true, result.problems?.join('\n'))
  assert.equal(readFileSync(join(outDir, 'skills/poteto-help/references/guide/titled.md'), 'utf8'),
    '[mode](../../../poteto-mode/SKILL.md "Start here")')
})

test('help must lead with the exact adapter pointer even with ordinary links', () => {
  const path = 'skills/poteto-help/SKILL.md'
  const changed = change(path, text => text.replace(/^In Orca, read .*$/m, '[Orca adapter](../poteto-mode/orca.md)'))
  assert.match(validate(changed).join('\n'), /poteto-help.*ORCA_POINTER/)
})

test('validate folder names, required bundled targets and forbidden output independently', () => {
  const changed = change('skills/how/SKILL.md', text => text.replace('name: how', 'name: other'))
  assert.match(validate(changed).join('\n'), /how.*frontmatter/)
  for (const name of ['deslop', 'control-ui', 'control-cli']) {
    const missing = new Map(files)
    missing.delete('skills/' + name + '/SKILL.md')
    assert.ok(validate(missing).includes('Missing bundled target: ' + name))
  }
  for (const leak of ['git worktree remove --force', 'when installed', '~/.cursor/projects', '`Task`', 'claude-opus-5-5-high-fast']) {
    const bad = change('skills/poteto-mode/playbooks/feature.md', text => text + '\n' + leak)
    assert.match(validate(bad).join('\n'), /feature.md.*banned/, leak)
  }
})

const cursorDirectives = [
  'subagent_type: cloud', 'run_in_background: true', 'environment: "cloud"', 'cloud_base_branch',
  'SendToUser', 'AskQuestion', 'claude-opus-6-0-fast', 'git worktree remove --force',
  'worktree-audit.sh', 'Bug Bot', 'Cursor Automations', 'Cursor cloud agent',
  'Skipped in Orca', 'Custom Mode', 'Plan Mode',
]
const triage = files.get(babysit).toString().split('\n').find(line => line.includes('Triage Bugbot'))
const escalation = 'Never merge if that automated review has not approved the PR.'
const agentTools = 'Require Bugbot approval. Call `Task` and `Canvas`.'

test('Set C and D input changes stop before replacing either output', async t => {
  const { base, source, inputHashes } = createFixture()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const outDir = join(base, 'tree')
  const book = 'pstack/' + babysit
  const append = text => original => original + '\n' + text + '\n'
  const probes = [
    ['C1', 'pstack/agents/comment-sicko.md', text => text.replace('---\n', '---\nmodel: claude-opus-5-5\n') + agentTools],
    ['C2a', 'pstack/skills/poteto-mode/scripts/worktree-audit.sh', append('# changed')],
    ['C2b', 'pstack/skills/poteto-mode/scripts/watch-pr/cli.ts', append('// changed')],
    ['C2c', 'pstack/skills/statechart/scripts/run.ts', append('// changed')],
    ['C2d', 'pstack/skills/show-me-your-work/scripts/log.sh', append('# changed')],
    ['C3a', 'pstack/LICENSE', append('changed')],
    ['C3b', 'cursor-team-kit/LICENSE', append('changed')],
    ['C4a', 'pstack/plugin.json', () => '{"version":"9.9.9-mutated"}'],
    ['C4b', 'pstack/README.md', append('Require Bugbot approval.')],
    ['C5', 'cursor-team-kit/skills/deslop/references/extra.md', append(agentTools)],
    ['C6a', 'pstack/docs/guide/sub/extra.md', append(agentTools)],
    ['C6b', 'pstack/docs/guide/sub/notes.txt', append('notes')],
    ['C7', 'pstack/docs/guide/01-setup.md', append(agentTools)],
    ['D2', book, append(cursorDirectives.join('\n'))],
    ['D3a', book, text => text.replace(triage, '')],
    ['D3b', book, text => text.replace(triage, triage + '\n' + escalation)],
    ['removed', 'pstack/LICENSE', null],
    ['removed', 'pstack/README.md', null],
    ['removed', 'cursor-team-kit/skills/deslop/SKILL.md', null],
    ['malformed', 'pstack/plugin.json', () => '{'],
  ]
  assert.equal(buildTree({ source, outDir, inputHashes, dryRun: true }).ok, true)
  for (const [id, rel, edit] of probes) {
    await t.test(id + ' ' + rel, t => {
      const outDir = join(base, 'blocked-' + id + '-' + dirname(rel).replaceAll('/', '-'))
      const path = join(source, rel)
      const original = existsSync(path) ? readFileSync(path, 'utf8') : null
      t.after(() => original === null ? rmSync(path) : writeFileSync(path, original))
      mkdirSync(dirname(path), { recursive: true })
      if (edit) writeFileSync(path, edit(original ?? ''))
      else rmSync(path)
      if (id === 'D3a') {
        const how = join(source, 'pstack/skills/how/SKILL.md')
        const text = readFileSync(how, 'utf8')
        writeFileSync(how, append(triage)(text))
        t.after(() => writeFileSync(how, text))
      }
      const result = buildTree({ source, outDir, inputHashes })
      assert.equal(result.code, 'validation_failed')
      const review = 'git -C ' + source.replaceAll('\\', '/') + ' diff '
      assert.ok(result.problems.some(p => p.includes(review) && p.includes('..HEAD -- ' + rel)), result.problems.join('\n'))
      assert.equal(existsSync(outDir), false)
    })
  }
})

for (const [id, link, target = './nope.md'] of [
  ['D1a', String.raw`[x](./nope.md "a \"b\"")`],
  ['D1b', String.raw`[x](./nope.md 'a \'b\'')`],
  ['D1c', '[x]( ./nope.md)'],
  ['D1d', '[x]( ./nope.md "t")'],
  ['D1e', '[x](<./nope file.md>)', './nope file.md'],
  ['D1f', '[x][missing-ref]\n\n   [missing-ref]: ./nope.md'],
  ['D1g', '<a href="./nope.md">x</a>'],
  ['D1h', '[x](./nope(1).md)', './nope(1).md'],
  ['parenthesized title', String.raw`[x](./nope.md (a \) b))`],
]) {
  test(id + ' reports the complete missing link destination', () => {
    const problems = validate(change(babysit, text => text + '\n' + link))
    assert.ok(problems.some(p => p.includes('Dangling relative link') && p.includes(target + ' ->')), problems.join('\n'))
  })
}

test('D1h accepts balanced paths and ignores code examples', () => {
  const changed = change(babysit, text => [text, '[x](./ok(1).md)', '`[x](./missing.md)`',
    '~~~/example', '[x](./missing.md)', '~~~', '````md', '```', '[x](./missing.md)', '````'].join('\n'))
  changed.set('skills/poteto-mode/playbooks/ok(1).md', Buffer.from('ok'))
  assert.deepEqual(validate(changed), [])
})

test('D2 rejects each new host directive in a deferred playbook', () => {
  for (const directive of cursorDirectives) {
    const problems = validate(change(babysit, text => text + '\n' + directive))
    assert.ok(problems.some(p => p.includes(babysit)), directive)
  }
})

test('D3a reviewed Bugbot instructions cannot move between files', () => {
  const changed = change(babysit, text => text.replace(triage, ''))
  const how = 'skills/how/SKILL.md'
  changed.set(how, Buffer.from(files.get(how) + '\n' + triage))
  assert.match(validate(changed).join('\n'), /Bugbot/i)
})

test('D3b reviewed Bugbot instructions cannot acquire a mandatory continuation', () => {
  const changed = change(babysit, text => text.replace(triage, triage + '\n' + escalation))
  assert.match(validate(changed).join('\n'), /Bugbot/i)
})

test('C1 both copies of a role enforce the same output checks', () => {
  for (const path of ['agents/comment-sicko.md', 'skills/poteto-mode/comment-sicko.md']) {
    const changed = change(path, text => text.replace('---\n', '---\nmodel: forbidden\n') + agentTools + ' Use control-mobile.')
    const problems = validate(changed).join('\n')
    for (const term of ['model:', 'Task', 'Bugbot', 'Canvas', 'control-mobile']) assert.ok(problems.includes(term), problems)
  }
})

test('a reviewed input hash cannot bypass emitted Markdown checks', t => {
  const { base, source, inputHashes } = createFixture()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const outDir = join(base, 'tree')
  for (const [path, addition] of [
    ['pstack/agents/comment-sicko.md', agentTools],
    ['cursor-team-kit/skills/deslop/references/extra.md', 'Call Canvas.'],
    ['pstack/docs/guide/sub/extra.md', 'control-mobile'],
    ['pstack/' + babysit, 'SendToUser'],
  ]) {
    const file = join(source, path)
    mkdirSync(dirname(file), { recursive: true })
    const text = (existsSync(file) ? readFileSync(file, 'utf8') : '') + '\n' + addition
    writeFileSync(file, text)
    inputHashes[path] = sha256Normalized(text)
    const problems = validate(render({ source }).files)
    assert.ok(problems.some(p => p.includes(addition)), addition)
    const result = buildTree({ source, outDir, inputHashes })
    assert.equal(result.code, 'validation_failed')
    assert.deepEqual(result.problems, problems)
    assert.equal(existsSync(outDir), false)
  }
})
