import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { autoSync, install, pstackHome, registry, status, uninstall } from '../skill-placement.mjs'
import { contents, fingerprint } from '../runtime/integrity.mjs'
import { isPortable, orcaLaunch, portableKey, portableRoots, supportedHosts } from '../runtime/execution.mjs'

for (const file of ['orca-agents.md', 'orca-agents.zh-CN.md']) {
  test(`${file} lists every registered ID once in the right installation group`, () => {
    const table = readFileSync(new URL('../docs/' + file, import.meta.url), 'utf8')
    const groups = table.split('\n').filter(line => /^\| \d+ /.test(line))
    assert.equal(groups.length, 4)
    const ids = groups.map(line => {
      const [, group, agents] = line.split('|')
      const names = Array.from(agents.matchAll(/`([a-z0-9-]+)`/g), m => m[1])
      assert.equal(names.length, Number.parseInt(group, 10), group)
      return names
    })
    assert.deepEqual(ids.flat().sort(), [...supportedHosts].sort())
    assert.ok(ids[0].every(id => !isPortable(id)))
    assert.ok(ids[1].every(id => portableRoots[id] === '.agents'))
    assert.ok(ids[2].every(id => portableRoots[id] && portableRoots[id] !== '.agents'))
    assert.ok(ids[3].every(id => portableRoots[id] === null))
  })
}

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'pstack portable '))
  t.after(() => rmSync(home, { recursive:true, force:true, maxRetries:4 }))
  const write = (key, text) => {
    const file = join(home, key)
    mkdirSync(dirname(file), {recursive:true})
    writeFileSync(file, text)
    return file
  }
  function run(file, args, inOrca = true) {
    const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: join(home, '.codex') }
    for (const key of Object.keys(env)) if (key.startsWith('ORCA_')) delete env[key]
    if (inOrca) env.ORCA_STRUCTURED_SESSION = '1'
    return spawnSync(process.execPath, [file, ...args], {cwd:home, env, encoding:'utf8', windowsHide:true})
  }
  return { home, write, run }
}

test('Orca 1.4.310 portable agents share one checked entry per scope without installing native roles', t => {
  const { home, write, run } = fixture(t)
  const only = supportedHosts.filter(isPortable)
  assert.equal(new Set(only).size, 42)
  for (const scope of new Set(Object.values(portableRoots))) {
    if (scope) mkdirSync(join(home, scope))
  }
  const foreign = ['.grok', '.cursor', '.agents'].map(dir => write(dir + '/skills/poteto-mode/SKILL.md', 'official'))
  const before = fingerprint(contents(home))
  install({ home, only, dryRun:true })
  assert.equal(fingerprint(contents(home)), before)
  const { releaseRoot, agents } = install({home, only})
  assert.equal(agents.length, only.length)
  const check = join(releaseRoot, 'runtime/check.mjs')
  assert.equal(install({home, only}).impact.registryChanged, false)
  assert.ok(status({home, only}).agents.every(a => a.installed === 'yes' && a.portable))
  for (const { agent, gateway } of agents) {
    const scope = portableRoots[agent]
    const root = scope && !['kiro','openclaude'].includes(agent) ? join(home, scope) : null
    if (root) assert.equal(gateway, join(root, portableKey))
    if (!scope) assert.equal(gateway, join(pstackHome(home), portableKey))
    assert.match(readFileSync(gateway, 'utf8'), /name: pstack-orca/)
    const result = run(check, [agent,'poteto-mode'])
    assert.equal(result.status, 0, result.stderr)
    const info = JSON.parse(result.stdout)
    assert.equal(info.gateway, gateway)
    assert.equal(info.path, join(releaseRoot, 'skills/poteto-mode/SKILL.md'))
    assert.equal(info.mode, 'orca')
  }
  for (const role of ['poteto-agent', 'comment-sicko']) {
    const result = run(check, ['grok', 'role:' + role])
    assert.equal(JSON.parse(result.stdout).path, join(releaseRoot,'agents',role + '.md'))
  }
  assert.notEqual(run(check, ['aider', 'arena'], false).status, 0)
  assert.notEqual(run(check, ['aider', 'missing-skill']).status, 0)
  assert.notEqual(run(check, ['unknown', 'arena']).status, 0)
  assert.notEqual(run(check, ['copilot', '../arena']).status, 0)
  assert.deepEqual(readdirSync(join(home,'.agents/skills')).sort(), ['poteto-mode','pstack-orca'])
  uninstall({home})
  for (const { gateway } of agents) assert.ok(!existsSync(gateway))
  for (const file of foreign) assert.equal(readFileSync(file,'utf8'), 'official')
})

test('shared gateway stays until last owner leaves, revokes old entries and protects local edits', t => {
  const {home, run} = fixture(t)
  const detected = ['copilot', 'dsh']
  assert.equal(autoSync({home,detected}), null)
  const {releaseRoot} = install({home,only:detected})
  assert.equal(autoSync({home,detected}), null)
  const check = join(releaseRoot,'runtime/check.mjs')
  const gateway = join(home,'.agents',portableKey)
  uninstall({home, only:['dsh']})
  assert.ok(existsSync(gateway))
  assert.equal(autoSync({home,detected}), null)
  assert.notEqual(run(check,['dsh','poteto-help']).status,0)
  assert.equal(run(check,['copilot','poteto-help']).status,0)
  const original = readFileSync(gateway)
  writeFileSync(gateway, 'mine')
  assert.notEqual(run(check,['copilot','poteto-help']).status,0)
  assert.equal(status({home,only:['copilot']}).agents[0].installed, 'partial')
  assert.throws(() => uninstall({home}), /modified file/)
  assert.equal(readFileSync(gateway,'utf8'), 'mine')
  writeFileSync(gateway, original)
  uninstall({home, only:['copilot']})
  assert.ok(!existsSync(gateway))
  assert.equal(registry(home).hosts.length,0)
})

test('existing or linked discovery paths fall back to a private entry without changing foreign files', t => {
  const {home,write} = fixture(t)
  const foreign = write('.agents/' + portableKey, 'mine')
  symlinkSync(join(home,'.agents'), join(home,'.continue'), 'junction')
  const only = ['opencode','continue']
  const out = install({home, only})
  assert.ok(out.agents.every(a => a.gateway === join(pstackHome(home),portableKey)))
  uninstall({home,only})
  assert.equal(readFileSync(foreign,'utf8'), 'mine')
})

test('worker checks bind the registered source to a live Orca target and verified release files', t => {
  const {home,write,run} = fixture(t)
  mkdirSync(join(home,'.codex'))
  const {releaseRoot} = install({home,only:['codex']})
  const check = join(releaseRoot,'runtime/check.mjs')
  const fake = write('installed.cjs', `
    require('node:child_process').execFileSync = (_, args) => {
      require('node:assert/strict').deepEqual(args, ['agent','installed','--worktree','current','--json'])
      const fs = require('node:fs')
      if (fs.existsSync('change-registration')) fs.appendFileSync('.parkth1026-pstack-orca/.hosts.json', ' ')
      const agents = ['copilot','new-agent','grok','auto','--flag'].map(id => ({id}))
      return JSON.stringify({ok:true,result:{agents}})
    }
    require('node:module').syncBuiltinESMExports()
  `)
  const worker = (args, orca = true) => run('--require', [fake,check,...args], orca)
  for (const [host, entry, path] of [
    ['copilot','poteto-mode','skills/poteto-mode/SKILL.md'],
    ['copilot','worker','skills/poteto-mode/worker.md'],
    ['new-agent','role:poteto-agent','agents/poteto-agent.md'],
    ['grok','role:comment-sicko','agents/comment-sicko.md'],
  ]) {
    const out = worker([host,entry,'--worker','codex'])
    assert.equal(out.status,0,out.stderr)
    assert.deepEqual(JSON.parse(out.stdout), {host,entry,worker:true,mode:'orca',release:registry(home).release,
      path:join(releaseRoot,path),adapter:join(releaseRoot,'docs/harness/orca.md')})
    assert.notEqual(run(check,[host,entry]).status,0)
  }
  const args = ['copilot','arena','--worker','codex']
  assert.notEqual(worker(args,false).status,0)
  for (const bad of [
    [...args,'extra'], [...args.slice(0,3),'copilot'], ['claude',...args.slice(1)],
    ['auto',...args.slice(1)], ['--flag',...args.slice(1)],
    ...['missing','../arena','role:unknown'].map(entry => ['copilot',entry,...args.slice(2)]),
  ]) assert.notEqual(worker(bad).status,0,bad.join(' '))
  const lock = write('.parkth1026-pstack-orca/.install.lock','busy')
  assert.match(worker(args).stderr,/Installation locked/)
  rmSync(lock)
  const change = write('change-registration','')
  assert.match(worker(args).stderr,/Installation changed/)
  rmSync(change)
  writeFileSync(join(releaseRoot,'skills/arena/SKILL.md'),'modified')
  assert.match(worker(args).stderr,/Release missing or modified/)
})

test('an Orca.exe process launches the packaged CLI without ELECTRON_RUN_AS_NODE', t => {
  const parent = { ELECTRON_RUN_AS_NODE: '1', ORCA_CLI_COMMAND: 'named-orca', PATH: 'kept' }
  const named = orcaLaunch(parent, join('C:\\Program', 'node.exe'))
  assert.equal(named.command, 'named-orca')
  assert.equal(named.env.ELECTRON_RUN_AS_NODE, undefined)
  assert.equal(named.env.PATH, 'kept')
  assert.equal(parent.ELECTRON_RUN_AS_NODE, '1')
  if (process.platform !== 'win32') return
  const root = mkdtempSync(join(tmpdir(), 'pstack orca cli '))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const exe = join(root, 'Orca.exe')
  const cli = join(root, 'resources', 'bin', 'orca.exe')
  writeFileSync(exe, '')
  mkdirSync(dirname(cli), { recursive: true })
  writeFileSync(cli, '')
  const launch = orcaLaunch({ ELECTRON_RUN_AS_NODE: '1' }, exe)
  assert.equal(launch.command, cli)
  assert.equal(launch.env.ELECTRON_RUN_AS_NODE, undefined)
})
