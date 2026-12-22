import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { portableKey, supportedHosts } from '../runtime/execution.mjs'
import { install } from '../skill-placement.mjs'

const release = 'a'.repeat(64)
const hosts = ['codex', 'omp', 'claude', 'antigravity', 'zcode']
const markdown = `# defaults: 3
# budget: medium (high)
feature, refactoring: codex example high
bug-fix: auto
perf-issue: inherit-parent
hillclimb: claude
judgment and prose: antigravity
arena runners: codex example high, omp
arena cross-judge pool: antigravity example high
swarm workers: zcode
interrogate reviewers: auto, auto
`

function setup(t, installed = false) {
  const home = mkdtempSync(join(tmpdir(), 'models test '))
  t.after(() => rmSync(home, {recursive: true, force: true}))
  const root = join(home, '.parkth1026-pstack-orca')
  const register = (changes = {}) => writeFileSync(join(root, '.hosts.json'),
    JSON.stringify({owner: 'parkth1026/pstack-orca', hosts, release, ...changes}))
  let runtime
  if (installed) {
    mkdirSync(join(home, '.codex'))
    mkdirSync(join(home, '.claude'))
    runtime = join(install({ home, agents: ['codex', 'claude'] }).releaseRoot, 'runtime')
  } else {
    runtime = join(root, 'releases', release, 'runtime')
    mkdirSync(runtime, {recursive: true})
    for (const file of ['models.mjs', 'shared.mjs', 'execution.mjs', 'integrity.mjs', 'lock.mjs', 'worker.mjs', 'dispatch.mjs', 'evidence.mjs'])
      copyFileSync(new URL('../runtime/' + file, import.meta.url), join(runtime, file))
    register()
  }
  const cli = join(runtime, 'models.mjs')
  const fake = join(home, 'orca.cjs')
  const catalogs = (data) => writeFileSync(join(home, 'catalogs.json'), JSON.stringify(data))
  writeFileSync(fake, `
    const assert = require('node:assert/strict')
    require('node:child_process').execFileSync = (exe, args, options) => {
      assert.equal(exe, 'test-orca')
      if (args[0] === 'orchestration') {
        const fs = require('node:fs')
        const path = require('node:path')
        const log = path.join(__dirname, 'dispatch.jsonl')
        fs.appendFileSync(log, JSON.stringify({args, input:options.input}) + '\\n')
        const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'orca-data.json')))
        const result = data[args[1]]
        if (!result) throw Error('No response')
        return JSON.stringify({ok:true, result})
      }
      assert.deepEqual(args.slice(-3), ['--worktree', 'current', '--json'])
      const agent = args[3]
      const path = require('node:path').join(__dirname, 'catalogs.json')
      if (require('node:fs').existsSync(path)) {
        const table = JSON.parse(require('node:fs').readFileSync(path))
        assert.ok(['installed', 'models'].includes(args[1]))
        if (args[1] === 'models') assert.ok(['codex','claude','omp','antigravity','copilot','muse','pi','grok','cursor'].includes(agent) && table[agent])
        const agents = [...Object.keys(table), 'grok'].map(id => ({id}))
        if (args[1] === 'models' && typeof table[agent] === 'string') {
          const code = table[agent] === 'offline' ? 'model_catalog_unavailable' : table[agent]
          const error = {code, message:'private provider details'}
          throw Object.assign(Error('Command failed'), {status:1, stdout:JSON.stringify({ok:false, error})})
        }
        return JSON.stringify({ok:true, result: args[1] === 'installed' ? {agents} : {agent, models:table[agent]}})
      }
      const models = agent === 'omp' ? [{id:'vendor/id', efforts:[]}]
        : [{id:agent === 'claude' ? 'xai/grok-4' : 'example', efforts:[{value:'high'}], isDefault:true}]
      const agents = ['codex','omp','claude','antigravity','grok'].map(id => ({id}))
      return JSON.stringify({ok:true, result: args[1] === 'installed' ? {agents} : {agent,models}})
    }
    require('node:module').syncBuiltinESMExports()
  `)
  function invoke(args, input = '') {
    const argv = Array.isArray(args) ? args : args.split(' ')
    const result = spawnSync(process.execPath, ['--require', fake, cli, ...argv], {
      encoding:'utf8', input, cwd: home, env:{...process.env, USERPROFILE:home, HOME:home, ORCA_AGENT_SESSION_ID:'test-session', ORCA_CLI_COMMAND:'test-orca'}
    })
    if (result.status !== 0) throw new Error(result.stderr)
    return JSON.parse(result.stdout)
  }
  const write = (data = markdown, expected = 'missing') => invoke('write --expected ' + expected, data)
  const enroll = ids => register({
    hosts: ids, schema: 2,
    entries: Object.fromEntries(ids.map(id => [id, {root, files:{[portableKey]:release}}])),
  })
  return {root, home, invoke, write, register, enroll, cli, catalogs}
}

const model = (id, levels = ['low', 'medium', 'high', 'xhigh']) => ({
  id, efforts: levels.map(value => ({value})), isDefault: true,
})
const available = {
  codex: [model('gpt-6.3-astra')],
  claude: [model('claude-sonnet-5-5')],
  antigravity: [model('gemini-4-neon')],
}

test('current-cli follows the coordinator across launches while the workflow selects the brief', t => {
  const {home, invoke, catalogs} = setup(t, true)
  catalogs(available)
  const preview = invoke('setup codex')
  const {sha256} = invoke('setup codex medium --confirm ' + preview.confirm)
  const request = {sha256, workflow:'feature', choice:'current-cli', task:'Implement a feature'}
  for (const agent of ['codex', 'claude']) {
    const plan = invoke('plan-worker ' + agent, JSON.stringify(request))
    assert.equal(plan.role, 'poteto-agent')
    assert.equal(plan.modelPolicy, 'host-default')
    assert.deepEqual([plan.model, plan.effort], [null, null])
    const receipt = {dispatchId:'ctx_1', runId:'run_1', taskId:'task_1', workspace:'repo', agent,
      model:available[agent][0].id, effort:'medium'}
    writeFileSync(join(home,'orca-data.json'), JSON.stringify({'worker-start':receipt}))
    invoke('start-worker ' + agent, JSON.stringify({request, planId:plan.planId, seatId:agent, worktree:'current'}))
  }
  const calls = readFileSync(join(home,'dispatch.jsonl'),'utf8').trim().split('\n').map(line => JSON.parse(line))
  assert.deepEqual(calls.map(c => c.args.slice(-3)), [['--agent','codex','--json'], ['--agent','claude','--json']])
  for (const {args,input} of calls) {
    assert.ok(!args.includes('--model') && !args.includes('--effort'))
    assert.match(input, /role:poteto-agent/)
  }
  for (const [workflow,role] of [['swarm','generalPurpose'], ['review','generalPurpose'], ['no-comments','comment-sicko']])
    assert.equal(invoke('plan-worker codex', JSON.stringify({...request,workflow})).role, role)
  assert.throws(() => invoke('route codex --named current-cli'), /Invalid named host/)
  catalogs({claude:available.claude})
  assert.throws(() => invoke('plan-worker codex', JSON.stringify(request)), /unavailable.*codex/)
  catalogs({...available,codex:[model('xai/grok-4')]})
  assert.throws(() => invoke('plan-worker codex', JSON.stringify(request)), /invalid default/)
})

test('managed launch sends the exact brief once and reads task and entry evidence from Orca', t => {
  const {invoke, write, catalogs, home, cli} = setup(t, true)
  catalogs({...available, codex:[model('example')], omp:[model('vendor/id')], zcode:[]})
  const {sha256} = write(markdown.replace('antigravity example high', 'antigravity gemini-4-neon high'))
  const request = {sha256, workflow:'feature', choice:'codex example high', task:'中文 "quotes" $HOME\nline two'}
  const plan = invoke('plan-worker codex', JSON.stringify(request))
  const envelope = {request, planId:plan.planId, seatId:'seat-1', worktree:'current', run:'run_123'}
  const start = change => invoke('start-worker codex', JSON.stringify({...envelope,...change}))
  const inspect = (options = {}) => invoke('inspect-worker codex', JSON.stringify({...envelope, ...options}))
  const log = join(home,'dispatch.jsonl')
  for (const invalid of [{planId:'altered'}, {request:{...request,task:'changed'}}, {spec:'fake'}, {flags:[]},
    {role:'generalPurpose'}, {worktree:'new-child'}, {run:'--help'}, {seatId:'../invalid'}])
    assert.throws(() => start(invalid))
  assert.ok(!existsSync(log))
  const ids = {dispatchId:'ctx_1', runId:'run_123', taskId:'task_1'}
  const runtime = {model:'example',effort:'high',source:'admitted'}
  const receipt = {...ids, workspace:'repo::path',agent:'codex',model:'example',effort:'high'}
  const task = {id:ids.taskId,run_id:ids.runId,spec:plan.spec}
  const projection = {...ids,workspace:{id:receipt.workspace},provider:{id:'codex'},outcome:'succeeded'}
  const blocks = [
    {type:'tool-call',callId:'call',state:'completed',exitCode:0,input:{command:plan.spec.split('Run alone: ')[1].split('\n')[0]}},
    {type:'tool-result',callId:'call',isError:false,output:JSON.stringify({worker:true,host:'codex',release:plan.release,mode:'orca',entry:plan.entry,
      path:join(cli,'../../agents/poteto-agent.md'),adapter:join(cli,'../../docs/harness/orca.md')})},
  ]
  const records = {
    'worker-start':receipt,
    'worker-show':{projection,worker:{startOptions:{runtime}}},
    'task-list':{runId:ids.runId,tasks:[task]},
    'worker-read':{dispatchId:ids.dispatchId,source:'transcript',provider:'codex',transcript:{messages:[{role:'assistant',blocks}]}},
  }
  const save = () => writeFileSync(join(home,'orca-data.json'), JSON.stringify(records))
  save()
  assert.equal(start().evidence,'launch-only')
  assert.throws(() => start(), /already launched/)
  const call = JSON.parse(readFileSync(log,'utf8'))
  assert.deepEqual(call.args, ['orchestration','worker-start','--environment','local','--worktree','current',
    '--task-title','seat-1','--spec-file','-','--agent','codex','--model','example','--effort','high','--run','run_123','--json'])
  assert.equal(call.input,plan.spec)
  const observed = inspect()
  assert.equal(observed.evidence,'brief-matched')
  assert.deepEqual(observed.entryChecks,{'role:poteto-agent':'observed','poteto-mode':'unverified'})
  assert.equal(observed.behavior,'unverified')
  assert.equal(observed.nativeIdentity,'not-applicable')
  assert.equal(observed.readEvidence,'unverified')
  assert.throws(() => inspect({principles:['../not-a-principle']}))
  projection.provider = null
  const effective = {agent:'codex'}
  records['worker-show'].worker.startOptions.launch = {effective}
  save()
  assert.equal(inspect().evidence,'brief-matched')
  for (const [obj,key,value] of [
    [projection,'provider',{id:'claude'}], [projection,'provider',{}], [projection,'outcome',null],
    [effective,'agent','claude'], [effective,'agent',null],
    [records['worker-read'],'source','terminal'], [records['worker-read'],'provider',null],
    [records['worker-read'],'provider','claude'], [records['worker-read'],'dispatchId','ctx_other'],
  ]) {
    const old = obj[key]
    obj[key] = value
    save()
    assert.throws(inspect)
    obj[key] = old
  }
  projection.provider = {id:'codex'}
  blocks[1].callId = 'unrelated'
  save()
  assert.equal(inspect().entryChecks[plan.entry],'unverified')
  task.spec += ' '
  save()
  assert.throws(inspect,/task brief/)
  task.spec = plan.spec
  runtime.model = 'wrong'
  save()
  assert.throws(inspect,/Mismatched/)
  projection.workspace.id = 'another'
  save()
  assert.throws(inspect,/identity mismatch/)
  delete records['worker-start']
  save()
  assert.throws(() => start({seatId:'lost'}),/Do not relaunch/)
  assert.throws(() => start({seatId:'lost'}),/already reserved/)
})

test('installed worker plans distinguish alias, explicit, bare, specialist and named requests', t => {
  const {invoke, write, catalogs, cli} = setup(t, true)
  catalogs({...available, codex:[model('default'), {...model('example'), isDefault:false}], omp:[model('vendor/id')], zcode:[]})
  const {sha256} = write(markdown.replace('antigravity example high', 'antigravity gemini-4-neon high'))
  const task = 'Inspect the working tree. 中文 "quotes" $HOME'
  const plan = data => invoke('plan-worker codex', JSON.stringify({sha256, task, ...data}))
  const parent = {agent:'codex', model:'example'}
  const request = {workflow:'bug-fix', choice:'auto', parent}
  const recheck = invoke('setup codex')
  assert.equal(recheck.state, 'unchanged')
  assert.equal(recheck.sha256, sha256)
  assert.deepEqual(recheck.roles['bug-fix'], ['auto'])
  assert.deepEqual(recheck.roles['perf-issue'], ['inherit-parent'])
  for (const data of [request, {workflow:'perf-issue', choice:'inherit-parent', parent}]) {
    assert.throws(() => plan({...data,parent:undefined}), /exact model/)
    const p = plan(data)
    assert.equal(p.role, 'poteto-agent')
    assert.equal(p.roleReason, 'playbook')
    assert.equal(p.modelPolicy, 'inherit-parent')
    assert.deepEqual(p.flags, ['--agent','codex','--model','example'])
    assert.match(p.spec, /worker\.md before anything else/)
    assert.match(p.spec, /codex role:poteto-agent --worker codex/)
    assert.match(p.spec, /poteto-mode\/SKILL\.md in full including its Principles index/)
    assert.ok(p.spec.endsWith(task))
  }
  const dev = plan({workflow:'feature',choice:'codex example high'})
  assert.equal(dev.role, 'poteto-agent')
  assert.equal(dev.roleReason, 'playbook')
  assert.match(dev.spec, /agents\/poteto-agent\.md[\s\S]*poteto-mode --worker codex[\s\S]*Principles index/)
  assert.doesNotMatch(dev.spec, /comment-sicko/)
  assert.equal(plan({workflow:'helper',choice:'antigravity'}).role,'poteto-agent')
  assert.match(dev.spec, /poteto-mode\/SKILL\.md in full/)
  assert.match(dev.spec, /role:poteto-agent --worker codex/)
  assert.deepEqual(dev.flags.slice(-2), ['--effort','high'])
  const bare = plan({workflow:'hillclimb',choice:'claude'})
  assert.equal(bare.role, 'poteto-agent')
  assert.equal(bare.modelPolicy, 'host-default')
  const review = plan({workflow:'review',named:'antigravity'})
  assert.deepEqual(review.flags,['--agent','antigravity'])
  assert.equal(review.role,'generalPurpose')
  assert.match(review.spec, /worker --worker codex/)
  assert.doesNotMatch(review.spec, /SKILL\.md|\/agents\/|harness\/orca|role:(?:poteto-agent|comment-sicko)|models\.mjs/)
  assert.match(review.spec,/Do not edit/)
  const clean = plan({workflow:'no-comments',choice:'antigravity'})
  assert.equal(clean.role,'comment-sicko')
  assert.throws(() => plan({workflow:'no-comments',choice:'antigravity',readOnly:true}), /write access/)
  assert.throws(() => plan({workflow:'review',named:'antigravity',parent}), /Only inherited/)
  assert.throws(() => plan({workflow:'arena-judge',fallback:'fast'}), /fallback/)
  assert.throws(() => plan({workflow:'review',named:'antigravity',requiresNative:true}), /native identity/)
  assert.throws(() => invoke('plan-worker omp', JSON.stringify({...request,sha256,task})), /registered/)
  assert.match(clean.spec,/role:comment-sicko --worker codex/)
  assert.match(clean.spec,/I never write application code/)
  const body = readFileSync(join(cli, '../../agents/comment-sicko.md'), 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
  assert.equal(clean.spec.split(body).length, 2)
  assert.doesNotMatch(clean.spec,/SKILL\.md|\/agents\/|harness\/orca|name: comment-sicko/)
  assert.equal(clean.roleReason, 'no-comments')
  for (const data of [{workflow:'swarm',choice:'zcode'}, {workflow:'interrogate',choice:'auto',parent},
    {workflow:'arena-runner',choice:'omp'}, {workflow:'arena-judge',choice:'antigravity gemini-4-neon high'}])
    assert.equal(plan(data).role, 'generalPurpose')
  for (const wrong of [{parent:null}, {parent:{...parent,agent:'claude'}}, {parent:{...parent,model:'missing'}},
    {parent:{...parent,model:'example high'}}, {choice:'claude'}, {sha256:'stale'}, {native:true},
    {role:'comment-sicko'}, {task:''}, {workflow:'no-comments',choice:'antigravity',readOnly:true}])
    assert.throws(() => plan({...request,...wrong}))
  const next = write(markdown.replace('judgment and prose: antigravity','judgment and prose: inherit-parent')
    .replace('feature, refactoring: codex example high', 'feature, refactoring: inherit-parent')
    .replace('antigravity example high', 'antigravity gemini-4-neon high'), sha256)
  assert.throws(() => plan(request), /Stale worker configuration/)
  const inheritedClean = plan({workflow:'no-comments',choice:'inherit-parent',parent,sha256:next.sha256})
  assert.equal(inheritedClean.role,'comment-sicko')
  assert.equal(inheritedClean.model,'example')
  for (const workflow of ['feature','refactoring','prose','helper','review']) {
    const p = plan({workflow,choice:'inherit-parent',parent,sha256:next.sha256})
    assert.equal(p.role,workflow === 'review' ? 'generalPurpose' : 'poteto-agent')
    assert.equal(p.model,parent.model)
  }
  write(markdown.replace('antigravity example high', 'antigravity gemini-4-neon high'), next.sha256)
  const p = plan(request)
  const observed = {specSha256:p.specSha256, source:p.source, agent:p.agent, model:p.model, release:p.release, role:p.role, entry:p.entry}
  const verify = (change, req = request) => invoke('verify-worker codex', JSON.stringify({
    request:{sha256, task, ...req}, planId:p.planId, observed:{...observed,...change},
  }))
  assert.equal(verify({}).evidence,'matched-input-only')
  for (const change of [{source:'omp'}, {agent:'claude'}, {role:'generalPurpose'}, {release:'wrong'}, {model:'default'},
    {model:null}, {entry:'worker'}, {specSha256:'mismatch'}]) assert.throws(() => verify(change))
  assert.throws(() => verify({}, {...request,task:'replacement'}), /Plan changed/)
  writeFileSync(join(cli, '../../agents/poteto-agent.md'), 'altered')
  assert.throws(() => plan(request), /modified/)
})

test('every registered Orca agent can route to its own defaults in a matching session', t => {
  const {invoke, register, enroll, catalogs} = setup(t)
  assert.equal(new Set(supportedHosts).size, 47)
  enroll(supportedHosts)
  catalogs(Object.fromEntries(supportedHosts.map(id => [id, available[id] ?? [model('vendor/id')]])))
  const preview = invoke('setup codex')
  invoke('setup codex medium --confirm ' + preview.confirm)
  for (const id of supportedHosts) {
    const seat = invoke(['route', id, '--role', 'bug-fix', 'current-cli'])
    assert.deepEqual([seat.agent, seat.model, seat.effort], [id, null, null])
  }
  register({schema:2, hosts:['dsh'], entries:{dsh:{}}})
  assert.throws(() => invoke('setup dsh'), /Invalid registration/)
})

test('portable default workers need no model catalog, but cannot pin models or judge', t => {
  const {invoke, enroll, catalogs} = setup(t)
  const installed = ['zcode', 'dsh', 'copilot', 'grok', 'cursor', 'aider']
  enroll(installed)
  catalogs({zcode:[], dsh:[], copilot:[model('gpt-6.3-astra')], cursor:[], aider:[]})
  const preview = invoke('setup dsh')
  assert.deepEqual(preview.roles['arena cross-judge pool'], ['copilot'])
  assert.equal(preview.budgetAffects, 0)
  assert.ok(!preview.routes.some(r => ['grok','cursor'].includes(r.agent)))
  invoke('setup dsh medium --confirm ' + preview.confirm)
  const custom = invoke('read').markdown
  assert.throws(() => invoke('setup dsh custom', custom.replace('bug-fix: current-cli', 'bug-fix: dsh unknown')), /host default/)
  assert.throws(() => invoke('setup dsh custom', custom.replace('arena cross-judge pool: copilot', 'arena cross-judge pool: aider')), /Invalid judge/)
  assert.throws(() => invoke('setup dsh custom', custom.replace('arena cross-judge pool: copilot', 'arena cross-judge pool: aider gpt-6.3-astra high')), /Invalid judge/)
  catalogs({aider:[]})
  assert.throws(() => invoke(['route', 'dsh', '--role', 'bug-fix', 'current-cli']), /unavailable/)
  const only = invoke(['route', 'aider', '--role', 'bug-fix', 'current-cli'])
  assert.equal(only.agent, 'aider')
})

test('defaults-only setup with no catalog leaves Arena judging disabled', t => {
  const {invoke, enroll, catalogs} = setup(t)
  enroll(['dsh'])
  catalogs({dsh:[]})
  const preview = invoke('setup dsh')
  assert.equal(preview.state,'preview')
  assert.deepEqual(preview.roles['arena cross-judge pool'], [])
  assert.ok(preview.routes.every(r => r.agent === 'dsh' && !r.model && !r.effort))
})

test('offline catalog skips one host on first setup and never weakens route checks', t => {
  const {invoke, catalogs} = setup(t)
  catalogs({...available, claude:'offline'})
  const preview = invoke('setup codex')
  assert.equal(preview.state, 'preview')
  assert.ok(preview.warnings.some(w => /claude.*model_catalog_unavailable/i.test(w)))
  assert.deepEqual(preview.roles['arena runners'], ['codex','antigravity'])
  assert.deepEqual(preview.roles['interrogate reviewers'], ['peer-1','peer-2'])
  assert.deepEqual(preview.roles['arena cross-judge pool'], ['peer-1','peer-2'])
  assert.ok(preview.routes.every(r => r.agent !== 'claude'))
  assert.equal(invoke('read').sha256, 'missing')
  const apply = 'setup codex medium --confirm ' + preview.confirm
  catalogs(available)
  assert.throws(() => invoke(apply), /changed/)
  catalogs({...available, claude:'offline'})
  const saved = invoke(apply)
  assert.equal(saved.state, 'saved')
  assert.equal(invoke('setup codex').state, 'unchanged')
  assert.deepEqual(invoke(['route', 'codex', '--role', 'bug-fix', 'current-cli']), {agent:'codex', model:null, effort:null, release, sha256:saved.sha256})
  assert.deepEqual(invoke(['route', 'codex', '--role', 'interrogate reviewers', 'peer-1']), {agent:'antigravity', model:null, effort:null, release, sha256:saved.sha256})
  assert.deepEqual(invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'peer-2']), {
    agent:'antigravity', model:null, effort:null, judge:{kind:'static', vendor:'Google'}, release, sha256:saved.sha256,
  })
  assert.throws(() => invoke(['route', 'codex', '--role', 'arena runners', 'claude']), /not configured/)
})

test('saved Arena runners skip disabled hosts before launch, then recover without a settings write', t => {
  const {invoke, catalogs} = setup(t)
  catalogs(available)
  const preview = invoke('setup codex')
  invoke('setup codex medium --confirm ' + preview.confirm)
  const before = invoke('read')
  const runner = ['route','codex','--role','arena runners','claude']
  catalogs({codex:available.codex, antigravity:available.antigravity, omp:[]})
  const plan = invoke('setup codex')
  assert.equal(plan.state, 'unchanged')
  assert.deepEqual(plan.roles, before.roles)
  assert.deepEqual(plan.runnerReplacements, {claude:'antigravity'})
  assert.ok(plan.warnings.some(w => /claude.*antigravity/.test(w)))
  assert.deepEqual(invoke(runner), {agent:'antigravity',model:null,effort:null,skipped:'claude',release,sha256:before.sha256})
  assert.throws(() => invoke('route codex --named claude'), /unavailable/)
  assert.throws(() => invoke('setup codex custom', before.markdown.replace('codex, claude','codex, claude opus')), /unavailable/)
  catalogs({codex:available.codex,antigravity:'offline',omp:[model('example')]})
  assert.equal(invoke(runner).agent, 'omp')
  catalogs({codex:available.codex})
  assert.throws(() => invoke(runner), /unavailable/)
  catalogs(available)
  assert.equal(invoke(runner).agent, 'claude')
  assert.deepEqual(invoke('read'), before)
})

test('ordered model fallback follows live catalogs, keeps exact pins and never retries unlisted choices', t => {
  const {invoke, catalogs} = setup(t)
  const table = {codex:available.codex, copilot:[model('claude-opus-5.5')], antigravity:[model('claude-opus-5-5')]}
  catalogs(table)
  const plan = invoke('setup codex')
  invoke('setup codex medium --confirm ' + plan.confirm)
  const body = invoke('read').markdown.replace('bug-fix: current-cli','bug-fix: fallback/opus-5.5') +
    'fallback/opus-5.5: claude opus, copilot claude-opus-5.5 high, antigravity claude-opus-5-5\n'
  const preview = invoke('setup codex custom', body)
  assert.equal(preview.fallbackRoutes['opus-5.5'].agent, 'copilot')
  const save = 'setup codex custom --confirm ' + preview.confirm
  catalogs({...table, claude:[model('opus')]})
  assert.throws(() => invoke(save, body), /changed/)
  catalogs(table)
  invoke(save, body)
  const before = invoke('read')
  const selected = invoke('route codex --fallback opus-5.5')
  assert.deepEqual(selected, invoke('route codex --role bug-fix fallback/opus-5.5'))
  assert.equal(selected.agent, 'copilot')
  assert.equal(selected.model, 'claude-opus-5.5')
  assert.equal(selected.effort, 'high')
  assert.equal(selected.fallback.skipped[0].choice, 'claude opus')
  for (const copilot of ['offline', [model('claude-opus-5.5',['low'])], [model('other')]]) {
    catalogs({...table,copilot})
    assert.equal(invoke('route codex --fallback opus-5.5').agent, 'antigravity')
  }
  catalogs({codex:available.codex, grok:[model('claude-opus-5-5')]})
  assert.throws(() => invoke('route codex --fallback opus-5.5'), /No available.*opus-5.5/)
  assert.throws(() => invoke('route codex --fallback unknown'), /Unknown fallback/)
  assert.equal(invoke('route codex --role hillclimb current-cli').agent,'codex')
  catalogs({...table, claude:[model('opus')]})
  assert.equal(invoke('route codex --fallback opus-5.5').agent,'claude')
  assert.deepEqual(invoke('read'), before)
  assert.deepEqual(invoke('setup codex small').fallbacks, before.fallbacks)
})

test('fallback lists validate all entries and require explicit consent for each provider', t => {
  const {invoke, catalogs} = setup(t)
  catalogs({...available, grok:[model('claude-opus-5-5')], omp:[model('github-copilot/claude-opus-5.5',[])]})
  const proposal = invoke('setup codex')
  invoke('setup codex medium --confirm ' + proposal.confirm)
  const original = invoke('read').markdown
  const chain = 'fallback/opus: grok claude-opus-5-5, omp github-copilot/claude-opus-5.5\n'
  for (const invalid of [
    chain + chain,
    'fallback/opus: copilot, omp example',
    'fallback/opus: grok default, omp example',
    'fallback/opus: grok claude-opus-5-5, grok claude-opus-5-5',
    'fallback/opus: omp example, fallback/opus',
    'fallback/opus: dsh invalid, omp example',
    'fallback/opus: omp example, copilot xai/grok-4',
  ]) assert.throws(() => invoke('setup codex custom', original + invalid), /invalid|fallback/i)
  assert.throws(() => invoke('setup codex custom', original.replace('bug-fix: current-cli','bug-fix: fallback/missing')), /unknown fallback/)
  assert.throws(() => invoke('setup codex custom', original.replace(/arena cross-judge pool:.*/, 'arena cross-judge pool: fallback/opus') + chain), /Invalid judge/)
  const preview = invoke('setup codex custom', original + chain)
  assert.equal(preview.fallbackRoutes.opus.agent, 'grok')
  assert.equal(invoke('read').markdown,original)
  invoke('setup codex custom --confirm ' + preview.confirm, original + chain)
  assert.equal(invoke('route codex --fallback opus').model,'claude-opus-5-5')
  assert.equal(invoke('route codex --named grok').model,null)
  assert.throws(() => invoke('route codex --role bug-fix fallback/opus'), /not configured/)
  assert.throws(() => invoke('route codex --named fallback/opus'), /Invalid named host/)
  catalogs({...available, grok:'offline', omp:[model('github-copilot/claude-opus-5.5',[])]})
  assert.equal(invoke('route codex --fallback opus').model,'github-copilot/claude-opus-5.5')
})

test('quota and rate-limit errors cool the launched fallback choice, then the panel preview can reorder it', t => {
  const {invoke, catalogs, root} = setup(t)
  const table = {codex:available.codex, copilot:[model('claude-opus-5.5')], antigravity:[model('claude-opus-5-5')]}
  catalogs(table)
  const plan = invoke('setup codex')
  invoke('setup codex medium --confirm ' + plan.confirm)
  const body = invoke('read').markdown +
    'fallback/opus-5.5: claude opus, copilot claude-opus-5.5 high, antigravity claude-opus-5-5\n'
  const preview = invoke('setup codex custom', body)
  invoke('setup codex custom --confirm ' + preview.confirm, body)
  const cooldown = join(root, 'config', 'fallback-cooldown.json')
  const report = (choice, error) => invoke('failover codex --fallback opus-5.5', JSON.stringify({ choice, error }))
  for (const error of ['tests failed', '500 internal error', 'overloaded', 'model not supported']) {
    assert.throws(() => report('copilot claude-opus-5.5 high', error), /Not a quota failure/)
    assert.equal(existsSync(cooldown), false)
  }
  assert.throws(() => report('omp other', 'quota exceeded'), /not in fallback/)
  assert.equal(existsSync(cooldown), false)
  const switched = report('copilot claude-opus-5.5 high', 'You have exceeded your quota')
  assert.equal(switched.agent, 'antigravity')
  assert.equal(switched.model, 'claude-opus-5-5')
  assert.equal(switched.fallback.cooled.kind, 'quota')
  assert.equal(switched.fallback.choice, 'antigravity claude-opus-5-5')
  assert.equal(invoke('route codex --fallback opus-5.5').agent, 'antigravity')
  assert.equal(invoke('route codex --role bug-fix current-cli').agent, 'codex')
  assert.equal(invoke('route codex --named copilot').model, null)
  assert.throws(() => report('copilot claude-opus-5.5 high', 'syntax error'), /Not a quota failure/)
  const saved = JSON.parse(readFileSync(cooldown, 'utf8'))
  assert.equal(saved.entries.length, 1)
  assert.equal(saved.entries[0].kind, 'quota')
  const wait = saved.entries[0].until - Date.now()
  assert.ok(wait > 50_000 && wait <= 60_000, String(wait))
  writeFileSync(cooldown, JSON.stringify({ version: 1, entries: [{ choice: 'copilot claude-opus-5.5 high', until: 1, kind: 'quota' }] }))
  assert.equal(invoke('route codex --fallback opus-5.5').agent, 'copilot')
  const paced = report('copilot claude-opus-5.5 high', '429 too many requests. resets in 2 hours')
  assert.equal(paced.agent, 'antigravity')
  assert.equal(paced.fallback.cooled.kind, 'rate_limit')
  const pacedWait = Date.parse(paced.fallback.cooled.until) - Date.now()
  assert.ok(pacedWait > 2 * 3_600_000 - 5_000 && pacedWait <= 2 * 3_600_000, String(pacedWait))
  const capped = report('copilot claude-opus-5.5 high', 'quota exceeded. resets in 100 days')
  assert.equal(capped.agent, 'antigravity')
  assert.equal(capped.fallback.cooled.kind, 'quota')
  const cappedWait = Date.parse(capped.fallback.cooled.until) - Date.now()
  assert.ok(cappedWait > 13 * 86_400_000 && cappedWait <= 14 * 86_400_000, String(cappedWait))
  assert.throws(() => report('antigravity claude-opus-5-5', 'quota exceeded'), /No available route/)
  assert.equal(JSON.parse(readFileSync(cooldown, 'utf8')).entries.length, 2)
  writeFileSync(cooldown, '{')
  assert.throws(() => invoke('route codex --fallback opus-5.5'), /Invalid cooldown record/)
  writeFileSync(cooldown, JSON.stringify({ version: 1, entries: [] }))
  const board = invoke('fallback-board codex')
  assert.equal(board.lists[0].selected, 'copilot claude-opus-5.5 high')
  assert.equal(board.lists[0].rows[0].state, 'skipped')
  assert.ok(board.options.some(option => option.value === 'antigravity claude-opus-5-5'))
  const same = invoke('fallback-preview codex', JSON.stringify({ lists: [{ name: 'opus-5.5', order: board.lists[0].order }] }))
  assert.equal(same.state, 'unchanged')
  const reordered = invoke('fallback-preview codex', JSON.stringify({
    lists: [{ name: 'opus-5.5', order: ['antigravity claude-opus-5-5', 'copilot claude-opus-5.5 high', 'claude opus'] }],
  }))
  assert.equal(reordered.fallbackRoutes['opus-5.5'].agent, 'antigravity')
  assert.match(reordered.summary, /opus-5.5 -> antigravity/)
  invoke('setup codex custom --confirm ' + reordered.confirm, reordered.markdown)
  assert.equal(invoke('route codex --fallback opus-5.5').agent, 'antigravity')
  assert.equal(invoke('route codex --fallback opus-5.5').fallback.choice, 'antigravity claude-opus-5-5')
})

test('offline catalog identifies every affected seat without changing a saved plan', t => {
  const {invoke, catalogs} = setup(t)
  catalogs(available)
  const preview = invoke('setup codex')
  invoke('setup codex medium --confirm ' + preview.confirm)
  const before = invoke('read')
  catalogs({...available, claude:'offline'})
  const check = invoke('setup codex')
  assert.equal(check.state, 'needs-attention')
  assert.equal(check.confirm, undefined)
  assert.equal(check.sha256, before.sha256)
  assert.equal(check.budget, before.budget)
  assert.equal(check.routes.length, 2)
  assert.ok(check.routes.every(r => r.agent !== 'claude'))
  assert.ok(check.warnings.some(w => w.includes('claude')))
  assert.deepEqual(check.roles, before.roles)
  assert.deepEqual(check.unavailable.map(u => [u.label, u.seat]), [
    ['arena runners', 2],
  ])
  for (const u of check.unavailable) {
    assert.match(u.reason, /model_catalog_unavailable/)
    assert.equal(u.choice, before.roles[u.label][u.seat - 1])
    assert.ok(u.alternatives.length > 0)
    assert.ok(u.alternatives.every(c => !c.startsWith('claude')))
  }
  assert.equal(invoke(['route', 'codex', '--role', 'bug-fix', 'current-cli']).sha256, before.sha256)
  assert.equal(invoke(['route', 'codex', '--role', 'interrogate reviewers', 'peer-1']).agent, 'antigravity')
  assert.equal(invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'peer-1']).agent, 'antigravity')
  assert.throws(() => invoke(['route', 'codex', '--role', 'arena runners', 'claude']), /model_catalog_unavailable/)
  assert.throws(() => invoke('setup codex custom', before.markdown), /model_catalog_unavailable/)
  assert.deepEqual(invoke('read'), before)
  catalogs(available)
  assert.equal(invoke('setup codex').state, 'unchanged')
})

test('catalog diagnostics keep safe error codes and refuse plans with no working hosts', t => {
  const {invoke, catalogs} = setup(t)
  catalogs({...available, claude:'runtime_unavailable'})
  const preview = invoke('setup codex')
  assert.ok(preview.warnings.some(w => w.includes('runtime_unavailable')))
  assert.doesNotMatch(JSON.stringify(preview), /private provider details/)
  catalogs({codex:'offline'})
  assert.throws(() => invoke('setup codex'), /codex.*model_catalog_unavailable/)
  assert.equal(invoke('read').sha256, 'missing')
})

test('the ordered judge pool rejects self-aliases and defaults-only hosts, classifies static vs dynamic catalogs, and is not a parallel panel', t => {
  const {invoke, catalogs} = setup(t)
  catalogs({
    ...available,
    antigravity: [model('gemini-4-neon'), {id:'claude-opus-5-5', efforts:[{value:'high'}], isDefault:false}],
  })
  const preview = invoke('setup codex')
  const saved = invoke('setup codex medium --confirm ' + preview.confirm)
  for (const invalid of ['auto', 'inherit-parent', 'current-cli', 'zcode']) {
    const bad = invoke('read').markdown.replace(/^arena cross-judge pool: .*$/m, 'arena cross-judge pool: ' + invalid)
    assert.throws(() => invoke('setup codex custom', bad), /Invalid judge/)
  }
  const bareJudge = invoke('read').markdown.replace(/^arena cross-judge pool: .*$/m,
    'arena cross-judge pool: antigravity, claude')
  const barePreview = invoke('setup codex custom', bareJudge)
  assert.equal(barePreview.state, 'preview')
  assert.ok(!barePreview.warnings.some(w => w.includes('Check Arena before fan-out')))
  const custom = invoke('read').markdown.replace(/^arena cross-judge pool: .*$/m,
    'arena cross-judge pool: antigravity gemini-4-neon high, antigravity gemini-4-neon medium')
  const next = invoke('setup codex custom', custom)
  assert.ok(!next.warnings.some(w => w.includes('arena cross-judge pool') && w.includes('parallel')))
  assert.deepEqual(invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'peer-1']).judge, {kind:'static', vendor:'Anthropic'})
  assert.deepEqual(invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'peer-2']).judge, {kind:'dynamic', vendor:null})
  assert.equal(saved.budgetAffects, 0)
})

test('repeated panel aliases name the required parent model and seat count', t => {
  const {home, catalogs, invoke} = setup(t)
  catalogs(available)
  official(home, 'cursor', 'arena runners: auto, inherit-parent, auto\ninterrogate reviewers: inherit-parent, inherit-parent\n')
  const preview = invoke('setup codex')
  assert.ok(preview.warnings.some(w => w.includes('arena runners') && w.includes('3') && w.includes('codex (parent model)')))
  assert.ok(preview.warnings.some(w => w.includes('interrogate reviewers') && w.includes('2') && w.includes('codex (parent model)')))
  invoke('setup codex medium --confirm ' + preview.confirm)
  const next = invoke('setup antigravity')
  assert.equal(next.state, 'unchanged')
  assert.ok(next.warnings.some(w => w.includes('arena runners') && w.includes('antigravity (parent model)')))
})

test('setup previews current-cli single roles, peer-1/peer-2 triad complement reviewers, and cross-vendor judges', t => {
  const {invoke, catalogs} = setup(t)
  catalogs({...available, omp:[{id:'deepseek/deepseek-flash', efforts:[], isDefault:false}]})
  const preview = invoke('setup codex')
  assert.equal(preview.state, 'preview')
  assert.equal(preview.expected, 'missing')
  assert.equal(preview.budget, 'medium')
  assert.equal(preview.budgetAffects, 0)
  assert.equal(Object.keys(preview.roles).length, 9)
  assert.equal(Object.values(preview.roles).flat().length, 12)
  assert.equal(preview.routes.length, 3)
  assert.deepEqual(preview.roles['arena runners'], ['codex','claude'])
  assert.deepEqual(preview.roles['interrogate reviewers'], ['peer-1','peer-2'])
  assert.deepEqual(preview.roles['arena cross-judge pool'], ['peer-1','peer-2'])
  for (const [budget] of [['large','xhigh'],['medium','high'],['small','medium']]) {
    const proposal = invoke('setup codex ' + budget)
    assert.equal(proposal.budgetAffects, 0)
    for (const label of ['feature, refactoring', 'bug-fix', 'perf-issue', 'hillclimb', 'judgment and prose', 'swarm workers']) {
      assert.deepEqual(proposal.roles[label], ['current-cli'])
    }
    assert.deepEqual(proposal.roles['arena cross-judge pool'], ['peer-1', 'peer-2'])
  }
  assert.equal(invoke('read').sha256, 'missing')
  assert.match(preview.confirm, /^[a-f0-9]{64}$/)
  assert.throws(() => invoke('setup codex large --confirm ' + preview.confirm), /changed/)
  assert.throws(() => invoke('setup claude medium --confirm ' + preview.confirm), /changed/)
  assert.equal(invoke('read').sha256, 'missing')
  const saved = invoke('setup codex medium --confirm ' + preview.confirm)
  assert.equal(saved.state, 'saved')
  assert.equal(invoke('read').sha256, saved.sha256)
  assert.deepEqual(invoke('read').roles, preview.roles)
  assert.deepEqual(invoke(['route', 'codex', '--role', 'bug-fix', 'current-cli']).agent, 'codex')
  assert.deepEqual(invoke(['route', 'claude', '--role', 'bug-fix', 'current-cli']).agent, 'claude')
  assert.deepEqual(invoke(['route', 'antigravity', '--role', 'bug-fix', 'current-cli']).agent, 'antigravity')
  assert.deepEqual(invoke(['route', 'omp', '--role', 'bug-fix', 'current-cli']).agent, 'omp')
  assert.throws(() => invoke('route zcode --role bug-fix current-cli'), /unavailable.*zcode/)
  assert.deepEqual([
    invoke(['route', 'codex', '--role', 'interrogate reviewers', 'peer-1']).agent,
    invoke(['route', 'codex', '--role', 'interrogate reviewers', 'peer-2']).agent,
  ], ['claude', 'antigravity'])
  assert.deepEqual([
    invoke(['route', 'claude', '--role', 'interrogate reviewers', 'peer-1']).agent,
    invoke(['route', 'claude', '--role', 'interrogate reviewers', 'peer-2']).agent,
  ], ['codex', 'antigravity'])
  assert.deepEqual([
    invoke(['route', 'antigravity', '--role', 'interrogate reviewers', 'peer-1']).agent,
    invoke(['route', 'antigravity', '--role', 'interrogate reviewers', 'peer-2']).agent,
  ], ['codex', 'claude'])
  assert.deepEqual([
    invoke(['route', 'omp', '--role', 'interrogate reviewers', 'peer-1']).agent,
    invoke(['route', 'omp', '--role', 'interrogate reviewers', 'peer-2']).agent,
  ], ['codex', 'claude'])
  assert.deepEqual(invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'peer-1']), {
    agent:'claude', model:null, effort:null, judge:{kind:'static', vendor:'Anthropic'}, release, sha256:saved.sha256,
  })
  assert.deepEqual(invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'peer-2']), {
    agent:'antigravity', model:null, effort:null, judge:{kind:'static', vendor:'Google'}, release, sha256:saved.sha256,
  })
  assert.equal(invoke('setup codex').state, 'unchanged')
  assert.equal(invoke('setup claude medium').confirm, undefined)
  const zcodeCheck = invoke('setup zcode')
  assert.equal(zcodeCheck.state, 'needs-attention')
  assert.equal(zcodeCheck.unavailable.filter(u => u.choice === 'current-cli').length, 6)
  assert.equal(invoke('setup codex small').state, 'preview')
  assert.equal(invoke('read').sha256, saved.sha256)
})

test('setup rejects stale approval and reports unavailable saved choices without a new proposal', t => {
  const {invoke, write, catalogs, register} = setup(t)
  catalogs(available)
  const preview = invoke('setup codex')
  catalogs({...available, antigravity:'offline'})
  assert.throws(() => invoke('setup codex medium --confirm ' + preview.confirm), /changed/)
  assert.equal(invoke('read').sha256, 'missing')
  catalogs(available)
  const settings = write(markdown.replaceAll('codex example high','codex gpt-6.3-astra high')
    .replace('antigravity example high','antigravity gemini-4-neon high')
    .replace('swarm workers: zcode','swarm workers: codex')
    .replace(', omp',', antigravity gemini-4-neon'))
  assert.throws(() => invoke('setup codex medium --confirm ' + preview.confirm), /changed/)
  assert.deepEqual(invoke('setup codex').roles, settings.roles)
  assert.equal(invoke('setup codex').budgetAffects, 3)
  const small = invoke('setup codex small')
  assert.deepEqual(small.roles['bug-fix'], ['auto'])
  assert.deepEqual(small.roles['arena runners'], ['codex gpt-6.3-astra low', 'antigravity gemini-4-neon'])
  assert.deepEqual(small.roles['arena cross-judge pool'], ['antigravity gemini-4-neon medium'])
  catalogs({...available, codex:[model('gpt-6.3-astra', ['low','medium'])]})
  const unsupported = invoke('setup codex')
  assert.equal(unsupported.state, 'needs-attention')
  assert.ok(unsupported.unavailable.some(u => u.choice === 'codex gpt-6.3-astra high' && /Unsupported effort/.test(u.reason)))
  assert.throws(() => invoke(['route', 'codex', '--role', 'feature, refactoring', 'codex', 'gpt-6.3-astra', 'high']), /Unsupported effort/)
  catalogs({...available, codex:[model('xai/grok-4')]})
  const disallowedDefault = invoke('setup codex')
  assert.equal(disallowedDefault.state, 'needs-attention')
  assert.ok(disallowedDefault.unavailable.some(u => u.label === 'bug-fix' && /default|unavailable/i.test(u.reason)))
  assert.throws(() => invoke(['route', 'codex', '--role', 'bug-fix', 'auto']), /default|unavailable/i)
  catalogs({codex:available.codex})
  const missing = invoke('setup codex')
  assert.equal(missing.state, 'needs-attention')
  assert.ok(missing.unavailable.some(u => u.label === 'hillclimb' && /unavailable/i.test(u.reason)))
  assert.throws(() => invoke('setup grok'), /unavailable/i)
  assert.equal(invoke(['route', 'zcode', '--role', 'bug-fix', 'auto']).agent, 'codex')
  catalogs({})
  assert.throws(() => invoke(['route', 'zcode', '--role', 'bug-fix', 'auto']), /unavailable/i)
  catalogs({codex:available.codex})
  assert.throws(() => invoke('setup codex xl'), /budget/i)
  register({hosts:['claude']})
  assert.throws(() => invoke('setup codex'), /unavailable/i)
  assert.equal(invoke('read').sha256, settings.sha256)
})

test('setup keeps custom entries, validates custom proposals and preserves existing bytes on repeat', t => {
  const {invoke, write, catalogs} = setup(t)
  catalogs({...available, omp:[model('vendor/id', [])]})
  const valid = markdown
    .replace('codex example high','codex gpt-6.3-astra high')
    .replace('codex example high','codex gpt-6.3-astra high')
    .replace('antigravity example high','antigravity gemini-4-neon high')
  assert.throws(() => invoke('setup codex custom', valid), /unavailable in Orca: zcode/)
  const before = write(('# personal\n' + valid.replace('swarm workers: zcode','swarm workers: codex')).replaceAll('\n','\r\n'))
  assert.equal(invoke('setup codex').sha256, before.sha256)
  assert.equal(invoke('setup codex medium').state, 'unchanged')
  assert.deepEqual(invoke('read'), before)
  assert.throws(() => invoke('setup codex custom', markdown), /example/)
  const custom = before.markdown.replace('bug-fix: auto','bug-fix: claude claude-sonnet-5-5 high')
  const proposal = invoke('setup codex custom', custom)
  assert.equal(proposal.state, 'preview')
  assert.deepEqual(invoke('read'), before)
  const apply = 'setup codex custom --confirm ' + proposal.confirm
  assert.throws(() => invoke(apply, custom.replace('high\r\n','low\r\n')), /changed/)
  write(custom.replace('high\r\n','medium\r\n'), before.sha256)
  assert.throws(() => invoke(apply, custom), /changed/)
  assert.equal(invoke('setup codex').state, 'unchanged')
})

test('setup only recommends healthy installed models, respects ceilings on pinned seats and warns about a single vendor', t => {
  const {invoke, write, register, catalogs} = setup(t)
  register({hosts:['zcode','codex','omp']})
  catalogs({codex:[model('gpt-6.3-astra',['medium','low'])], omp:[model('xai/grok-4')]})
  assert.throws(() => invoke('setup zcode large'), /unavailable.*zcode/)
  const one = invoke('setup codex large')
  assert.deepEqual(one.roles['bug-fix'], ['current-cli'])
  assert.deepEqual(one.roles['arena cross-judge pool'], ['codex'])
  assert.ok(one.warnings.some(message => /Arena/.test(message)))
  assert.ok(one.routes.every(r => r.agent === 'codex'))
  catalogs({omp:[{id:'deepseek/deepseek-flash',efforts:[]}]})
  const ompOnly = invoke('setup omp')
  assert.deepEqual(ompOnly.roles['bug-fix'], ['current-cli'])
  assert.deepEqual(ompOnly.roles['arena cross-judge pool'], ['omp'])
  assert.ok(ompOnly.warnings.some(message => /Arena/.test(message)))
  catalogs({omp:[model('cursor/foo')]})
  assert.throws(() => invoke('setup zcode'), /No supported/)
  assert.equal(invoke('read').sha256, 'missing')
  catalogs({codex:[model('gpt-6.3-astra',['xhigh'])]})
  assert.equal(invoke('setup codex small').budgetAffects, 0)
  write(markdown.replaceAll('codex example high','codex gpt-6.3-astra xhigh')
    .replace('hillclimb: claude','hillclimb: codex')
    .replace('judgment and prose: antigravity','judgment and prose: codex')
    .replace(', omp',', codex')
    .replace('antigravity example high','codex gpt-6.3-astra xhigh')
    .replace('swarm workers: zcode','swarm workers: codex'))
  assert.throws(() => invoke('setup codex small'), /No supported effort for this budget/)
})

test('two writers with the same revision can publish only one change', async t => {
  const {invoke, write, cli} = setup(t)
  const {sha256} = write()
  const choices = ['large (xhigh)', 'small (medium)'].map(label => markdown.replace('medium (high)', label))
  const results = await Promise.allSettled(choices.map(input => {
    const result = promisify(execFile)(process.execPath, [cli, 'write', '--expected', sha256])
    result.child.stdin.end(input)
    return result
  }))
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
  assert.match(results.find(r => r.status === 'rejected').reason.stderr, /changed|lock/)
  assert.equal(invoke('read').markdown, choices[results.findIndex(r => r.status === 'fulfilled')])
})

test('unlinked read ignores other configurations and concurrent edits lose no data', t => {
  const {home, invoke, write} = setup(t)
  const other = join(home, '.cursor', 'rules')
  mkdirSync(other, {recursive:true})
  const official = join(other, 'pstack-models.mdc')
  writeFileSync(official, 'private')
  assert.deepEqual(invoke('read'), {sha256:'missing', markdown:null})
  assert.throws(() => invoke('route codex auto'), /setup-pstack/)
  const initial = write()
  assert.equal(initial.sha256, createHash('sha256').update(markdown).digest('hex'))
  assert.deepEqual(invoke('read'), initial)
  assert.throws(() => write(), /changed/)
  const updated = markdown.replace('medium (high)', 'large (xhigh)')
  write(updated, initial.sha256)
  assert.throws(() => write(markdown, initial.sha256), /changed/)
  assert.equal(invoke('read').markdown, updated)
  assert.throws(() => invoke('read ' + official), /usage/i)
  assert.equal(readFileSync(official, 'utf8'), 'private')
})

test('fail closed on malformed settings or a disallowed vendor', t => {
  const {write, invoke} = setup(t)
  for (const bad of ['---\n' + markdown, markdown.replace('medium (high)', 'small (high)'),
    markdown.replace('defaults: 3', 'defaults: 2'), markdown + 'bug-fix: auto\n',
    markdown.replace('bug-fix: auto', ''), ...['grok grok-4','codex xai/Grok4','omp cursor/foo','../other','auto high','current-cli example high','current-cli high','omp ../id']
      .map(value => markdown.replace('bug-fix: auto', 'bug-fix: ' + value))]) {
    assert.throws(() => write(bad), /invalid/i)
  }
  assert.equal(invoke('read').sha256, 'missing')
})

test('installation state and config cannot be redirected', t => {
  const {home, root, invoke, write, register} = setup(t)
  for (const change of [{release:'b'.repeat(64)}, {owner:'other'}, {hosts:['grok']}]) {
    register(change)
    assert.throws(() => invoke('read'), /registration/)
  }
  register({hosts:[]})
  assert.throws(() => invoke('read'), /registration/)
  assert.throws(() => write(), /registration/)
  assert.throws(() => invoke('route codex auto'), /registration/)
  register()
  const lock = join(root, '.install.lock')
  writeFileSync(lock, '')
  assert.throws(() => invoke('read'), /lock/)
  assert.throws(() => write(), /lock/)
  rmSync(lock)
  const dir = join(root, 'config')
  const external = join(home, 'external')
  mkdirSync(external)
  symlinkSync(external, dir, 'junction')
  assert.throws(() => write(), /unsafe/i)
  rmSync(dir)
  mkdirSync(dir)
  const file = join(home, 'other')
  writeFileSync(file, markdown)
  linkSync(file, join(dir, 'pstack-models.md'))
  assert.throws(() => invoke('read'), /unsafe/i)
  assert.throws(() => write(), /unsafe/i)
})

test('route requires --role or --named and intersects registration, role values, installed agents, live catalog and efforts', t => {
  const {invoke, write, register} = setup(t)
  const {sha256} = write()
  assert.deepEqual(invoke(['route', 'claude', '--role', 'feature, refactoring', 'codex', 'example', 'high']), {agent:'codex', model:'example', effort:'high', release, sha256})
  assert.deepEqual(invoke(['route', 'codex', '--role', 'bug-fix', 'auto']), {agent:'codex', model:null, effort:null, release, sha256})
  assert.deepEqual(invoke(['route', 'codex', '--role', 'perf-issue', 'inherit-parent']), {agent:'codex', model:null, effort:null, release, sha256})
  assert.deepEqual(invoke(['route', 'codex', '--role', 'arena runners', 'omp']), {agent:'omp', model:null, effort:null, release, sha256})
  assert.deepEqual(invoke(['route', 'omp', '--role', 'bug-fix', 'auto']), {agent:'omp', model:null, effort:null, release, sha256})
  assert.deepEqual(invoke(['route', 'zcode', '--role', 'bug-fix', 'auto']), {agent:'codex', model:null, effort:null, release, sha256})
  assert.equal(invoke(['route', 'zcode', '--role', 'feature, refactoring', 'codex', 'example', 'high']).agent, 'codex')
  assert.deepEqual(invoke('route claude --named antigravity'), {agent:'antigravity', model:null, effort:null, release, sha256})
  assert.deepEqual(invoke('route claude --named codex'), {agent:'codex', model:null, effort:null, release, sha256})
  for (const args of [
    'grok auto',
    'codex auto',
    'codex --named zcode',
    'codex --named peer-1',
    'codex --named antigravity example',
    ['route', 'codex', '--role', 'bug-fix', 'grok'],
    ['route', 'codex', '--role', 'swarm workers', 'zcode'],
    ['route', 'codex', '--role', 'bug-fix', 'claude'],
    ['route', 'codex', '--role', 'arena cross-judge pool', 'inherit-parent'],
    ['route', 'codex', '--role', 'feature, refactoring', 'codex', 'other'],
  ]) {
    assert.throws(() => invoke(Array.isArray(args) ? args : 'route ' + args), /Role required|invalid|unavailable|configured|Disallowed|Usage/i)
  }
  const updated = write(markdown.replace('codex example high','codex example low').replace('hillclimb: claude', 'hillclimb: codex not-listed').replace('omp', 'omp vendor/id'), sha256)
  assert.equal(invoke(['route', 'codex', '--role', 'arena runners', 'omp', 'vendor/id']).model, 'vendor/id')
  assert.throws(() => invoke(['route', 'codex', '--role', 'feature, refactoring', 'codex', 'example', 'low']), /effort/)
  assert.throws(() => invoke(['route', 'codex', '--role', 'hillclimb', 'codex', 'not-listed']), /unavailable/)
  register({hosts:['codex']})
  assert.equal(invoke(['route', 'codex', '--role', 'arena runners', 'omp', 'vendor/id']).agent, 'omp')
})

function official(home, source, text) {
  const folder = join(home, '.' + source, 'rules')
  mkdirSync(folder, {recursive:true})
  const path = join(folder, source === 'cursor' ? 'pstack-models.mdc' : 'pstack-models.md')
  writeFileSync(path, text)
  return path
}

const cursorRule = [
  '---', 'description: original', 'alwaysApply: true', '---',
  '# defaults: 3', '# budget: small (medium)', 'bug-fix: inherit-parent',
  'feature, refactoring: gpt-6.3-astra-medium',
  'arena runners: auto, auto, auto', 'arena cross-judge pool: inherit-parent',
  'swarm workers: gemini-4-neon-low', 'hillclimb: missing-model-high',
].join('\r\n')

test('ordinary Cursor rules stay unlinked and switching a saved role requires confirmation', t => {
  const {home, catalogs, invoke} = setup(t)
  catalogs(available)
  const path = official(home, 'cursor', 'bug-fix: gpt-6.3-astra-high\n')
  const fresh = invoke('setup codex')
  invoke('setup codex medium --confirm ' + fresh.confirm)
  writeFileSync(path, 'bug-fix: auto\n')
  const initial = invoke('read')
  assert.deepEqual(initial.roles['bug-fix'], ['current-cli'])
  assert.equal(initial.sha256, fresh.sha256)
  const legacy = initial.markdown.replace('bug-fix: current-cli', 'bug-fix: inherit-parent')
  const pin = invoke('setup codex custom', legacy)
  invoke('setup codex custom --confirm ' + pin.confirm, legacy)
  assert.equal(invoke('setup codex').state, 'unchanged')
  const change = invoke('setup codex custom', initial.markdown)
  assert.equal(change.state, 'preview')
  assert.deepEqual(invoke('read').roles['bug-fix'], ['inherit-parent'])
  invoke('setup codex custom --confirm ' + change.confirm, initial.markdown)
  assert.deepEqual(invoke('read'), initial)
})

test('setup shares compatible official fields across hosts and stores only Orca differences', t => {
  const {home, root, catalogs, invoke} = setup(t)
  catalogs(available)
  const path = official(home, 'cursor', cursorRule)
  const fresh = invoke('setup codex')
  for (const label of ['bug-fix', 'feature, refactoring', 'swarm workers']) {
    assert.deepEqual(fresh.roles[label], ['current-cli'])
    assert.ok(fresh.differences.includes(label))
  }
  const preview = invoke('setup codex cursor')
  assert.equal(preview.budget, 'small')
  assert.equal(preview.sources['bug-fix'], 'cursor')
  assert.deepEqual(preview.roles['arena runners'], ['auto','auto','auto'])
  assert.deepEqual(preview.roles['feature, refactoring'], ['codex gpt-6.3-astra medium'])
  assert.deepEqual(preview.roles['swarm workers'], ['antigravity gemini-4-neon low'])
  assert.ok(preview.warnings.some(w => /arena cross-judge pool.*inherit-parent/.test(w)))
  assert.ok(preview.warnings.some(w => /hillclimb.*missing-model/.test(w)))
  assert.equal(invoke('read').sha256, 'missing')
  const apply = 'setup codex cursor --confirm ' + preview.confirm
  writeFileSync(path, cursorRule.replace('inherit-parent', 'auto'))
  assert.throws(() => invoke(apply), /changed/i)
  writeFileSync(path, cursorRule)
  const saved = invoke(apply)
  assert.equal(saved.state, 'saved')
  const privatePath = join(root, 'config/pstack-models.md')
  const disk = readFileSync(privatePath, 'utf8')
  assert.doesNotMatch(disk, /^bug-fix: inherit-parent|auto, auto|gemini-4-neon low|missing-model/m)
  assert.equal(invoke('setup claude').state, 'unchanged')
  assert.equal(invoke(['route', 'claude', '--role', 'bug-fix', 'inherit-parent']).agent, 'claude')
  assert.equal(invoke(['route', 'codex', '--role', 'swarm workers', 'antigravity', 'gemini-4-neon', 'low']).sha256, saved.sha256)
  assert.equal(readFileSync(path, 'utf8'), cursorRule)
  writeFileSync(path, cursorRule.replace('inherit-parent', 'auto'))
  assert.deepEqual(invoke('read').roles['bug-fix'], ['auto'])
  assert.notEqual(invoke('read').sha256, saved.sha256)
  assert.throws(() => invoke(['route', 'codex', '--role', 'bug-fix', 'inherit-parent']), /configured/)
  assert.equal(readFileSync(privatePath, 'utf8'), disk)
})

test('source conflicts require a choice once, preserve existing Orca overrides and isolate bad roles', t => {
  const {home, catalogs, invoke} = setup(t)
  catalogs(available)
  official(home, 'cursor', cursorRule)
  const claude = official(home, 'claude', '# budget: medium (high)\nbug-fix: sonnet high\n')
  const first = invoke('setup codex')
  assert.equal(first.state, 'choose-source')
  assert.deepEqual(first.conflicts, ['budget'])
  assert.equal(invoke('read').sha256, 'missing')
  const preview = invoke('setup codex claude')
  assert.deepEqual(preview.roles['bug-fix'], ['claude claude-sonnet-5-5 high'])
  assert.deepEqual(preview.roles['swarm workers'], ['current-cli'])
  const saved = invoke('setup codex claude --confirm ' + preview.confirm)
  assert.equal(saved.state, 'saved')
  assert.equal(invoke('setup codex').state, 'unchanged')
  writeFileSync(claude, '# budget: medium (high)\nbug-fix: malicious token here\n')
  const read = invoke('read')
  assert.deepEqual(read.roles['bug-fix'], [])
  assert.ok(read.warnings.some(w => /bug-fix/.test(w)))
  assert.equal(invoke(['route', 'claude', '--role', 'swarm workers', 'current-cli']).agent, 'claude')
  assert.equal(invoke(['route', 'codex', '--role', 'perf-issue', 'current-cli']).agent, 'codex')
  assert.throws(() => invoke('route codex --role bug-fix claude claude-sonnet-5-5 high'), /configured/)
  assert.equal(invoke('setup codex').state, 'preview')
})

test('private table wins, unsafe rules and ambiguous models never supply a route', t => {
  const {home, invoke, write, catalogs} = setup(t)
  catalogs({...available, antigravity:[...available.antigravity, model('claude-sonnet-5-5')]})
  official(home, 'cursor', 'bug-fix: claude-sonnet-5-5-high\nperf-issue: auto\nperf-issue: auto\n')
  symlinkSync(join(home, '.cursor'), join(home, '.claude'), 'junction')
  const first = invoke('setup codex cursor')
  assert.ok(first.warnings.some(w => /bug-fix.*ambiguous/i.test(w)))
  assert.ok(first.warnings.some(w => /perf-issue.*duplicate/i.test(w)))
  assert.ok(first.warnings.some(w => /claude.*unsafe/i.test(w)))
  const saved = write(markdown
    .replaceAll('codex example high','codex gpt-6.3-astra high')
    .replace('antigravity example high','antigravity gemini-4-neon high')
    .replace(', omp',', antigravity gemini-4-neon')
    .replace('swarm workers: zcode','swarm workers: codex')
    .replace('judgment and prose: antigravity','judgment and prose: codex'))
  const checked = invoke('setup codex')
  assert.equal(checked.state, 'unchanged')
  assert.equal(checked.sources['bug-fix'], 'orca')
  assert.ok(checked.differences.includes('bug-fix'))
  assert.equal(checked.sha256, saved.sha256)
})

test('bare-host judges route with static vendor metadata while legacy v0.5 pinned judges warn without silent rewrite and peer judges forbid self-fallback', t => {
  const {root, invoke, catalogs} = setup(t)
  catalogs(available)
  const dir = join(root, 'config')
  mkdirSync(dir, {recursive: true})
  const bare = [
    '# defaults: 3',
    '# budget: medium (high)',
    'feature, refactoring: codex',
    'bug-fix: codex',
    'perf-issue: codex',
    'hillclimb: codex',
    'judgment and prose: codex',
    'arena runners: codex, claude',
    'arena cross-judge pool: claude',
    'swarm workers: codex',
    'interrogate reviewers: codex, claude',
    '',
  ].join('\n')
  writeFileSync(join(dir, 'pstack-models.md'), bare)
  const expectedSha = createHash('sha256').update(bare).digest('hex')
  assert.deepEqual(invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'claude']), {
    agent: 'claude', model: null, effort: null, judge: { kind: 'static', vendor: 'Anthropic' }, release, sha256: expectedSha,
  })
  assert.equal(invoke('setup codex').state, 'unchanged')

  const legacyPinned = bare.replace('arena cross-judge pool: claude', 'arena cross-judge pool: antigravity gemini-4-neon high, claude claude-sonnet-5-5 high')
  const preview = invoke('setup codex custom', legacyPinned)
  assert.equal(preview.state, 'preview')
  const saved = invoke('setup codex custom --confirm ' + preview.confirm, legacyPinned)
  assert.equal(saved.state, 'saved')
  const checkLegacy = invoke('setup codex')
  assert.equal(checkLegacy.state, 'unchanged')
  assert.deepEqual(checkLegacy.legacyPinned, ['arena cross-judge pool'])
  assert.ok(checkLegacy.warnings.some(w => /override Orca Settings > Agents.*peer-1, peer-2/i.test(w)))
  assert.equal(invoke('read').markdown, legacyPinned)

  const peerJudges = bare
    .replace('arena runners: codex, claude', 'arena runners: codex, codex')
    .replace('interrogate reviewers: codex, claude', 'interrogate reviewers: peer-1, peer-2')
    .replace('arena cross-judge pool: claude', 'arena cross-judge pool: peer-1, peer-2')
  const peerPreview = invoke('setup codex custom', peerJudges)
  invoke('setup codex custom --confirm ' + peerPreview.confirm, peerJudges)
  catalogs({codex: available.codex})
  const soloCheck = invoke('setup codex')
  assert.equal(soloCheck.state, 'needs-attention')
  assert.deepEqual(soloCheck.unavailable.map(u => [u.label, u.seat]), [
    ['arena cross-judge pool', 1],
    ['arena cross-judge pool', 2],
  ])
  assert.equal(invoke(['route', 'codex', '--role', 'interrogate reviewers', 'peer-1']).agent, 'codex')
  assert.throws(() => invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'peer-1']), /No cross-host judge/)
})

test('judge pool recognizes Claude aliases and Zhipu models, rejects unknown-vendor judges, and repair honors requested budget and preserves local disabled', t => {
  const {home, invoke, catalogs} = setup(t)
  catalogs({
    ...available,
    claude: [...available.claude, {id: 'opus', resolvedModel: 'claude-opus-5-5', efforts: [{value: 'medium'}, {value: 'high'}]}],
    omp: [
      {id: 'zhipu-coding-plan/glm-5.4', efforts: []},
      {id: 'acme/mystery-model', efforts: []},
    ],
  })
  official(home, 'cursor', '# budget: medium (high)\narena cross-judge pool: disabled\n')
  const disabledPreview = invoke('setup codex')
  assert.deepEqual(disabledPreview.roles['arena cross-judge pool'], [])
  assert.equal(disabledPreview.sources['arena cross-judge pool'], 'cursor')
  assert.ok(!disabledPreview.warnings.some(w => /disabled unavailable/i.test(w)))

  const knownJudges = [
    '# defaults: 3',
    '# budget: medium (high)',
    'feature, refactoring: codex gpt-6.3-astra high',
    'bug-fix: codex gpt-6.3-astra high',
    'perf-issue: codex',
    'hillclimb: codex',
    'judgment and prose: codex',
    'arena runners: codex, omp acme/mystery-model',
    'arena cross-judge pool: claude opus high, omp zhipu-coding-plan/glm-5.4',
    'swarm workers: codex',
    'interrogate reviewers: codex, claude, omp',
    '',
  ].join('\n')
  const unknownJudge = knownJudges.replace(/^arena cross-judge pool: .*$/m, 'arena cross-judge pool: omp acme/mystery-model')
  assert.throws(() => invoke('setup codex custom', unknownJudge), /Unknown judge vendor/)
  const rulePath = official(home, 'cursor', '# budget: medium (high)\narena cross-judge pool: claude-sonnet-5-5-high\nbug-fix: gpt-6.3-astra-high\n')
  const firstLinked = invoke('setup codex cursor')
  assert.equal(firstLinked.sources['arena cross-judge pool'], 'cursor')
  invoke('setup codex cursor --confirm ' + firstLinked.confirm)
  const customOverride = knownJudges.replace(/^arena cross-judge pool: .*$/m, 'arena cross-judge pool: claude claude-sonnet-5-5 high')
  const overridePreview = invoke('setup codex custom', customOverride)
  invoke('setup codex custom --confirm ' + overridePreview.confirm, customOverride)
  writeFileSync(rulePath, '# budget: medium (high)\narena cross-judge pool: inherit-parent\nbug-fix: gpt-6.3-astra-high\n')
  const repairedSmall = invoke('setup codex small')
  assert.equal(repairedSmall.state, 'preview')
  assert.equal(repairedSmall.budget, 'small')
  assert.deepEqual(repairedSmall.roles['bug-fix'], ['codex gpt-6.3-astra medium'])
  assert.deepEqual(repairedSmall.roles['arena cross-judge pool'], ['peer-1', 'peer-2'])

  const localDisabled = knownJudges.replace(/^arena cross-judge pool: .*$/m, 'arena cross-judge pool: disabled')
  writeFileSync(rulePath, '# budget: medium (high)\nbug-fix: gpt-6.3-astra-high\n')
  const disablePreview = invoke('setup codex custom', localDisabled)
  invoke('setup codex custom --confirm ' + disablePreview.confirm, localDisabled)
  writeFileSync(rulePath, '# budget: medium (high)\nbug-fix: missing-model-high\n')
  const repairedKeepDisabled = invoke('setup codex')
  assert.equal(repairedKeepDisabled.state, 'preview')
  assert.deepEqual(repairedKeepDisabled.roles['bug-fix'], ['current-cli'])
  assert.deepEqual(repairedKeepDisabled.roles['arena cross-judge pool'], [])

  const customPreview = invoke('setup codex custom', knownJudges)
  assert.equal(customPreview.state, 'preview')
  assert.ok(!customPreview.warnings.some(w => /Check Arena before fan-out/.test(w)))
  invoke('setup codex custom --confirm ' + customPreview.confirm, knownJudges)
  assert.equal(invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'claude', 'opus', 'high']).model, 'opus')
  assert.equal(invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'omp', 'zhipu-coding-plan/glm-5.4']).model, 'zhipu-coding-plan/glm-5.4')
  assert.throws(() => invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'omp', 'acme/mystery-model']), /not configured|Unknown judge vendor/)
  assert.equal(invoke(['route', 'codex', '--role', 'arena runners', 'omp', 'acme/mystery-model']).model, 'acme/mystery-model')
})

test('only initiators need entries, and installed IDs govern setup, named and configured routes', t => {
  const {invoke, enroll, catalogs} = setup(t)
  enroll(['codex'])
  catalogs({'new-agent':[], cursor:[], grok:[], copilot:[model('gpt-6')], codex:available.codex,
    auto:[], 'peer-1':[], 'inherit-parent':[], 'current-cli':[], '--flag':[], '../escape':[], 'a b':[], disabled:[]})
  const plan = invoke('setup codex')
  assert.deepEqual(plan.targets, ['codex','copilot','cursor','grok','new-agent'])
  assert.ok(plan.routes.every(r => !['cursor','grok'].includes(r.agent)))
  invoke('setup codex medium --confirm ' + plan.confirm)
  const custom = invoke('read').markdown.replace('arena runners: codex, copilot', 'arena runners: grok, cursor, new-agent, copilot')
  const preview = invoke('setup codex custom', custom)
  invoke('setup codex custom --confirm ' + preview.confirm, custom)
  for (const id of ['grok','cursor','new-agent','copilot']) {
    const named = invoke('route codex --named ' + id)
    assert.deepEqual(named, invoke(['route','codex','--role','arena runners',id]))
    assert.deepEqual([named.agent,named.model,named.effort], [id,null,null])
  }
  assert.throws(() => invoke('route copilot --named codex'), /not registered/)
  assert.throws(() => invoke('setup codex custom', custom.replace('new-agent', 'new-agent gpt-6')), /host default/)
  assert.throws(() => invoke('setup codex custom', custom.replace(/arena cross-judge pool:.*/, 'arena cross-judge pool: new-agent')), /Invalid judge/)
  catalogs({codex:available.codex, copilot:'offline'})
  assert.throws(() => invoke('route codex --named copilot'), /model_catalog_unavailable/)
  assert.throws(() => invoke('route codex --named new-agent'), /unavailable.*new-agent/)
})
