import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'
import { copyFileSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { portableKey, supportedHosts } from '../runtime/execution.mjs'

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

function setup(t) {
  const home = mkdtempSync(join(tmpdir(), 'models test '))
  t.after(() => rmSync(home, {recursive: true, force: true}))
  const root = join(home, '.parkth1026-pstack-orca')
  const runtime = join(root, 'releases', release, 'runtime')
  mkdirSync(runtime, {recursive: true})
  const cli = join(runtime, 'models.mjs')
  copyFileSync(new URL('../runtime/models.mjs', import.meta.url), cli)
  copyFileSync(new URL('../runtime/shared.mjs', import.meta.url), join(runtime, 'shared.mjs'))
  copyFileSync(new URL('../runtime/execution.mjs', import.meta.url), join(runtime, 'execution.mjs'))
  for (const file of ['integrity.mjs', 'lock.mjs'])
    copyFileSync(new URL('../runtime/' + file, import.meta.url), join(runtime, file))
  const register = (changes = {}) => writeFileSync(join(root, '.hosts.json'),
    JSON.stringify({owner: 'parkth1026/pstack-orca', hosts, release, ...changes}))
  register()
  const fake = join(home, 'orca.cjs')
  const catalogs = (data) => writeFileSync(join(home, 'catalogs.json'), JSON.stringify(data))
  writeFileSync(fake, `
    const assert = require('node:assert/strict')
    require('node:child_process').execFileSync = (exe, args) => {
      assert.equal(exe, 'test-orca')
      assert.deepEqual(args.slice(-3), ['--worktree', 'current', '--json'])
      const agent = args[3]
      const path = require('node:path').join(__dirname, 'catalogs.json')
      if (require('node:fs').existsSync(path)) {
        const table = JSON.parse(require('node:fs').readFileSync(path))
        assert.ok(['installed', 'models'].includes(args[1]))
        if (args[1] === 'models') assert.ok(['codex','claude','omp','antigravity','copilot','muse','pi'].includes(agent) && table[agent])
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
      encoding:'utf8', input, env:{...process.env, USERPROFILE:home, HOME:home, ORCA_AGENT_SESSION_ID:'test-session', ORCA_CLI_COMMAND:'test-orca'}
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

test('every registered Orca agent can route to its own defaults in a matching session', t => {
  const {invoke, register, enroll, catalogs} = setup(t)
  assert.equal(new Set(supportedHosts).size, 47)
  enroll(supportedHosts)
  catalogs(Object.fromEntries(supportedHosts.map(id => [id, available[id] ?? [model('vendor/id')]])))
  const preview = invoke('setup codex')
  invoke('setup codex medium --confirm ' + preview.confirm)
  for (const id of supportedHosts) {
    const seat = invoke(['route', id, '--role', 'bug-fix', 'inherit-parent'])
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
  assert.throws(() => invoke('setup dsh custom', custom.replace('bug-fix: inherit-parent', 'bug-fix: dsh unknown')), /host default/)
  assert.throws(() => invoke('setup dsh custom', custom.replace('arena cross-judge pool: copilot', 'arena cross-judge pool: aider')), /Invalid judge/)
  assert.throws(() => invoke('setup dsh custom', custom.replace('arena cross-judge pool: copilot', 'arena cross-judge pool: aider gpt-6.3-astra high')), /Invalid judge/)
  catalogs({aider:[]})
  assert.throws(() => invoke(['route', 'dsh', '--role', 'bug-fix', 'inherit-parent']), /unavailable/)
  const only = invoke(['route', 'aider', '--role', 'bug-fix', 'inherit-parent'])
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
  assert.deepEqual(invoke(['route', 'codex', '--role', 'bug-fix', 'inherit-parent']), {agent:'codex', model:null, effort:null, release, sha256:saved.sha256})
  assert.deepEqual(invoke(['route', 'codex', '--role', 'interrogate reviewers', 'peer-1']), {agent:'antigravity', model:null, effort:null, release, sha256:saved.sha256})
  assert.deepEqual(invoke(['route', 'codex', '--role', 'arena cross-judge pool', 'peer-2']), {
    agent:'antigravity', model:null, effort:null, judge:{kind:'static', vendor:'Google'}, release, sha256:saved.sha256,
  })
  assert.throws(() => invoke(['route', 'codex', '--role', 'arena runners', 'claude']), /not configured/)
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
  assert.equal(invoke(['route', 'codex', '--role', 'bug-fix', 'inherit-parent']).sha256, before.sha256)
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
  for (const invalid of ['auto', 'inherit-parent', 'zcode']) {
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

test('repeated panel aliases name the effective host default and seat count', t => {
  const {home, catalogs, invoke} = setup(t)
  catalogs(available)
  official(home, 'cursor', 'arena runners: auto, inherit-parent, auto\ninterrogate reviewers: inherit-parent, inherit-parent\n')
  const preview = invoke('setup codex')
  assert.ok(preview.warnings.some(w => w.includes('arena runners') && w.includes('3') && w.includes('codex (host default)')))
  assert.ok(preview.warnings.some(w => w.includes('interrogate reviewers') && w.includes('2') && w.includes('codex (host default)')))
  invoke('setup codex medium --confirm ' + preview.confirm)
  const next = invoke('setup antigravity')
  assert.equal(next.state, 'unchanged')
  assert.ok(next.warnings.some(w => w.includes('arena runners') && w.includes('antigravity (host default)')))
})

test('setup previews inherit-parent single roles, peer-1/peer-2 triad complement reviewers, and cross-vendor judges', t => {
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
      assert.deepEqual(proposal.roles[label], ['inherit-parent'])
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
  assert.deepEqual(invoke(['route', 'codex', '--role', 'bug-fix', 'inherit-parent']).agent, 'codex')
  assert.deepEqual(invoke(['route', 'claude', '--role', 'bug-fix', 'inherit-parent']).agent, 'claude')
  assert.deepEqual(invoke(['route', 'antigravity', '--role', 'bug-fix', 'inherit-parent']).agent, 'antigravity')
  assert.deepEqual(invoke(['route', 'omp', '--role', 'bug-fix', 'inherit-parent']).agent, 'omp')
  assert.deepEqual(invoke(['route', 'zcode', '--role', 'bug-fix', 'inherit-parent']).agent, 'codex')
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
  assert.equal(zcodeCheck.state, 'unchanged')
  assert.ok(zcodeCheck.warnings.some(w => /zcode is not installed.*fall back to codex/i.test(w)))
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

test('setup only recommends registered and installed models, respects ceilings on pinned seats and warns about a single vendor', t => {
  const {invoke, write, register, catalogs} = setup(t)
  register({hosts:['zcode','codex','omp']})
  catalogs({...available, codex:[model('gpt-6.3-astra',['medium','low'])], omp:[model('xai/grok-4')]})
  const one = invoke('setup zcode large')
  assert.deepEqual(one.roles['bug-fix'], ['inherit-parent'])
  assert.deepEqual(one.roles['arena cross-judge pool'], ['codex'])
  assert.ok(one.warnings.some(message => /Arena/.test(message)))
  assert.ok(one.routes.every(r => r.agent === 'codex'))
  catalogs({omp:[{id:'deepseek/deepseek-flash',efforts:[]}]})
  const ompOnly = invoke('setup omp')
  assert.deepEqual(ompOnly.roles['bug-fix'], ['inherit-parent'])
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
    markdown.replace('bug-fix: auto', ''), ...['grok grok-4','codex xai/Grok4','omp cursor/foo','other','auto high','omp ../id']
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
    'codex --named grok',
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
  assert.throws(() => invoke(['route', 'codex', '--role', 'arena runners', 'omp', 'vendor/id']), /unavailable/)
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

test('setup shares compatible official fields across hosts and stores only Orca differences', t => {
  const {home, root, catalogs, invoke} = setup(t)
  catalogs(available)
  const path = official(home, 'cursor', cursorRule)
  const preview = invoke('setup codex')
  assert.equal(preview.budget, 'small')
  assert.equal(preview.sources['bug-fix'], 'cursor')
  assert.deepEqual(preview.roles['arena runners'], ['auto','auto','auto'])
  assert.deepEqual(preview.roles['feature, refactoring'], ['codex gpt-6.3-astra medium'])
  assert.deepEqual(preview.roles['swarm workers'], ['antigravity gemini-4-neon low'])
  assert.ok(preview.warnings.some(w => /arena cross-judge pool.*inherit-parent/.test(w)))
  assert.ok(preview.warnings.some(w => /hillclimb.*missing-model/.test(w)))
  assert.equal(invoke('read').sha256, 'missing')
  const apply = 'setup codex small --confirm ' + preview.confirm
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
  assert.ok(first.conflicts.includes('budget') && first.conflicts.includes('bug-fix'))
  assert.equal(invoke('read').sha256, 'missing')
  const preview = invoke('setup codex claude')
  assert.deepEqual(preview.roles['bug-fix'], ['claude claude-sonnet-5-5 high'])
  assert.equal(preview.sources['swarm workers'], 'cursor')
  const saved = invoke('setup codex claude --confirm ' + preview.confirm)
  assert.equal(saved.state, 'saved')
  assert.equal(invoke('setup codex').state, 'unchanged')
  writeFileSync(claude, '# budget: medium (high)\nbug-fix: malicious token here\n')
  const read = invoke('read')
  assert.deepEqual(read.roles['bug-fix'], [])
  assert.ok(read.warnings.some(w => /bug-fix/.test(w)))
  assert.equal(invoke(['route', 'claude', '--role', 'swarm workers', 'antigravity', 'gemini-4-neon', 'low']).agent, 'antigravity')
  assert.equal(invoke(['route', 'codex', '--role', 'perf-issue', 'inherit-parent']).agent, 'codex')
  assert.throws(() => invoke('route codex --role bug-fix claude claude-sonnet-5-5 high'), /configured/)
  assert.equal(invoke('setup codex').state, 'preview')
})

test('private table wins, unsafe rules and ambiguous models never supply a route', t => {
  const {home, invoke, write, catalogs} = setup(t)
  catalogs({...available, antigravity:[...available.antigravity, model('claude-sonnet-5-5')]})
  official(home, 'cursor', 'bug-fix: claude-sonnet-5-5-high\nperf-issue: auto\nperf-issue: auto\n')
  symlinkSync(join(home, '.cursor'), join(home, '.claude'), 'junction')
  const first = invoke('setup codex')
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
  const firstLinked = invoke('setup codex')
  assert.equal(firstLinked.sources['arena cross-judge pool'], 'cursor')
  invoke('setup codex medium --confirm ' + firstLinked.confirm)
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
  assert.deepEqual(repairedKeepDisabled.roles['bug-fix'], ['inherit-parent'])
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
