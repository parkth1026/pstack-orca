import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { workerEvidence } from '../runtime/evidence.mjs'

const base = resolve('tree').replaceAll('\\','/')
const plan = {agent:'codex',source:'claude',role:'poteto-agent',entry:'role:poteto-agent',release:'a'.repeat(64)}
const principles = ['principle-prove-it-works']
const adapter = 'docs/harness/orca.md'
const role = 'agents/poteto-agent.md'
const mode = 'skills/poteto-mode/SKILL.md'
const leaf = 'skills/' + principles[0] + '/SKILL.md'
function pair(callId,command,output) {
  return [{type:'tool-call',callId,state:'completed',exitCode:0,input:{command}},
    {type:'tool-result',callId,isError:false,output}]
}
function check(entry,file) {
  return pair(entry,'node "' + base + '/runtime/check.mjs" codex ' + entry + ' --worker claude',
    JSON.stringify({entry,release:plan.release,worker:true,mode:'orca',host:'codex',path:base+'/'+file,adapter:base+'/'+adapter}))
}
function read(file) {
  return pair(file,'Get-Content -Raw "' + base + '/' + file + '"',readFileSync(base+'/'+file,'utf8'))
}
function sample() {
  return [...read('skills/poteto-mode/worker.md'),...check(plan.entry,role),...read(adapter),...read(role),
    ...check('poteto-mode',mode),...read(mode),...check(principles[0],leaf),...read(leaf)]
}
const inspect = (blocks, limited=false, declared=principles) => workerEvidence(plan,blocks,limited,declared,base)
test('complete ordered outputs establish reading evidence only', () => {
  const result = inspect(sample())
  assert.equal(result.readEvidence,'observed')
  assert.equal(result.contentReads[mode],'observed')
  assert.equal(result.entryChecks[principles[0]],'observed')
  assert.equal(inspect(sample(),true).readEvidence,'unverified')
  assert.equal(workerEvidence(plan,sample(),false,undefined,base).readEvidence,'unverified')
})

test('PowerShell can append one record separator without changing the file content', () => {
  const blocks = sample()
  blocks[7].output += '\r\n'
  assert.equal(inspect(blocks).readEvidence,'observed')
  blocks[7].output += '\n'
  assert.equal(inspect(blocks).readEvidence,'unverified')
  blocks[7].output = read(role)[1].output.trimEnd() + '  \n'
  assert.equal(inspect(blocks).readEvidence,'unverified')
})

for (const [name, change] of Object.entries({
  'missing mode read': b => b.splice(10,2),
  'first line only': b => { b[10].input.command = b[10].input.command.replace('-Raw','-TotalCount 1'); b[11].output = '---' },
  'failed command': b => { b[10].exitCode = 1; b[11].isError = true },
  'declared principle missing': b => b.splice(12),
  'no tool outputs': b => b.splice(0,b.length,...b.filter(item=>item.type==='tool-call')),
  'unverified entry': b => { b[9].callId = 'other' },
  'truncated content': b => { b[11].output = b[11].output.slice(0,1200) + '… (truncated)' },
  'wrong source': b => { b[8].input.command = b[8].input.command.replace('--worker claude','--worker codex') },
  'wrong path': b => { b[9].output = b[9].output.replace('SKILL.md','other.md') },
  'wrong order': b => b.splice(8,0,...b.splice(10,2)),
  'work before full read': b => b.splice(10,0,...pair('task','cat feature.mjs','task')),
  'late tool output': b => b.push(...b.splice(11,1)),
  'duplicate tool output': b => b.push(b[11]),
  'different document': b => { b[11].output = b[7].output },
  'echoed check': b => { b[8].input.command = 'echo ' + b[8].input.command },
})) test('does not certify ' + name, () => {
  const blocks = sample()
  change(blocks)
  assert.equal(inspect(blocks).readEvidence,'unverified')
})
