import './check-unified.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

function read(path, expected) {
  const body = readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n').trimEnd()
  if (expected) assert.equal(createHash('sha256').update(body).digest('hex'), expected, path)
  return body
}
const table = read('../../2-prototype/behavior-v3.md', 'ccae1d700206efa3bbd0cbd2328f24a419f1272967b9e63f0b23b2549264c1f0')
read('../../2-prototype/installation-v4.md', '8c2a8c0a4601ed2c2db4f0aecd88a81f68716b16fcc27825feddee1681fd749d')
const groups = name => [...read(name).matchAll(/^- (AC-\d+): .+\n  - Verify: (.+)$/gm)]
  .map(([, id, line]) => [id, line.match(/\b[GHTRS]\d+\b/g)])
const current = groups('../contract-v3.md')
assert.deepEqual(current, groups('../contract.md'))
const ids = table.split('\n').filter(row => /^\| [GHTRS]\d+\b/.test(row)).map(row => {
  const cells = row.split('|').slice(1, -1).map(cell => cell.trim())
  const id = cells[0].split(' ')[0]
  assert.equal(cells.length, id.startsWith('S') ? 4 : 6, id)
  assert.ok(cells.every(Boolean), id)
  return id
})
assert.deepEqual(ids.sort(), current.flatMap(([, group]) => group).sort())
console.log('Issue 19 v3 + issue 13 v4: confirmed snapshots, 14 checks, 22 cases, 3 groups. Documents only.')
