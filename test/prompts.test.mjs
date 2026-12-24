import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  BUILTIN_PROMPTS,
  deletePrompt,
  extractPlaceholders,
  fillTemplate,
  listPrompts,
  resetPrompts,
  resolvePromptsPath,
  savePrompt,
  togglePinPrompt,
} from '../scripts/prompts.mjs'

function makeTempHome(t) {
  const home = mkdtempSync(join(tmpdir(), 'pstack-prompts-test-'))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 4 }))
  return home
}

test('extractPlaceholders and fillTemplate parse unique ordered placeholders and preserve blanks', () => {
  const tpl = '/poteto-mode <目标> in <base> with <目标> and <检查>'
  assert.deepEqual(extractPlaceholders(tpl), ['目标', 'base', '检查'])
  assert.equal(
    fillTemplate(tpl, { 目标: '迁移路由', base: 'main', 检查: '   ' }),
    '/poteto-mode 迁移路由 in main with 迁移路由 and <检查>',
  )
})

test('listPrompts serves bilingual builtins without writing disk until mutated', (t) => {
  const home = makeTempHome(t)
  const zh = listPrompts({ home, explicitHome: true, lang: 'zh' })
  const en = listPrompts({ home, explicitHome: true, lang: 'en' })
  assert.equal(zh.ok, true)
  assert.equal(zh.items.length, BUILTIN_PROMPTS.length)
  assert.equal(zh.customCount, 0)
  assert.equal(zh.overrideCount, 0)
  assert.notEqual(zh.items[0].title, en.items[0].title)
  assert.ok(zh.items.some((p) => p.id === 'overnight-task' && p.stage === 'L3'))
})

test('savePrompt, togglePinPrompt, deletePrompt, and resetPrompts persist cleanly and preserve custom items', (t) => {
  const home = makeTempHome(t)

  const created = savePrompt({
    home,
    explicitHome: true,
    lang: 'zh',
    item: {
      title: '我的回归检查',
      category: 'custom',
      when: '发版前快速自查',
      example: '/poteto-mode 跑通发版检查',
      template: '/poteto-mode 检查 <模块> 并运行 <命令>',
      skill: '/poteto-mode',
    },
  })
  assert.equal(created.ok, true)
  assert.equal(created.customCount, 1)
  const customId = created.savedId
  const foundCustom = created.items.find((i) => i.id === customId)
  assert.deepEqual(foundCustom.placeholders, ['模块', '命令'])

  const editedBuiltin = savePrompt({
    home,
    explicitHome: true,
    lang: 'zh',
    item: {
      id: 'bug-fix',
      title: '团队修 Bug 模板',
      category: 'daily',
      when: '先复现再修',
      example: '/poteto-mode bug',
      template: '/poteto-mode <现象> repro first',
      skill: '/poteto-mode · Bug fix',
    },
  })
  assert.equal(editedBuiltin.ok, true)
  assert.equal(editedBuiltin.overrideCount, 1)
  assert.equal(editedBuiltin.items.find((i) => i.id === 'bug-fix').customized, true)

  const pinned = togglePinPrompt({ home, explicitHome: true, id: customId, lang: 'zh' })
  assert.equal(pinned.items[0].id, customId)
  assert.equal(pinned.items[0].pinned, true)

  const deletedBuiltin = deletePrompt({ home, explicitHome: true, id: 'tdd', lang: 'zh' })
  assert.equal(deletedBuiltin.items.some((i) => i.id === 'tdd'), false)

  const resetAllBuiltins = resetPrompts({ home, explicitHome: true, lang: 'zh' })
  assert.equal(resetAllBuiltins.overrideCount, 0)
  assert.equal(resetAllBuiltins.items.some((i) => i.id === 'tdd'), true)
  assert.equal(resetAllBuiltins.items.find((i) => i.id === 'bug-fix').customized, false)
  assert.equal(resetAllBuiltins.customCount, 1)

  const deletedCustom = deletePrompt({ home, explicitHome: true, id: customId, lang: 'zh' })
  assert.equal(deletedCustom.customCount, 0)
  const raw = JSON.parse(readFileSync(resolvePromptsPath(home, true), 'utf8'))
  assert.equal(raw.version, 1)
})

test('savePrompt rejects invalid payloads and readPromptsStore surfaces malformed JSON', (t) => {
  const home = makeTempHome(t)
  assert.equal(savePrompt({ home, explicitHome: true, item: { title: '', template: 'x' } }).code, 'invalid_config')
  assert.equal(savePrompt({ home, explicitHome: true, item: { title: 'x', template: 'y', category: 'bogus' } }).code, 'invalid_config')

  const valid = savePrompt({ home, explicitHome: true, item: { title: 'ok', template: 'ok' } })
  assert.equal(valid.ok, true)
  writeFileSync(resolvePromptsPath(home, true), '{bad json', 'utf8')
  const broken = listPrompts({ home, explicitHome: true })
  assert.equal(broken.ok, false)
  assert.equal(broken.code, 'invalid_config')
})

test('an invalid hand-edited entry is reported and survives later mutations on disk', (t) => {
  const home = makeTempHome(t)
  assert.equal(savePrompt({ home, explicitHome: true, item: { title: 'ok', template: 'ok' } }).ok, true)
  const path = resolvePromptsPath(home, true)
  const invalidStores = [
    { custom: [{ id: 'mine', title: 'mine', category: 'work', template: 'keep me' }] },
    { custom: [{ title: 'no id', template: 'keep me' }] },
    { custom: { mine: { title: 'mine', template: 'keep me' } } },
    { overrides: { tdd: { template: 42 } } },
  ]
  for (const store of invalidStores) {
    const raw = JSON.stringify({ version: 1, ...store })
    writeFileSync(path, raw, 'utf8')
    const listed = listPrompts({ home, explicitHome: true })
    assert.equal(listed.code, 'invalid_config', raw)
    assert.match(listed.message, /prompts\.json (custom|overrides)/)
    assert.equal(togglePinPrompt({ home, explicitHome: true, id: 'tdd' }).code, 'invalid_config')
    assert.equal(readFileSync(path, 'utf8'), raw)
  }

  writeFileSync(path, JSON.stringify({ version: 1, overrides: { 'retired-builtin': { template: 'keep me' } } }), 'utf8')
  assert.equal(togglePinPrompt({ home, explicitHome: true, id: 'tdd' }).ok, true)
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).overrides['retired-builtin'].template, 'keep me')
})
