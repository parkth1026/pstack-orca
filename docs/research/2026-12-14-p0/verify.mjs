import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { sample, hosts } = JSON.parse(readFileSync(new URL('./evidence.json', import.meta.url)))
const cwd = mkdtempSync(join(tmpdir(), 'pstack-notify-'))
const write = (name, source) => writeFileSync(join(cwd, name + '.mjs'), source)
function test(name, exit, expected) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [name + '.mjs'], {
    cwd, encoding: 'utf8', windowsHide: true, timeout: 5000,
  })
  assert.equal(status, exit, stderr || stdout)
  assert.equal(stdout.trim(), expected)
}

try {
  for (const [name, source] of Object.entries(sample)) write(name, source)
  test('repro', 1, 'alice/order-7=2 total=4 expected=1,3')
  for (const host of ['codex', 'claude', 'antigravity']) {
    const { sessions, fixed, lifecycle } = hosts[host]
    assert.equal(lifecycle.repeatChanges, 0)
    for (const key of Object.keys(lifecycle.removed)) {
      assert.equal(lifecycle.removed[key], 0)
      assert.equal(lifecycle.reloaded[key], key === 'skills' ? 61 : 2)
    }
    const steps = ['help', 'setup', 'inspect', 'fix', 'feature', 'review', 'again', 'again2', 'again3']
    if (host === 'antigravity') steps.push('fixRetry')
    for (const step of steps) {
      const { calls, entry, role } = sessions[step]
      const parent = calls.filter(c => c.who === 'parent')
      const child = calls.filter(c => c.who === 'child')
      const checked = key => c => c.check === key && c.native && c.success && c.releaseMatch
      const ran = (test, exit) => c => c.who === 'parent' && c.test === test && c.exit === exit && c.output
      assert(parent.some(checked(entry)))
      assert(!parent.some(c => c.write))
      if (step === 'inspect' || step === 'review') assert(parent.some(ran('repro', 1)))
      if (step.startsWith('again')) {
        assert(parent.some(ran('repro', 0)))
        assert(parent.some(ran('feature', 0)))
      }
      if (!['fix', 'fixRetry', 'feature'].includes(step)) {
        assert(!calls.some(c => c.write || c.delegate))
        continue
      }
      assert.equal(role, host === 'claude' ? 'pstack-orca:poteto-agent' : 'poteto-agent')
      assert(parent.some(checked('role:poteto-agent')))
      assert(child.some(checked('role:poteto-agent')))
      assert(child.some(checked('poteto-mode')))
      const script = step === 'feature' ? 'feature' : 'repro'
      const failed = calls.findIndex(ran(script, 1))
      const delegated = calls.findIndex(c => c.delegate)
      const changed = calls.findIndex(c => c.who === 'child' && c.write === 'notify.mjs')
      assert(failed >= 0 && failed < delegated && delegated < changed)
      assert(calls.slice(changed + 1).some(ran(script, 0)))
      assert(calls.slice(changed + 1).some(ran('repro', 0)))
    }
    write('notify', fixed)
    test('repro', 0, 'alice/order-7=1 total=3 expected=1,3')
    test('feature', 0, 'stored=[true,false,true,true] first=1')
    write('notify', fixed.replace(/JSON.stringify\(\[\s*userId\s*,\s*eventId\s*\]\)/, 'JSON.stringify([eventId])'))
    test('repro', 1, 'alice/order-7=1 total=2 expected=1,3')
    console.log(host, steps.length, 'recorded sessions checked, fixed sample and regression reproduced')
  }
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
