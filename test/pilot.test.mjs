import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { buildTree, validate } from '../scripts/build-tree.mjs'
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
    assert.match(validate(files, { upstreamSkillMarkdown: addition }).join('\n'), expected)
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
  const { base, source, anchors } = createFixture()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const path = join(source, 'pstack', babysit)
  const original = existsSync(path) ? readFileSync(path, 'utf8') : '### Babysit\n'
  const clean = buildTree({ source, outDir: join(base, 'clean'), anchors, dryRun: true })
  assert.equal(clean.ok, true, clean.problems?.join('\n'))
  for (const [index, [line, expected]] of mutations.entries()) {
    await t.test(line, () => {
      const outDir = join(base, 'blocked-' + index)
      writeFileSync(path, original + '\n' + line + '\n')
      const result = buildTree({ source, outDir, anchors })
      assert.equal(result.code, 'validation_failed')
      assert.match(result.problems.join('\n'), expected)
      assert.equal(existsSync(outDir), false)
    })
  }
})

test('guide links keep their titles when the build rewrites their destinations', t => {
  const { base, source, anchors } = createFixture()
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const outDir = join(base, 'tree')
  writeFileSync(join(source, 'pstack/docs/guide/titled.md'), '[mode](../../skills/poteto-mode/SKILL.md "Start here")')
  const result = buildTree({ source, outDir, anchors })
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
