import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { quickStartIndex } from './catalog.mjs'
import { composeCommand } from './command.mjs'

const { screenshots } = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url)))

test('dark English screenshot captions match the public alt text without counts or versions', () => {
  for (const { path, theme, alt, caption } of screenshots) {
    assert.equal(theme, 'dark', path)
    assert.equal(alt, caption, path)
    assert.ok(alt.trim() && alt.length <= 120, path)
    assert.doesNotMatch(alt, /\p{Nd}|\p{Script=Han}/u, path)
  }
})

test('Quick Start shows the top bug fix result and its complete prompt', () => {
  assert.equal(screenshots[0].path, 'images/quickstart-dark.png')
  const { groups } = quickStartIndex('fix a bug', 'en', '/')
  const results = groups.flatMap(group => group.items)
  assert.deepEqual(results.map(item => item.title), ['Fix a bug', '/tdd'])
  assert.equal(composeCommand(results[0].code, ['duplicate notifications after a retry']),
    '/poteto-mode Fix duplicate notifications after a retry. Reproduce it first, use /tdd if a local test fits, and show before and after output.')
})

test('the handoff uses the same command as the English Quick Start catalog', () => {
  assert.equal(screenshots[1].path, 'images/templates-dark.png')
  const { groups } = quickStartIndex('pstack-autopilot', 'en', '/')
  const skill = groups.flatMap(group => group.items).find(item => item.title === '/pstack-autopilot')
  assert.equal(composeCommand(skill.code, ['Start from main']), '/pstack-autopilot Start from main')
})
