import assert from 'node:assert/strict'
import test from 'node:test'
import { BUILTIN_PROMPTS } from '../scripts/prompts.mjs'

test('23 unique bilingual prompts belong to the five workbench filters', () => {
  assert.equal(BUILTIN_PROMPTS.length, 23)
  assert.equal(new Set(BUILTIN_PROMPTS.map((p) => p.id)).size, 23)
  assert.deepEqual([...new Set(BUILTIN_PROMPTS.map((p) => p.category))].sort(), ['daily', 'design', 'hands-off', 'understand', 'verify'])
  for (const p of BUILTIN_PROMPTS) {
    for (const lang of ['zh', 'en']) {
      for (const key of ['title', 'when', 'template']) assert.ok(p[lang][key].trim(), `${p.id} ${lang} ${key}`)
    }
  }
})
