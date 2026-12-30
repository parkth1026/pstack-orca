import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { BUILTIN_PROMPTS } from '../scripts/prompts.mjs'
import { checkCapabilities, checkOrca } from '../scripts/verify-store-readiness.mjs'
import { composeCommand } from '../ui/command.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const manifestFile = 'orca-plugin.json'

test('the store listing ships the approved copy, portrait, cover and four dark English screenshots', () => {
  const manifest = JSON.parse(readFileSync(join(root, manifestFile)))
  assert.equal(manifest.name, 'pstack for Orca')
  assert.equal(manifest.description,
    "Coding workflows that ask agents to prove their work. For Claude Code, Codex and Antigravity, with optional review by another model provider and an English/Chinese guide. Community port of @poteto's pstack.")
  assert.equal(manifest.cover.alt,
    'pstack for Orca cover: coding workflows that end in proof, optional review by another model provider on a local branch, and optional agent choices.')
  const digest = path => createHash('sha256').update(readFileSync(join(root, path))).digest('hex')
  assert.equal(digest(manifest.icon), '957d22061d6404aeebe723e43236e745cce7d37a28a86e353b8faba237568ef4')
  assert.equal(digest(manifest.cover.path), 'fc163750a81e052a894bba82aef3b5cd31fd535100dbd24d8fb9d6898fb5aca7')
  assert.deepEqual(manifest.screenshots.map(({ path, theme }) => [path, theme, digest(path)]), [
    ['images/quickstart-dark.png', 'dark', '6e64c2689c110c2b7180ab1c55dcc86246ead50c022c66b66a2e84fea99b7238'],
    ['images/templates-dark.png', 'dark', '84f47b16fd0e46b58fcf3fae572eb8ff2876e96233b36841ddf6acd6ed1cf9f7'],
    ['images/guide-dark.png', 'dark', '0b95e54938f44691f7c4d90e4ae21128c6024c02c178f7c0f99c185f8117c676'],
    ['images/setup-dark.png', 'dark', '7e5de17d9f44db638720799bf161a3e0d32b655a8846d0267802859e7d63235b'],
  ])
  const handoff = BUILTIN_PROMPTS.find(prompt => prompt.id === 'pstack-autopilot')
  const preview = composeCommand(handoff.en.template,
    ['main', 'fix duplicate notifications', 'notification retries', 'the retry test', 'one notification per order'])
  assert.equal(preview, '/pstack-autopilot Start from main and complete fix duplicate notifications. Limit changes to notification retries. Run the retry test and confirm one notification per order. After cross-vendor blind review, report the local branch and frozen commit. Do not push or merge.')
  for (const { path, alt, caption } of manifest.screenshots) {
    assert.ok(caption.trim() && caption.length <= 120, path)
    assert.equal(alt, caption, path)
    assert.doesNotMatch(alt, /\p{Nd}/u, path)
    assert.doesNotMatch(`${caption} ${alt}`, /\p{Script=Han}|\b(?:Chinese|light)\b/iu, path)
    const png = readFileSync(join(root, path))
    assert.ok(png.length <= 1536 * 1024, path)
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1600, 1000], path)
  }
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
  const { screenshots } = JSON.parse(readFileSync(join(root, manifestFile)))
  const entry = { commit: head, contentHash, images: { screenshots: screenshots.map(({ path, alt }) => ({ path, alt })) } }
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
  assert.equal(checkOrca(commands, screenshots, head, true, true).ok, true)
  assert.equal(checkOrca(commands, screenshots, head, false, true).ok, false)
  assert.equal(checkOrca(commands, screenshots, 'c'.repeat(40), true, true).ok, false)
  entry.images.screenshots[0].alt = 'Different public caption'
  assert.equal(checkOrca(commands, screenshots, head, true, true).ok, false)
  entry.images.screenshots[0].alt = screenshots[0].alt
  entry.contentHash = 'd'.repeat(64)
  assert.equal(checkOrca(commands, screenshots, head, true, true).ok, false)
})
