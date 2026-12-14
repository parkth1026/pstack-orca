import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { evaluate } from './checks.mjs'

const {release,records} = JSON.parse(readFileSync(new URL('evidence.json',import.meta.url)))
assert.match(release,/^[0-9a-f]{64}$/)
assert.equal(new Set(records.map(r=>r.dispatch)).size,4)
assert.equal(new Set(records.slice(0,3).map(r=>r.run)).size,1)
assert.deepEqual(records.map(r=>[r.parent,r.effective.agent]),[
  ['codex','codex'],['codex','claude'],['codex','antigravity'],['claude','codex'],
])
for (const r of records) {
  assert.equal(r.release,release)
  assert.equal(r.mode,'orca')
  assert.equal(r.state,'succeeded')
  assert.equal(r.source,'transcript')
  assert.ok(r.returned)
  assert.deepEqual(r.requested,r.effective)
  if (r.runtime) {
    assert.equal(r.runtime.model,r.effective.model)
    assert.equal(r.runtime.effort,r.effective.effort)
  }
}
assert.equal(records[2].exit,0)
assert.match(records[2].finding,/ordering bug/)
const live = JSON.parse(readFileSync(new URL('live.json',import.meta.url)))
const install = JSON.parse(readFileSync(new URL('deployment.json',import.meta.url)))
assert.equal(install.release, release)
assert.equal(install.releaseMatch, true)
assert.equal(install.rendererMatch, true)
assert.equal(install.hosts.length, 5)
assert.ok(install.hosts.every(h => h.placed === 61 && h.installed === 'yes' && !h.upgradeAvailable))
assert.equal(install.repeatChanges, 0)
assert.equal(install.discoveryBefore, install.discoveryAfter)
assert.equal(install.grok.skills, 60)
assert.deepEqual(install.grok.portOrUnknown, [])
assert.equal(live.release, release)
assert.equal(new Set([...records,...live.records].map(r=>r.dispatch)).size,7)
assert.deepEqual(live.records.map(r=>r.effective.agent),['antigravity','antigravity','codex'])
for (const r of live.records) {
  assert.equal(r.parent,'codex')
  assert.equal(r.release,release)
  assert.equal(r.mode,'orca')
  assert.equal(r.state,'succeeded')
  assert.equal(r.source,'transcript')
  assert.ok(r.returned)
  assert.deepEqual(r.requested,r.effective)
  if (r.effective.agent==='antigravity') {
    assert.equal(r.exit,0)
    assert.ok(r.outputs.includes('final 10 of 10'))
  } else assert.equal(r.entry,'role:comment-sicko')
}
console.log('Archived Orca receipts match',release)
const cwd = fileURLToPath(new URL('sample/',import.meta.url))
const output = execFileSync(process.execPath,['verify.mjs','a.mjs','b.mjs','final.mjs'],{cwd,encoding:'utf8'})
for (const [file,extra] of [['a',[false,true]],['b',[false,false]],['final',[true,true]]]) {
  assert.ok(output.includes(file+'.mjs 8 cases passed'))
  const {summarize} = await import('./sample/'+file+'.mjs')
  const actual = evaluate(summarize)
  assert.deepEqual(actual,extra)
  console.log(file,8 + actual.filter(Boolean).length,'of 10')
}
const work = mkdtempSync(join(tmpdir(),'pstack-replay-'))
try {
  writeFileSync(join(work,'ledger.mjs'), 'export function charges(records) { return records.reduce((sum, record) => sum + record.amount, 0) }\n')
  writeFileSync(join(work,'repro.mjs'),readFileSync(join(cwd,'repro.mjs')))
  for(const [folder,code,passed] of [[work,1,3],[cwd,0,6]]) {
    const result = spawnSync(process.execPath,['repro.mjs'],{cwd:folder,encoding:'utf8'})
    assert.equal(result.status,code,result.stderr)
    assert.ok(result.stdout.includes('passed='+passed+' total=6'))
    console.log('ledger',passed,'of 6, exit',code)
  }
} finally {
  rmSync(work,{recursive:true,force:true})
}
