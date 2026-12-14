import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename } from 'node:path'
import { strict as assert } from 'node:assert'
import { install, uninstall } from '../../../skill-placement.mjs'
import { digest } from '../../../runtime/integrity.mjs'

const home = mkdtempSync(join(tmpdir(), 'pstack-runtime-'))
const official = join(home, '.cursor/rules/pstack-models.mdc')
const probe = { liveDelegation: 'NOT_RUN' }

try {
  for (const dir of ['.claude', '.codex', '.omp/agent', '.gemini/config', '.gemini/antigravity-cli', '.zcode', '.cursor/rules']) {
    mkdirSync(join(home,dir), {recursive:true})
  }
  writeFileSync(join(home,'.gemini/config/.migrated'),'')
  writeFileSync(official,'# budget: large (xhigh)\n')
  const before = digest(readFileSync(official))
  const {releaseRoot,home:base} = install({home})
  const cli = join(releaseRoot,'runtime/models.mjs')
  const config = join(base,'config/pstack-models.md')
  probe.release = basename(releaseRoot)
  const call=(args,input,expected=0)=>{
    const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:70000,windowsHide:true,input})
    assert.equal(r.status,expected,r.stderr)
    return expected ? r.stderr.trim() : JSON.parse(r.stdout)
  }
  const settings = [
    '# defaults: 3', '# budget: medium (high)', 'feature, refactoring: inherit-parent',
    'bug-fix: auto', 'perf-issue: codex gpt-6.3-astra high', 'hillclimb: inherit-parent',
    'judgment and prose: inherit-parent', 'arena runners: codex, omp deepseek/deepseek-flash',
    'arena cross-judge pool: claude', 'swarm workers: zcode', 'interrogate reviewers: auto, auto'
  ].join('\n')+'\n'
  assert.equal(call(['read']).sha256,'missing')
  const written = call(['write','--expected','missing'],settings)
  assert.equal(call(['read']).sha256,written.sha256)
  assert.equal(digest(readFileSync(official)),before)
  writeFileSync(official,'# budget: small (medium)\n')
  assert.equal(digest(readFileSync(config)),written.sha256)
  probe.oppositeHashUnchanged=true
  probe.routes=[]
  for(const args of [['codex','auto'],['codex','codex','gpt-6.3-astra','high'],['codex','omp','deepseek/deepseek-flash'],['zcode','codex','gpt-6.3-astra','high']]){
    const {agent,model,effort,release}=call(['route',...args])
    assert.equal(release,probe.release)
    assert.equal(agent,args[1]==='auto'?args[0]:args[1])
    probe.routes.push({source:args[0],agent,model,effort})
  }
  probe.rejections={}
  for(const target of ['grok','cursor','zcode']) {
    const message=call(['route','codex',target],undefined,1)
    assert.match(message,/Host unavailable/)
    probe.rejections[target]=message
  }
  uninstall({home})
  assert.equal(digest(readFileSync(config)),written.sha256)
  assert.match(call(['read'],undefined,1),/inactive/)
  probe.deactivatedWithConfigPreserved=true
  console.log(JSON.stringify(probe,null,2))
} finally {
  rmSync(home,{recursive:true,force:true,maxRetries:4})
}
