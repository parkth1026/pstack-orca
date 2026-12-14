import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)))
const { life, release, orca, host, runs, verifiedSource } = json('./evidence.json')
const { sample } = json('../2026-12-14-p0/evidence.json')
assert.equal(life.release, release)
assert.equal(host.grokInspectMatched, true)
assert.equal(host.sharedPluginCache, false)
assert.ok(orca.passedIn && orca.navHook && orca.commands === 61 && orca.roles === 2)
for (const stage of ['baseline', 'installed', 'newSession', 'repeat', 'legacyFlag', 'removed', 'reinstalled']) {
  const active = !['baseline', 'removed'].includes(stage)
  assert.deepEqual(life[stage], {
    commands: active ? 61 : 0, roles: active ? 2 : 0, other: true,
    grok: { official: 60, roles: 2, port: 0, collisions: 0 },
  })
}
const last = runs.final
assert.deepEqual(Object.keys(last), ['help', 'setup', 'inspect', 'fix', 'feature', 'review', 'again'])
assert.ok(last.help.task && last.help.link.includes('/tree/skills/poteto-help/'))
for (const [name, session] of Object.entries(last)) {
  assert.equal(session.commands, 61)
  assert.equal(session.roles.length, 2)
  assert.equal(session.processExit, 0)
  assert.equal(session.pluginFlag, false)
  assert.equal(session.model, 'claude-haiku-5-5')
  const { calls } = session
  const entry = session.entry.split(':')[1]
  assert.ok(calls.some(c => c.who === 'parent' && c.check === entry && c.verified))
  const edits = calls.filter(c => c.edit)
  if (!['fix', 'feature'].includes(name)) {
    assert.equal(edits.length, 0)
    assert.ok(!calls.some(c => c.delegate))
    continue
  }
  const test = name === 'fix' ? 'repro' : 'feature'
  const edit = edits.find(c => c.status === 'ok')
  assert.equal(edit?.edit, 'notify.mjs')
  assert.ok(edits.every(c => c.who === edit.who && c.edit === 'notify.mjs'))
  const dispatch = calls.findIndex(c => c.delegate === 'pstack-orca:poteto-agent' && 'child' + c.child === edit.who)
  assert.ok(dispatch > 0 && dispatch < calls.indexOf(edit))
  const before = calls.slice(0, dispatch)
  assert.ok(before.some(c => c.who === 'parent' && c.test === test && c.status === 'error' && c.output))
  assert.ok(before.some(c => c.who === 'parent' && c.check === 'role:poteto-agent' && c.verified))
  for (const check of ['role:poteto-agent', 'poteto-mode']) {
    assert.ok(calls.slice(dispatch, calls.indexOf(edit)).some(c => c.who === edit.who && c.check === check && c.verified))
  }
  const after = calls.slice(calls.indexOf(edit) + 1)
  assert.ok(after.some(c => c.who === 'parent' && c.test === test && c.status === 'ok' && c.output))
}
assert.ok(last.review.calls.some(c => c.test === 'repro' && c.output?.includes('total=2')))
assert.ok(last.review.summary.includes('bob'))
for (const test of ['feature', 'repro'])
  assert.ok(last.again.calls.some(c => c.test === test && c.status === 'ok' && c.output))

const cwd = mkdtempSync(join(tmpdir(), 'claude-replay-'))
function run(test, exit, expected) {
  const result = spawnSync(process.execPath, [test + '.mjs'], { cwd, encoding: 'utf8', windowsHide: true })
  assert.equal(result.status, exit, result.stderr)
  assert.equal(result.stdout.trim(), expected)
}
try {
  for (const [name, source] of Object.entries(sample)) writeFileSync(join(cwd, name + '.mjs'), source)
  run('repro', 1, 'alice/order-7=2 total=4 expected=1,3')
  run('feature', 1, 'stored=[null,null,null,null] first=1')
  writeFileSync(join(cwd, 'notify.mjs'), verifiedSource)
  run('repro', 0, 'alice/order-7=1 total=3 expected=1,3')
  run('feature', 0, 'stored=[true,false,true,true] first=1')
  writeFileSync(join(cwd, 'notify.mjs'), verifiedSource.replace(/\[\s*userId\s*,\s*eventId\s*\]/, '[eventId]'))
  run('repro', 1, 'alice/order-7=1 total=2 expected=1,3')
  console.log('Verified 7 discovery stages, 7 final sessions and 5 local test results.')
} finally {
  rmSync(cwd, { recursive: true, force: true, maxRetries: 5 })
}
