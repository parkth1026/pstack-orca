import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkCapabilities, checkOrca } from '../scripts/verify-store-readiness.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const manifestFile = 'orca-plugin.json'

test('the store listing ships the approved copy, poteto portrait and dark cover', () => {
  const manifest = JSON.parse(readFileSync(join(root, manifestFile)))
  assert.equal(manifest.description,
    "Native pstack for Claude Code, Codex and Antigravity, with blind-reviewed Bot Autopilot and a bilingual workbench. Community port of @poteto's pstack.")
  assert.equal(manifest.cover.alt,
    'pstack for Orca shows Claude Code, Codex and Antigravity routing, Bot autopilot with blind review, and Quick Start with an offline English and Chinese guide.')
  const digest = path => createHash('sha256').update(readFileSync(join(root, path))).digest('hex')
  assert.equal(digest(manifest.icon), '957d22061d6404aeebe723e43236e745cce7d37a28a86e353b8faba237568ef4')
  assert.equal(digest(manifest.cover.path), 'de76735c2bb67ea0ac09268a8380a0d6dde9438a1643c724c6f331d250e86cb1')
})

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'pstack-store-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 4 }))
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true })
  const path = (file) => join(cwd, file)
  for (const file of ['scripts', 'ui/catalog.mjs', 'images', 'main.mjs', 'bundle-sources.mjs', manifestFile,
    'README.md', 'README.zh-CN.md', 'NOTICE.md', 'docs/release-checklist.md']) {
    cpSync(join(root, file), path(file), { recursive: true })
  }
  mkdirSync(path('test'))
  writeFileSync(path('test/entry.test.mjs'), "import '../main.mjs'\n")
  git('init', '-q')
  git('config', 'core.autocrlf', 'false')
  git('add', '-f', '.')
  git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.com', 'commit', '-qm', 'store fixture')
  const manifest = JSON.parse(readFileSync(path(manifestFile)))
  function run(expected, ...flags) {
    const env = { ...process.env, ORCA_CLI_COMMAND: path('missing-orca') }
    delete env.NODE_TEST_CONTEXT
    const result = spawnSync(process.execPath, ['scripts/verify-store-readiness.mjs', '--json', ...flags],
      { cwd, env, encoding: 'utf8', windowsHide: true })
    assert.equal(result.status, expected, result.stderr + result.stdout)
    const { ok, checks, error } = JSON.parse(result.stdout)
    assert.equal(ok, expected === 0)
    assert.equal(checks?.nodeTests.ok, true, error)
    return checks
  }
  return { git, path, manifest, run }
}

test('offline checks report missing Orca and strict mode fails closed', (t) => {
  const { run } = fixture(t)
  const offline = run(0)
  assert.equal(offline.orcaCli.status, 'skipped')
  assert.equal(offline.orcaCli.ok, false)
  assert.equal(run(1, '--strict-orca').orcaCli.status, 'failed')
})

for (const [name, change, check] of [
  ['plugin rename', { id: 'different' }, 'manifestIdInvariant'],
  ['publisher', { publisher: 'example' }, 'manifestIdInvariant'],
  ['host grant', { capabilities: ['terminal:send'] }, 'capabilitiesZero'],
  ['worker execution', { execution: 'other' }, 'capabilitiesZero'],
]) {
  test(`store gate rejects ${name}`, (t) => {
    const { path, manifest, run } = fixture(t)
    writeFileSync(path(manifestFile), JSON.stringify({ ...manifest, ...change }))
    assert.equal(run(1)[check].ok, false)
  })
}

test('image checks use actual bytes, decoded pixels, caption limits and referenced paths', (t) => {
  const { path, manifest, run } = fixture(t)
  const [small, corrupt, long] = manifest.screenshots
  copyFileSync(path(manifest.icon), path(small.path))
  writeFileSync(path(corrupt.path), readFileSync(path(corrupt.path)).subarray(0, 40))
  appendFileSync(path(manifest.icon), Buffer.alloc(262145))
  copyFileSync(path(manifest.cover.path), path('images/extra.png'))
  long.caption = 'x'.repeat(121)
  manifest.cover.alt = ' '
  writeFileSync(path(manifestFile), JSON.stringify(manifest))
  const { storeAssets } = run(1)
  assert.equal(storeAssets.ok, false)
  for (const name of [manifest.icon, small.path, corrupt.path, long.path, manifest.cover.path, 'images/extra.png']) {
    assert.ok(storeAssets.hits.some((hit) => hit.startsWith(name + ':')), name)
  }
})

test('tracked paths including escaped Windows literals report file and line without leaking text', (t) => {
  const { path, git, run } = fixture(t)
  const user = ['C:', 'Users', 'person', 'project']
  writeFileSync(path('log.md'), [user.join('\\'), user.join('\\\\'), ['G:', 'GIT', 'local'].join('/'),
    ['D:', 'Users', 'someone'].join('/'), ['C:', 'Users', 'example-user', 'test'].join('/')].join('\n'))
  git('add', 'log.md')
  const { privacyPaths } = run(1)
  assert.equal(privacyPaths.ok, false)
  assert.deepEqual(privacyPaths.hits, ['log.md:1', 'log.md:2', 'log.md:3', 'log.md:4'])
})

for (const name of ['guide.zip', 'artifacts/receipt.md']) {
  test(`tracked ${name} blocks distribution`, (t) => {
    const { path, git, run } = fixture(t)
    mkdirSync(path('artifacts'))
    writeFileSync(path(name), 'fixture')
    git('add', '-f', name)
    const { bannedBinaries } = run(1)
    assert.equal(bannedBinaries.ok, false)
    assert.deepEqual(bannedBinaries.hits, [name])
  })
}

test('Git modes and disguised executables block distribution', (t) => {
  const { path, git, run } = fixture(t)
  writeFileSync(path('payload.dat'), Buffer.from('7f454c46', 'hex'))
  git('add', 'payload.dat')
  git('update-index', '--add', '--cacheinfo', `120000,${git('rev-parse', 'HEAD:README.md').trim()},link`)
  git('update-index', '--add', '--cacheinfo', `160000,${git('rev-parse', 'HEAD').trim()},module`)
  assert.deepEqual(run(1).bannedBinaries.hits, ['link', 'module', 'payload.dat'])
})

test('each language must disclose access and per-host removal, and the notice must stay current', (t) => {
  const { path, run } = fixture(t)
  for (const [file, term] of [['README.md', 'statusBar.update'], ['README.zh-CN.md', '**移除**']]) {
    writeFileSync(path(file), readFileSync(path(file), 'utf8').replace(term, ''))
  }
  appendFileSync(path('NOTICE.md'), ['five', 'native profiles'].join(' '))
  const { metadataSync } = run(1)
  assert.equal(metadataSync.ok, false)
  assert.equal(metadataSync.hits.length, 3)
})

test('inspect grants and release identity must agree with the clean commit', () => {
  const manifest = { execution: 'trusted-worker', capabilities: [] }
  const head = 'a'.repeat(40)
  const contentHash = 'b'.repeat(64)
  const grants = { capabilities: [] }
  const entry = { commit: head, contentHash }
  const commands = {
    inspect: { ok: true, result: { contentHash, plugin: { grants } } },
    'release-entry': { ok: true, result: { entry } },
  }
  assert.equal(checkCapabilities(manifest, commands).ok, true)
  entry.capabilities = []
  assert.equal(checkCapabilities(manifest, commands).ok, true)
  entry.capabilities = ['agent:launch']
  assert.equal(checkCapabilities(manifest, commands).ok, false)
  delete entry.capabilities
  grants.capabilities.push('terminal:send')
  assert.equal(checkCapabilities(manifest, commands).ok, false)
  assert.equal(checkOrca(commands, head, true, true).ok, true)
  assert.equal(checkOrca(commands, head, false, true).ok, false)
  assert.equal(checkOrca(commands, 'c'.repeat(40), true, true).ok, false)
  entry.contentHash = 'd'.repeat(64)
  assert.equal(checkOrca(commands, head, true, true).ok, false)
})
