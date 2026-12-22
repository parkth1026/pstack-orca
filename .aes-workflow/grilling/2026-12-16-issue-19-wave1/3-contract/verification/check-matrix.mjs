import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n').trimEnd()
const matrix = read('../../2-prototype/behavior.md')
const contract = read('../contract.md')
const digest = createHash('sha256').update(matrix).digest('hex')
assert.equal(digest, '268ff537df64e305773dd781b5ce301f51b02eafe3865bb9bf534b46ca195415', 'Confirmed matrix changed')

const ids = []
for (const line of matrix.split('\n')) {
  const id = line.match(/^\| ([GHTRS]\d+)\b/)?.[1]
  if (!id) continue
  const cells = line.split('|').slice(1, -1).map(cell => cell.trim())
  assert.equal(cells.length, id.startsWith('S') ? 4 : 6, id)
  assert.ok(cells.every(Boolean), id)
  ids.push(id)
}

const groups = [
  'G1 G2 G6 S09 S10 S11 S12 S13 S19 S20',
  'G3 G4 G5 S14 S15 S16 S18 S21',
  'H1 H2 H3 H4 T1 T2 T3 R1 S01 S02 S03 S04 S05 S06 S07 S08 S17 S22',
]
const expected = groups.flatMap(group => group.split(' '))
assert.equal(new Set(expected).size, expected.length)
assert.deepEqual(ids.sort(), expected.sort())
const checks = [...contract.matchAll(/^- (AC-\d+): .+\n  - Verify: (.+)$/gm)]
assert.equal(checks.length, groups.length)
for (const [index, [, name, verify]] of checks.entries()) {
  assert.equal(name, 'AC-00' + (index + 1))
  assert.deepEqual(verify.match(/\b[GHTRS]\d+\b/g), groups[index].split(' '), name)
}
console.log('Confirmed matrix and contract coverage OK: 14 checks, 22 cases, 3 groups. No product execution.')
