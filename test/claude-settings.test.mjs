import assert from 'node:assert/strict'
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { install, uninstall, pstackHome, status, summarize } from '../skill-placement.mjs'
import { contents, fingerprint } from '../runtime/integrity.mjs'
import { auditLegacy } from '../scripts/legacy-audit.mjs'

const market = 'pstack-orca-private'
const key = 'pstack-orca@' + market
const read = file => JSON.parse(readFileSync(file))
function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'Claude profile '))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }))
  for (const dir of ['.claude', '.codex']) mkdirSync(join(home, dir))
  const file = join(home, '.claude/settings.json')
  const save = data => writeFileSync(file, JSON.stringify(data))
  return { home, file, save, claude: { home, only: ['claude'] }, root: join(pstackHome(home), 'claude-plugin') }
}

test('Claude startup registration follows the shared preview and leaves other settings private', t => {
  const { home, file, save, claude, root } = fixture(t)
  const user = { model: 'keep', env: { CLAUDE_CODE_PLUGIN_DIRS: 'other plugin', PRIVATE_VALUE: 'private-sentinel' },
    enabledPlugins: { 'existing@other': true } }
  save(user)
  const dry = install({ ...claude, dryRun: true })
  assert.deepEqual(read(file), user)
  assert.equal(existsSync(pstackHome(home)), false)
  assert.match(summarize(dry), /extraKnownMarketplaces, enabledPlugins/)
  const first = install(claude)
  assert.deepEqual(first.impact, dry.impact)
  const help = readFileSync(join(root, 'skills/poteto-help/SKILL.md'), 'utf8')
  assert.ok(help.includes(first.releaseRoot.replaceAll('\\', '/') + '/skills/poteto-help/references/'))
  assert.ok(help.includes('tree/skills/poteto-help/references/recipes.md'))
  assert.ok(!help.includes('tree/claude-plugin/'))
  const mode = readFileSync(join(root, 'skills/poteto-mode/SKILL.md'), 'utf8')
  const release = first.releaseRoot.replaceAll('\\', '/')
  assert.ok(mode.includes('Read ' + release + '/skills/poteto-mode/worker.md before anything else.'))
  assert.ok(mode.includes('node "' + release + '/runtime/check.mjs" claude role:poteto-agent'))
  assert.equal(dry.claudeSettings.registered, false)
  assert.equal(first.claudeSettings.registered, true)
  const installed = read(file)
  assert.deepEqual(installed.extraKnownMarketplaces[market].source, { source: 'directory', path: root })
  assert.deepEqual(installed.env, user.env)
  assert.deepEqual(installed.enabledPlugins, { ...user.enabledPlugins, [key]: true })
  const before = fingerprint(contents(home))
  const repeat = install(claude)
  const report = status(claude)
  assert.equal(report.claudeSettings.registered, true)
  assert.doesNotMatch(summarize(report), /--plugin-dir/)
  assert.doesNotMatch(JSON.stringify([first, report, read(join(pstackHome(home), '.hosts.json'))]), /private-sentinel|other plugin/)
  assert.equal(repeat.impact.hosts[0].filesChanged, 0)
  assert.equal(fingerprint(contents(home)), before)
  installed.enabledPlugins['later@other'] = true
  installed.other = true
  save(installed)
  const preview = uninstall({ ...claude, dryRun: true })
  assert.deepEqual(read(file), installed)
  assert.deepEqual(uninstall(claude).impact, preview.impact)
  user.enabledPlugins['later@other'] = true
  assert.deepEqual(read(file), { ...user, other: true })
})

test('a preexisting directory belongs to the user, including Windows spelling variants', t => {
  const { file, save, claude, root } = fixture(t)
  const path = process.platform === 'win32' ? root.toUpperCase().replaceAll('\\', '/') : root
  save({ extraKnownMarketplaces: { [market]: { source: { source: 'directory', path } } }, enabledPlugins: { [key]: true } })
  const original = readFileSync(file)
  install(claude)
  assert.deepEqual(readFileSync(file), original)
  uninstall(claude)
  assert.deepEqual(readFileSync(file), original)
})

test('other host operations preserve ownership and only explicit Claude installation repairs drift', t => {
  const { home, file, claude } = fixture(t)
  const codex = { home, only: ['codex'] }
  install(claude)
  install(codex)
  uninstall(codex)
  assert.ok(read(file).enabledPlugins[key])
  uninstall(claude)
  assert.ok(existsSync(join(home, '.claude')))
  assert.equal(existsSync(file), false)
  install({ home })
  rmSync(file)
  install(codex)
  assert.equal(existsSync(file), false)
  assert.equal(status(claude).claudeSettings.registered, false)
  assert.match(summarize(status(claude)), /install --agent claude/)
  assert.equal(install(claude).impact.hosts[0].filesChanged, 1)
  uninstall(claude)
  assert.ok(existsSync(join(home, '.codex/skills/poteto-mode/SKILL.md')))
  assert.equal(existsSync(file), false)
})

test('unsafe or malformed settings fail before deployment and never disclose contents', t => {
  const { home, file, claude } = fixture(t)
  for (const value of ['{"secret":"private-sentinel",', 'null', '[]', '{"enabledPlugins":[]}',
    '{"extraKnownMarketplaces":{"pstack-orca-private":{"source":{"source":"github"}}}}',
    '{"enabledPlugins":{"pstack-orca@pstack-orca-private":false}}']) {
    writeFileSync(file, value)
    assert.throws(() => install(claude), e => /settings.json/.test(e.message) && !e.message.includes('private-sentinel'))
    assert.equal(readFileSync(file, 'utf8'), value)
    assert.ok(!existsSync(pstackHome(home)))
  }
  linkSync(file, join(home, 'elsewhere'))
  assert.throws(() => install(claude), /Unsafe/)
  assert.ok(!existsSync(pstackHome(home)))
})

test('concurrent settings edit aborts registration and rolls back the private plugin', t => {
  const { file, save, claude, root } = fixture(t)
  save({ model: 'old' })
  assert.throws(() => install({ ...claude, onImpact: () => save({ model: 'new' }) }), /changed during deployment/)
  assert.deepEqual(read(file), { model: 'new' })
  assert.equal(existsSync(join(root, '.claude-plugin/plugin.json')), false)
  assert.equal(existsSync(join(pstackHome(claude.home), '.hosts.json')), false)
})

test('Claude metadata cleanup keeps other plugins and refuses an actual shared cache', t => {
  const { home, file, claude, root } = fixture(t)
  install(claude)
  const plugins = join(home, '.claude/plugins')
  const cache = join(plugins, 'cache', market, 'pstack-orca')
  const known = join(plugins, 'known_marketplaces.json')
  const installed = join(plugins, 'installed_plugins.json')
  mkdirSync(plugins)
  const other = { source: { source: 'directory', path: home } }
  const record = { scope: 'user', installPath: join(cache, '0.2.0') }
  writeFileSync(known, JSON.stringify({ other, [market]: { ...read(file).extraKnownMarketplaces[market], installLocation: root } }))
  writeFileSync(installed, JSON.stringify({ version: 2, plugins: { other: [], [key]: [record] } }))
  assert.equal(auditLegacy({ home }).claudeRegistrations, 0)
  mkdirSync(cache, { recursive: true })
  assert.equal(auditLegacy({ home }).claudeRegistrations, 1)
  assert.throws(() => install(claude), /visible to Grok/)
  assert.match(summarize(status(claude)), /visible to Grok/)
  rmSync(cache, { recursive: true })
  uninstall(claude)
  assert.deepEqual(read(known), { other })
  assert.deepEqual(read(installed), { version: 2, plugins: { other: [] } })
})

test('uninstall retains a later decision to disable the plugin', t => {
  const { file, save, claude } = fixture(t)
  install(claude)
  const settings = read(file)
  settings.enabledPlugins[key] = false
  save(settings)
  assert.throws(() => install(claude), /disabled/)
  uninstall(claude)
  assert.deepEqual(read(file), { enabledPlugins: { [key]: false } })
})
