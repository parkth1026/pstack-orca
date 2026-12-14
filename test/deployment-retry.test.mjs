import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

function run(t, scenario, platform = 'win32') {
  const cwd = mkdtempSync(join(tmpdir(), 'pstack-retry-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 4 }))
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval', `
    import assert from 'node:assert/strict'
    import fs from 'node:fs'
    import { syncBuiltinESMExports } from 'node:module'
    import { resolve } from 'node:path'
    import { commit } from '${new URL('../deployment.mjs', import.meta.url).href}'
    Object.defineProperty(process, 'platform', { value: '${platform}' })
    const rename = fs.renameSync
    const read = path => fs.readFileSync(path, 'utf8')
    const failure = code => Object.assign(new Error(code), { code })
    const change = { path: resolve('entry'), before: Buffer.from('old'), after: Buffer.from('new') }
    fs.writeFileSync(change.path, change.before)
    function intercept(fn) {
      fs.renameSync = fn
      syncBuiltinESMExports()
    }
    ${scenario}
    assert.deepEqual(fs.readdirSync('.').filter(name => name.endsWith('.pending')), [])
  `], { cwd, encoding: 'utf8', timeout: 5000, windowsHide: true })
  assert.equal(result.status, 0, result.error?.message || result.stderr)
}

test('a Windows upgrade survives transient rename failures without removing the old entry', t => {
  run(t, `
    const locks = ['EPERM', 'EACCES', 'EBUSY']
    intercept((from, to) => {
      assert.equal(read(to), 'old')
      if (locks.length) throw failure(locks.shift())
      rename(from, to)
    })
    commit([change])
    assert.equal(read(change.path), 'new')
  `)
})

test('a persistent lock aborts the upgrade and rollback survives a transient lock', t => {
  run(t, `
    const blocked = { ...change, path: resolve('blocked') }
    fs.writeFileSync(blocked.path, blocked.before)
    const lock = failure('EPERM')
    let busy = true
    intercept((from, to) => {
      if (to === blocked.path) throw lock
      if (read(to) === 'new' && busy) {
        busy = false
        throw failure('EBUSY')
      }
      rename(from, to)
    })
    assert.throws(() => commit([change, blocked]), error => error === lock)
    assert.equal(read(change.path), 'old')
    assert.equal(read(blocked.path), 'old')
  `)
})

test('an edit during rollback survives and both failures reach the caller', t => {
  run(t, `
    const missing = { ...change, path: resolve('missing') }
    intercept((from, to) => {
      if (read(to) === 'new') {
        fs.writeFileSync(to, 'edited')
        throw failure('EPERM')
      }
      rename(from, to)
    })
    assert.throws(() => commit([change, missing]), error => {
      assert.ok(error instanceof AggregateError)
      assert.match(error.errors[0].message, /File changed during deployment: .*missing/)
      assert.match(error.errors[1].message, /File changed during deployment: .*entry/)
      return true
    })
    assert.equal(read(change.path), 'edited')
  `)
})

test('a newly created file wins over a pending install', t => {
  run(t, `
    const fresh = { ...change, path: resolve('fresh'), before: null }
    intercept((from, to) => {
      fs.writeFileSync(to, 'mine', { flag: 'wx' })
      throw failure('EACCES')
    })
    assert.throws(() => commit([fresh]), /File changed during deployment/)
    assert.equal(read(fresh.path), 'mine')
  `)
})

test('a directory replaced by a link stops the retry even when bytes match', t => {
  run(t, `
    fs.mkdirSync('host')
    change.path = resolve('host', 'entry')
    fs.writeFileSync(change.path, change.before)
    intercept((from, to) => {
      rename('host', 'moved')
      fs.symlinkSync(resolve('moved'), 'host', 'junction')
      throw failure('EPERM')
    })
    assert.throws(() => commit([change]), /Unsafe directory or link/)
    assert.equal(read('moved/entry'), 'old')
  `)
})

for (const [platform, code] of [['win32', 'EIO'], ['linux', 'EPERM']]) {
  test(`${platform} passes through ${code} without retrying`, t => {
    run(t, `
      const error = failure('${code}')
      intercept((from, to) => {
        intercept(rename)
        throw error
      })
      assert.throws(() => commit([change]), cause => cause === error)
      assert.equal(read(change.path), 'old')
    `, platform)
  })
}
