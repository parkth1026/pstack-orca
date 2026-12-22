import './check-matrix.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const files = {
  "behavior-v2.md": "34dac4b791f28391d72ce00f437f4a1d17852d3750c01f8854c31aec05ff3fb3"
}
const read = name => readFileSync(new URL('../../2-prototype/' + name, import.meta.url), 'utf8')
  .replaceAll('\r\n', '\n').trimEnd()
for (const [name, expected] of Object.entries(files)) {
  assert.equal(createHash('sha256').update(read(name)).digest('hex'), expected, name)
}

const rows = read('behavior-v2.md').split('\n').filter(line => /^\| [GHTRS]\d+\b/.test(line))
const ids = rows.map(line => {
  const cells = line.split('|').slice(1, -1).map(cell => cell.trim())
  const id = cells[0].split(' ')[0]
  assert.equal(cells.length, id.startsWith('S') ? 4 : 6, id)
  assert.ok(cells.every(Boolean), id)
  return id
})
const contract = readFileSync(new URL('../contract.md', import.meta.url), 'utf8')
const expected = [...contract.matchAll(/^  - Verify: (.+)$/gm)].flatMap(([, line]) => line.match(/\b[GHTRS]\d+\b/g) ?? [])
assert.deepEqual(ids.sort(), expected.sort())
assert.match(contract, /#13 第三版/)
assert.match(contract, /\(\.\.\/2-prototype\/behavior-v2\.md\)/)
console.log('Issue 19 v2: 14 checks and 22 cases match the three contract groups. Document checks only.')
