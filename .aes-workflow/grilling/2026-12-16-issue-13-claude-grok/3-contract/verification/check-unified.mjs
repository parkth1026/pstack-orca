import './check-discovery.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const files = {
  "behavior-v3.md": "2b32ade9f4767cacada2014d6b8c0ec96991e5fa10429b53300c9dc7a472f6f5",
  "diagram-v3.html": "022164b7081692925a36071c532db1adb4fd761a7eddecc61307e1c2afd51b18",
  "api-mock.md": "d98013a66b6de8cbe2d100d11f7b28c7f880d7ecf8f202c4745b355b1f39f82b",
  "example-run.md": "499f174a8f815760344a3acf67cb495f1043f57bf22fff87d591af20ff4fcf12",
  "behavior.md": "e81c48b88aa44dbd861d4f2492912d3f6bada3fdb96e6cea74ff01fef435e43d",
  "diagram.html": "4ce13266805824a2c9959b72a8f01aacf60f29929c50bd7a81eac3bedbc0713d",
  "mock.html": "a896b9e185cc7ce15eeff255be275a0bde563ef74701057a69bc52937df64c80"
}
const read = name => readFileSync(new URL('../../2-prototype/' + name, import.meta.url), 'utf8')
  .replaceAll('\r\n', '\n').trimEnd()
for (const [name, expected] of Object.entries(files)) {
  assert.equal(createHash('sha256').update(read(name)).digest('hex'), expected, name)
}

const rows = read('behavior-v3.md').split('\n').filter(line => /^\| [CMI]\d+\b/.test(line))
const ids = rows.map(line => {
  const cells = line.split('|').slice(1, -1).map(cell => cell.trim())
  const id = cells[0].split(' ')[0]
  assert.equal(cells.length, 2, id)
  assert.ok(cells.every(Boolean), id)
  return id
})
assert.deepEqual(ids, 'C1 C2 C3 C4 C5 C6 M1 M2 M3 M4 M5 M6 I1 I2 I3 I4 I5'.split(' '))
console.log('Issue 13 v3: 6 launch, 6 model and 5 installation cases. Document checks only.')
