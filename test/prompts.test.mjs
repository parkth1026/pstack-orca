import assert from 'node:assert/strict'
import test from 'node:test'
import { BUILTIN_PROMPTS } from '../scripts/prompts.mjs'

test('25 unique bilingual prompts belong to the five workbench filters', () => {
  assert.equal(BUILTIN_PROMPTS.length, 25)
  assert.equal(new Set(BUILTIN_PROMPTS.map((p) => p.id)).size, 25)
  assert.deepEqual([...new Set(BUILTIN_PROMPTS.map((p) => p.category))].sort(), ['daily', 'design', 'hands-off', 'understand', 'verify'])
  for (const p of BUILTIN_PROMPTS) {
    for (const lang of ['zh', 'en']) {
      for (const key of ['title', 'when', 'template']) assert.ok(p[lang][key].trim(), `${p.id} ${lang} ${key}`)
    }
  }
})

test('the overnight template names the workflow poteto-mode routes it to and keeps its exit rules', () => {
  const overnight = BUILTIN_PROMPTS.find((p) => p.id === 'overnight-task')
  assert.equal(overnight.skill, '/poteto-mode · figure-it-out')
  for (const lang of ['zh', 'en']) {
    assert.match(overnight[lang].when, /figure-it-out/)
    for (const rule of [/done means/, /decision log/, /stuck/, /stop and write up why/]) assert.match(overnight[lang].template, rule)
  }
})

test('the single-task prompt and four-line Bot instructions work in both languages', () => {
  const task = BUILTIN_PROMPTS.find((p) => p.id === 'pstack-autopilot')
  const bot = BUILTIN_PROMPTS.find((p) => p.id === 'project-bot-soul')
  for (const lang of ['zh', 'en']) {
    assert.match(task[lang].template, /^\/pstack-autopilot .*<[^>]+>/)
    const lines = bot[lang].template.split('\n')
    assert.equal(lines.length, 4)
    assert.match(lines[1], /<repo>.*<branch>/)
    assert.match(lines[3], /`pstack-autopilot`/)
    assert.doesNotMatch(bot[lang].template, /workflow-interview|bot-secretary/i)
  }
})
