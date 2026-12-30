import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { CONFIG_FILE, INSTALL_STATE_FILE, openConfigFile } from '../scripts/config-store.mjs'
import { removeHosts, saveRouting, statusReport, syncHosts } from '../scripts/install.mjs'

const linkDir = (target, path) => symlinkSync(target, path, process.platform === 'win32' ? 'junction' : 'dir')

// Points the default home and XDG_CONFIG_HOME at two sibling directories, so XDG lies outside home.
function makeDirs(t, { xdg = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'pstack-config-test-'))
  const dirs = { root, home: join(root, 'home'), xdg: join(root, 'xdg') }
  mkdirSync(dirs.home)
  mkdirSync(dirs.xdg)
  const env = { HOME: dirs.home, USERPROFILE: dirs.home, XDG_CONFIG_HOME: xdg ? dirs.xdg : undefined }
  const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]))
  const apply = (values) => {
    for (const [k, v] of Object.entries(values)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
  apply(env)
  t.after(() => {
    apply(saved)
    rmSync(root, { recursive: true, force: true, maxRetries: 4 })
  })
  return dirs
}

test('XDG_CONFIG_HOME outside home holds routing in config.json and ownership in install-state.json', (t) => {
  const { home, xdg } = makeDirs(t)
  assert.equal(saveRouting({ routing: { code: { agent: 'codex' } } }).ok, true)
  assert.deepEqual(readdirSync(join(xdg, 'pstack-orca')).sort(), [CONFIG_FILE])
  const synced = syncHosts({ hosts: ['claude'] })
  assert.equal(synced.ok, true, synced.message)

  assert.deepEqual(readdirSync(join(xdg, 'pstack-orca')).sort(), [CONFIG_FILE, INSTALL_STATE_FILE])
  assert.equal(existsSync(join(home, '.config')), false)
  const status = statusReport()
  assert.deepEqual(status.routing, { code: { agent: 'codex' } })
  assert.equal(status.firstClassHosts.find((h) => h.id === 'claude').fileCount, synced.writtenFiles)
  assert.equal(removeHosts({ hosts: ['claude'] }).deletedFiles, synced.writtenFiles)
})

test('an explicit home ignores XDG_CONFIG_HOME for every config file', (t) => {
  const { root, xdg } = makeDirs(t)
  const home = join(root, 'other-home')
  assert.equal(saveRouting({ home, routing: {} }).ok, true)
  assert.deepEqual(readdirSync(join(home, '.config', 'pstack-orca')).sort(), ['config.json'])
  assert.deepEqual(readdirSync(xdg), [])
})

test('a link is trusted at XDG_CONFIG_HOME itself but refused at pstack-orca/ and, without XDG, below home', (t) => {
  const { root, xdg } = makeDirs(t)
  const external = join(root, 'external')
  mkdirSync(external)

  const linkedXdg = join(root, 'linked-xdg')
  linkDir(xdg, linkedXdg)
  process.env.XDG_CONFIG_HOME = linkedXdg
  openConfigFile('config.json').write({ version: 1 })
  assert.deepEqual(openConfigFile('config.json').read(), { ok: true, value: { version: 1 } })

  const nested = join(root, 'nested')
  mkdirSync(nested)
  linkDir(external, join(nested, 'pstack-orca'))
  process.env.XDG_CONFIG_HOME = nested
  for (const name of [CONFIG_FILE, INSTALL_STATE_FILE]) {
    assert.throws(() => openConfigFile(name).write({}), /through symlink/)
    assert.throws(() => openConfigFile(name).assertWritable(), /through symlink/)
  }

  const home = join(root, 'linked-config-home')
  mkdirSync(home)
  linkDir(external, join(home, '.config'))
  for (const name of [CONFIG_FILE, INSTALL_STATE_FILE]) {
    assert.throws(() => openConfigFile(name, { home }).write({}), /through symlink/)
  }
  assert.deepEqual(readdirSync(external), [])
})

test('read reports a missing file as null and never accepts malformed, non-object, or non-file configs', (t) => {
  const { home } = makeDirs(t, { xdg: false })
  for (const name of [CONFIG_FILE, INSTALL_STATE_FILE]) {
    const file = openConfigFile(name)
    assert.equal(file.path, join(home, '.config', 'pstack-orca', name))
    assert.deepEqual(file.read(), { ok: true, value: null })
    mkdirSync(dirname(file.path), { recursive: true })
    for (const raw of ['{bad json', '[]', 'null', '"text"', '']) {
      writeFileSync(file.path, raw)
      const res = file.read()
      assert.equal(res.code, 'invalid_config', `${name}: ${raw}`)
      assert.ok(res.message.includes(name))
    }
    assert.equal(statusReport().code, 'invalid_config')
    rmSync(file.path)
    mkdirSync(file.path)
    assert.equal(file.read().code, 'invalid_config')
    rmSync(file.path, { recursive: true })
  }
})

test('assertWritable leaves the file and its directory as they were', (t) => {
  makeDirs(t)
  const file = openConfigFile('config.json')
  file.assertWritable()
  assert.deepEqual(readdirSync(dirname(file.path)), [])
  file.write({ version: 1 })
  const before = readFileSync(file.path, 'utf8')
  file.assertWritable()
  assert.equal(readFileSync(file.path, 'utf8'), before)
  assert.deepEqual(readdirSync(dirname(file.path)), ['config.json'])
})

test('sync and remove change no skill file when config.json or install-state.json cannot be written', (t) => {
  const { root, home, xdg } = makeDirs(t)
  const nested = join(root, 'nested')
  mkdirSync(nested)
  linkDir(xdg, join(nested, 'pstack-orca'))
  process.env.XDG_CONFIG_HOME = nested
  const refused = syncHosts({ hosts: ['claude'] })
  assert.equal(refused.code, 'io_error')
  assert.deepEqual(readdirSync(home), [])

  process.env.XDG_CONFIG_HOME = join(root, 'xdg')
  assert.equal(syncHosts({ hosts: ['claude'] }).ok, true)
  const count = () => readdirSync(join(home, '.claude'), { recursive: true }).length
  const installed = count()
  mkdirSync(join(xdg, 'store'))
  for (const name of [CONFIG_FILE, INSTALL_STATE_FILE]) {
    writeFileSync(join(xdg, 'store', name), readFileSync(join(xdg, 'pstack-orca', name)))
  }
  rmSync(join(nested, 'pstack-orca'), { recursive: true })
  linkDir(join(xdg, 'store'), join(nested, 'pstack-orca'))
  process.env.XDG_CONFIG_HOME = nested
  assert.equal(removeHosts({ hosts: ['claude'] }).code, 'io_error')
  assert.equal(count(), installed)
})

test('a read-only install-state.json or legacy config.json is reported before sync writes skills', { skip: process.platform !== 'win32' }, (t) => {
  const { home } = makeDirs(t)
  const state = openConfigFile(INSTALL_STATE_FILE)
  state.write({ version: 1, pluginVersion: '0.7.1', installed: {} })
  chmodSync(state.path, 0o444)
  try {
    assert.throws(() => state.write({}), { code: 'EPERM' })
    assert.equal(syncHosts({ hosts: ['claude'] }).code, 'io_error')
    assert.deepEqual(readdirSync(home), [])
  } finally {
    chmodSync(state.path, 0o666)
    rmSync(state.path)
  }

  const config = openConfigFile(CONFIG_FILE)
  config.write({ version: 1, pluginVersion: '0.7.1', routing: {}, installed: {} })
  chmodSync(config.path, 0o444)
  try {
    assert.throws(() => config.write({}), { code: 'EPERM' })
    assert.equal(syncHosts({ hosts: ['claude'] }).code, 'io_error')
    assert.deepEqual(readdirSync(home), [])
    assert.equal(saveRouting({ routing: { code: { agent: 'codex' } } }).code, 'io_error')
    assert.equal(existsSync(state.path), false)
  } finally {
    chmodSync(config.path, 0o666)
  }
})
