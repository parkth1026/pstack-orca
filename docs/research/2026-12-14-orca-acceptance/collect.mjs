import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2]
const read = name => JSON.parse(readFileSync(join(root, name + '.json'), 'utf8'))
const release = read('qa-install2').impact.targetRelease
const outputs = {a: ['a.mjs 8 cases passed'], b: ['b.mjs 8 cases passed'],
  judge: ['a.mjs 8 cases passed', 'b.mjs 8 cases passed'], fix: ['passed=3 total=6','passed=6 total=6']}
const live = process.argv.includes('--live')
const records = []
if (live) {
  for (const name of ['review', 'recheck'])
    outputs[name] = ['final 10 of 10', 'ledger 6 of 6, exit 0']
  outputs.comments = []
}
for (const [name, expected] of Object.entries(outputs)) {
  const postUpgrade = ['review', 'recheck', 'comments'].includes(name)
  if (postUpgrade !== live) continue
  const parentLog = {fix: 'claude-chat2', review: 'production-chat3', recheck: 'final-chat3', comments: 'final-chat3'}
  const parent = read(parentLog[name] ?? 'codex-chat7').result
  const {dispatch,worker} = read(name + '-show').result
  const {provider,source,transcript,dispatchId} = read(name + '-read').result
  const {launch,runtime} = worker.startOptions
  const kickoff = transcript.messages[0].from
  const sender = kickoff.senders[0]
  assert.equal(sender.party.orcaSessionId, parent.orcaSessionId)
  assert.equal(sender.relation, 'coordinator')
  assert.equal(sender.agent, parent.agent)
  assert.equal(dispatch.id,dispatchId)
  assert.equal(kickoff.orchestration.dispatchId, dispatchId)
  assert.equal(kickoff.orchestration.runId,dispatch.runId)
  assert.equal(dispatch.taskId,kickoff.orchestration.taskId)
  assert.equal(source,'transcript')
  assert.equal(worker.state,'succeeded')
  assert.equal(worker.stage,'settled')
  assert.equal(dispatch.status,'completed')
  assert.equal(provider,launch.effective.agent)
  assert.deepEqual(launch.requested,launch.effective)
  const returned = parent.entries.find(m=>m.role==='user' && m.text.includes('(worker_done)') && m.text.includes(dispatchId))
  assert.ok(returned)
  const blocks = transcript.messages.filter(m=>m.role==='assistant').flatMap(m=>m.blocks)
  const results = blocks.filter(b=>b.type==='tool-result').map(b=>b.output)
  const match = results.find(out=>typeof out === 'string' && out.includes('{"host":"'+provider+'"'))
  const check = JSON.parse(match.match(/\{"host":.*\}/)[0])
  assert.equal(check.release,release)
  assert.equal(check.mode,'orca')
  assert.equal(check.entry, name==='comments' ? 'role:comment-sicko' : name==='fix' ? 'poteto-mode':'arena')
  if (live) assert.ok(!check.path.includes('.notes'))
  for (const line of expected) assert.ok(results.some(output=>String(output).split(/\r?\n/).includes(line)))
  const record = {name, parent:sender.agent, dispatch:dispatchId, run:dispatch.runId, state:worker.state,
    requested:launch.requested,effective:launch.effective, runtime:runtime??null,source,entry:check.entry,
    mode:check.mode,release:check.release,outputs:expected,returned:true}
  if(provider==='antigravity'){
    const command = live ? 'node docs/research/2026-12-14-orca-acceptance/verify.mjs' : 'node verify.mjs a.mjs b.mjs'
    const call=blocks.find(b=>b.type==='tool-call' && b.name==='execute' && b.input.command.endsWith(command))
    const result=blocks.find(b=>b.type==='tool-result' && b.callId===call.callId)
    assert.equal(result.isError,false)
    assert.ok(result.output.includes('Command exited with code 0.'))
    record.command=command
    record.exit=0
    if (!live) record.finding=returned.text.split('\n')[2]
    if (name === 'recheck') assert.ok(results.some(output=>String(output).includes('# 本次验收记录')))
  }
  records.push(record)
}
console.log(JSON.stringify({release,records},null,2))
