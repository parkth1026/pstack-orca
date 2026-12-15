import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const example = new URL('../examples/notification-retry/', import.meta.url)
const cases = [
  ['current', 1, 'FAIL  total=4  alice/order-7=[1,2]  others=true'],
  ['overwrite', 1, 'FAIL  total=3  alice/order-7=[2]  others=true'],
  ['keepFirst', 0, 'PASS  total=3  alice/order-7=[1]  others=true'],
]

function run(cwd, exitCode, ...args) {
  const result = spawnSync(process.execPath, ['repro.mjs', ...args], { cwd, encoding: 'utf8', windowsHide: true })
  assert.ifError(result.error)
  assert.equal(result.status, exitCode, result.stderr || result.stdout)
  assert.equal(result.stderr, '')
  return result.stdout.trim().replaceAll('\r\n', '\n')
}

test('the offline comparison matches three independent runs of the retry check', t => {
  const lines = []
  for (const [name, exitCode, output] of cases) {
    const dir = mkdtempSync(join(tmpdir(), 'pstack retry '))
    t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }))
    cpSync(example, dir, { recursive: true })
    if (name !== 'current') {
      writeFileSync(join(dir, 'notify.mjs'), `export { ${name} as sendOnce } from './solutions.mjs'\n`)
    }
    assert.equal(run(dir, exitCode), output, name)
    lines.push(`${name}  ${output}`)
  }
  assert.equal(run(example, 0, '--compare'), lines.join('\n'))
})

for (const file of ['README.md', 'README.zh-CN.md']) {
  test(`${file} links to the runnable example and gives matching results`, () => {
    const page = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
    assert.ok(page.includes('](./examples/notification-retry/)'))
    assert.ok(page.includes('node repro.mjs --compare'))
    for (const [, exitCode, output] of cases) {
      assert.ok(page.includes(`| \`${output}\` | ${exitCode} |`), output)
    }
  })
}
