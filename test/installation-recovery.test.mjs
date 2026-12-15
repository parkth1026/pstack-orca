import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import test from 'node:test'
import { contents, digest, fingerprint, managedPath } from '../runtime/integrity.mjs'
import { acquireLock } from '../runtime/lock.mjs'
import { install, recover } from '../skill-placement.mjs'

const root = new URL('../', import.meta.url)
const preload = new URL('fixtures/stop-install.mjs', import.meta.url).href
const opts = { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 45000 }
const read = p => readFileSync(p, 'utf8')

function lab(t) {
  const home = mkdtempSync(join(tmpdir(), 'pstack repair '))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }))
  for (const dir of ['.codex', '.omp/agent', '.zcode']) mkdirSync(join(home, dir), { recursive: true })
  const base = join(home, '.parkth1026-pstack-orca')
  const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: join(home, '.codex') }
  const run = (args, expected = 0, phase = '') => {
    const result = spawnSync(process.execPath, phase ? ['--import', preload, ...args] : args,
      { ...opts, env: { ...env, PSTACK_LAB: home, PSTACK_PAUSE: phase } })
    assert.ifError(result.error)
    assert.equal(result.status, expected, result.stderr || result.stdout.slice(0, 600))
    return result.stdout + result.stderr
  }
  const place = (id, action = 'install') => ['scripts/place.mjs', action, '--home', home, '--json', '--agent', id]
  const doctor = ['scripts/doctor.mjs', '--home', home]
  const registry = () => JSON.parse(read(join(base, '.hosts.json')))
  const lock = join(base, '.install.lock')
  const journal = join(base, '.install-journal.json')
  const start = async (phase, args) => {
    const signal = join(home, phase)
    const child = spawn(process.execPath, ['--import', preload, ...args], {
      ...opts, env: { ...env, PSTACK_LAB: home, PSTACK_PAUSE: phase }, stdio: 'ignore',
    })
    const exit = new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('close', resolve)
    })
    const until = Date.now() + 25000
    while (!existsSync(signal + '.ready')) {
      assert.ok(child.exitCode === null && Date.now() < until, 'Did not reach ' + phase)
      await wait(10)
    }
    return () => {
      writeFileSync(signal + '.go', '')
      return exit
    }
  }
  return { home, base, run, place, doctor, registry, lock, journal, start }
}

test('a delayed stale-lock cleanup cannot remove a live installer or lose a registration', async t => {
  const { base, run, place, start, lock, registry, home } = lab(t)
  const installed = JSON.parse(run(place('codex')))
  const pid = spawnSync(process.execPath, ['-e', ''], opts).pid
  writeFileSync(lock, JSON.stringify({ pid }), { flag: 'wx' })
  const resumeStale = await start('stale', place('zcode'))
  const resumeWriter = await start('hold', place('omp'))
  try {
    const marker = readdirSync(lock)
    assert.equal(await resumeStale(), 1)
    assert.deepEqual(readdirSync(lock), marker)
    assert.match(run(place('codex', 'uninstall'), 1), /lock|interrupt/i)
    for (const args of [['check.mjs', 'codex', 'poteto-mode'], ['models.mjs', 'read'], ['models.mjs', 'write', '--expected', 'missing']])
      assert.match(run([join(installed.releaseRoot, 'runtime', args[0]), ...args.slice(1)], 1), /lock|interrupt/i)
    assert.ok(!existsSync(join(base, 'config/pstack-models.md')))
  } finally {
    assert.equal(await resumeWriter(), 0)
  }
  run(place('zcode'))
  assert.deepEqual(registry().hosts.sort(), ['codex', 'omp', 'zcode'])
  const verified = {}
  for (const id of registry().hosts) {
    const { root, files } = registry().entries[id]
    for (const [name, hash] of Object.entries(files))
      assert.equal(digest(readFileSync(managedPath(id, root, name))), hash)
    verified[id] = Object.keys(files).length
    const file = join(installed.releaseRoot, 'runtime/check.mjs')
    const p = spawnSync(process.execPath, [file, id, 'poteto-mode'], { ...opts, cwd: home })
    assert.equal(p.status, 0, p.stderr)
  }
  t.diagnostic(JSON.stringify({ platform: process.platform, stale: 1, writer: 0, retry: 0, verified }))
})

test('a delayed release cannot remove a new owner, live and malformed locks are preserved', t => {
  const { run, base, lock, place } = lab(t)
  run(place('codex'))
  const unlock = acquireLock(base)
  assert.throws(() => acquireLock(base), /locked/)
  unlock()
  const release = acquireLock(base)
  unlock()
  assert.throws(() => acquireLock(base), /locked/)
  release()
  for (const raw of ['not a lock', '', JSON.stringify({ pid: process.pid })]) {
    writeFileSync(lock, raw)
    assert.match(run(place('omp'), 1), /locked/)
    assert.equal(read(lock), raw)
  }
})

for (const phase of ['release', 'pending', 'skill', 'before-registry', 'after-registry']) {
  test('a fresh install recovers after process exit at ' + phase, t => {
    const { base, home, lock, journal, doctor, run, place, registry } = lab(t)
    const args = place('codex')
    run(args, 79, phase)
    const before = fingerprint(contents(home))
    assert.match(run(doctor, 1), /lock|interrupt/i)
    assert.match(run([...args, '--dry-run'], 1), /lock|interrupt/i)
    assert.equal(fingerprint(contents(home)), before)
    const result = JSON.parse(run(args))
    assert.equal(result.agents[0].placed, 61)
    assert.deepEqual(registry().hosts, ['codex'])
    assert.ok(!existsSync(lock) && !existsSync(journal))
    assert.ok(![...contents(home).keys()].some(p => p.endsWith('.pending')))
    assert.match(run(doctor), /61 stubs, 0 broken.*2\/2 native roles/)
    const check = join(result.releaseRoot, 'runtime/check.mjs')
    assert.equal(JSON.parse(run([check, 'codex', 'poteto-mode'])).entry, 'poteto-mode')
    const after = fingerprint(contents(base))
    assert.equal(JSON.parse(run(args)).impact.registryChanged, false)
    assert.equal(fingerprint(contents(base)), after)
  })
}

test('changed or unrelated files after interruption block recovery before rollback', t => {
  const { run, place, home, journal } = lab(t)
  const args = place('codex')
  run(args, 79, 'skill')
  const dir = join(home, '.codex/skills/architect')
  const skill = join(dir, 'SKILL.md')
  const original = readFileSync(skill)
  const extra = join(dir, 'notes.md')
  for (const path of [skill, extra]) {
    writeFileSync(path, 'user data')
    assert.match(run(args, 1), /architect.*(SKILL|notes)\.md/)
    assert.equal(read(path), 'user data')
    assert.ok(existsSync(journal))
    if (path === skill) writeFileSync(skill, original)
    else rmSync(extra)
  }
  const bytes = readFileSync(journal)
  writeFileSync(journal, '{"record":"tampered"}')
  assert.match(run(args, 1), /Recovery conflict/)
  assert.deepEqual(readFileSync(skill), original)
  writeFileSync(journal, bytes)
  run(args)
})

test('a killed upgrade and uninstall recover the complete release on retry', t => {
  const { home, base, run, place, doctor, registry } = lab(t)
  const tree = join(home, 'prior')
  cpSync(new URL('../tree', import.meta.url), tree, { recursive: true })
  writeFileSync(join(tree, 'VERSION'), 'pstack 0.15.50\n')
  const prior = install({ home, tree, only: ['codex', 'omp'] })
  const args = place('codex')
  run(args, 79, 'skill')
  assert.equal(registry().release, prior.impact.targetRelease)
  const result = JSON.parse(run(args))
  assert.notEqual(result.impact.targetRelease, prior.impact.targetRelease)
  const state = registry()
  for (const id of ['codex', 'omp']) {
    const path = join(state.entries[id].root, 'skills/architect/SKILL.md')
    assert.ok(read(path).includes(state.release))
  }
  assert.equal(run(doctor).match(/61 stubs, 0 broken/g).length, 2)
  const remove = place('omp', 'uninstall')
  run(remove, 79, 'before-registry')
  run(remove)
  assert.deepEqual(registry().hosts, ['codex'])
  assert.ok(!existsSync(join(home, '.omp/agent/skills/architect')))
  assert.ok(existsSync(join(base, 'releases', state.release)))
  run(doctor)
})

test('Claude migration can recover or switch back across either side of the registry commit', t => {
  const { home, run, place, registry, doctor } = lab(t)
  const global = join(home, '.claude')
  const skill = join(global, 'skills/poteto-mode/SKILL.md')
  const settings = join(global, 'settings.json')
  mkdirSync(global)
  writeFileSync(settings, '{"env":{"EXAMPLE":"keep"}}')
  const apply = mode => [...place('claude'), '--claude-profile', mode]
  run(apply('global'))
  const before = read(skill)
  run(apply('private'), 79, 'before-registry')
  recover(home)
  assert.equal(registry().entries.claude.root, global)
  assert.equal(read(skill), before)
  run(doctor)
  run(apply('private'), 79, 'after-registry')
  recover(home)
  assert.ok(!existsSync(skill))
  assert.equal(registry().entries.claude.root, join(home, '.parkth1026-pstack-orca/claude-profile'))
  run(doctor)
  run(apply('global'))
  assert.equal(read(skill), before)
  assert.equal(read(settings), '{"env":{"EXAMPLE":"keep"}}')
})

test('unowned first-install residue and linked recovery paths cannot be adopted', t => {
  const { home, base, run, lock, place, doctor } = lab(t)
  mkdirSync(base)
  writeFileSync(lock, JSON.stringify({ pid: 99999999 }))
  const args = place('codex')
  assert.match(run(args, 1), /lock/)
  assert.ok(existsSync(lock))
  const registry = join(base, '.hosts.json')
  writeFileSync(registry, '{}')
  assert.match(run(args, 1), /Invalid host registry/)
  assert.ok(existsSync(lock))
  rmSync(registry)
  rmSync(lock)
  writeFileSync(join(base, 'foreign'), 'mine')
  assert.match(run(args, 1), /Unmanaged bundle/)
  assert.match(run(doctor, 1), /Unmanaged bundle/)
  rmSync(join(base, 'foreign'))
  run(args, 79, 'skill')
  const dir = join(home, '.codex/skills/architect')
  const other = join(home, 'other')
  mkdirSync(other)
  writeFileSync(join(other, 'SKILL.md'), 'mine')
  rmSync(dir, { recursive: true })
  symlinkSync(other, dir, 'junction')
  assert.match(run(args, 1), /[Ll]ink/)
  assert.equal(read(join(other, 'SKILL.md')), 'mine')
})
