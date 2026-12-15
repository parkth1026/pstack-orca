import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { autoSync, install, uninstall, pstackHome, status, summarize } from '../skill-placement.mjs'
import { digest } from '../deployment.mjs'

const market = 'pstack-orca-private'
const key = 'pstack-orca@' + market
const readJson = file => JSON.parse(readFileSync(file, 'utf8'))

function buildLegacy032Fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'claude-032-upgrade-'))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }))
  for (const dir of ['.claude/plugins', '.codex']) mkdirSync(join(home, dir), { recursive: true })

  // Install codex first to get a valid release & registry skeleton, then synthesize 0.3.2 claude-plugin state
  const baseInstall = install({ home, only: ['codex'] })
  const target = pstackHome(home)
  const legacyRoot = join(target, 'claude-plugin')
  mkdirSync(join(legacyRoot, '.claude-plugin'), { recursive: true })
  mkdirSync(join(legacyRoot, 'skills', 'poteto-mode'), { recursive: true })
  mkdirSync(join(legacyRoot, 'agents'), { recursive: true })

  const legacyFiles = {
    '.claude-plugin/plugin.json': '{"name":"pstack-orca","version":"0.3.2"}\n',
    '.claude-plugin/marketplace.json': '{"name":"pstack-orca-private"}\n',
    'skills/poteto-mode/SKILL.md': '# poteto-mode\n',
    'skills/poteto-mode/.parkth1026-pstack-orca.json': JSON.stringify({
      owner: 'parkth1026/pstack-orca',
      agent: 'claude',
      version: baseInstall.version,
      release: baseInstall.impact.targetRelease,
      skill: 'poteto-mode',
    }) + '\n',
    'agents/poteto-agent.md': '---\nname: poteto-agent\n---\n',
  }
  const hashes = {}
  for (const [rel, content] of Object.entries(legacyFiles)) {
    writeFileSync(join(legacyRoot, rel), content)
    hashes[rel] = digest(content)
  }

  const settingsPath = join(home, '.claude/settings.json')
  const userSettings = {
    model: 'keep',
    env: { PRIVATE_VALUE: 'private-sentinel' },
    extraKnownMarketplaces: {
      [market]: { source: { source: 'directory', path: legacyRoot }, autoUpdate: false },
    },
    enabledPlugins: {
      'existing@other': true,
      [key]: true,
    },
  }
  writeFileSync(settingsPath, JSON.stringify(userSettings, null, 2) + '\n')

  const knownPath = join(home, '.claude/plugins/known_marketplaces.json')
  const installedPath = join(home, '.claude/plugins/installed_plugins.json')
  const cacheBase = join(home, '.claude/plugins/cache', market, 'pstack-orca')
  writeFileSync(knownPath, JSON.stringify({
    other: { source: { source: 'directory', path: home } },
    [market]: { source: { source: 'directory', path: legacyRoot }, installLocation: legacyRoot },
  }))
  writeFileSync(installedPath, JSON.stringify({
    version: 2,
    plugins: {
      other: [],
      [key]: [{ scope: 'user', installPath: join(cacheBase, '0.3.2') }],
    },
  }))

  const hostsPath = join(target, '.hosts.json')
  const state = readJson(hostsPath)
  state.pluginVersion = '0.3.2'
  state.hosts = ['claude', 'codex']
  state.entries.claude = {
    root: legacyRoot,
    files: hashes,
    startup: ['extraKnownMarketplaces', market, key, 'index', 'registration'],
  }
  writeFileSync(hostsPath, JSON.stringify(state) + '\n')

  return { home, legacyRoot, settingsPath, knownPath, installedPath }
}

test('an explicit global Claude install writes skills and roles without touching settings.json', t => {
  const home = mkdtempSync(join(tmpdir(), 'claude-standard-'))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }))
  mkdirSync(join(home, '.claude'), { recursive: true })
  const settingsPath = join(home, '.claude/settings.json')
  const original = JSON.stringify({ model: 'opus', enabledPlugins: { 'user@plugin': true } })
  writeFileSync(settingsPath, original)

  const dry = install({ home, only: ['claude'], claudeProfile: 'global', dryRun: true })
  assert.doesNotMatch(summarize(dry), /extraKnownMarketplaces|pstack-orca:/)
  const applied = install({ home, only: ['claude'], claudeProfile: 'global' })
  assert.equal(readFileSync(settingsPath, 'utf8'), original)
  assert.equal(existsSync(join(pstackHome(home), 'claude-plugin')), false)
  assert.equal(existsSync(join(home, '.claude/skills/setup-pstack/SKILL.md')), true)
  assert.equal(existsSync(join(home, '.claude/agents/poteto-agent.md')), true)
  assert.equal(existsSync(join(home, '.claude/agents/comment-sicko.md')), true)

  const help = readFileSync(join(home, '.claude/skills/poteto-help/SKILL.md'), 'utf8')
  assert.ok(help.includes(applied.releaseRoot.replaceAll('\\', '/') + '/skills/poteto-help/references/'))
  assert.doesNotMatch(help, /pstack-orca:/)

  uninstall({ home, only: ['claude'] })
  assert.equal(readFileSync(settingsPath, 'utf8'), original)
  assert.equal(existsSync(join(home, '.claude/skills/setup-pstack')), false)
})

test('upgrading from 0.3.2 retires claude-plugin and settings.json registration even if a plugin cache folder exists', t => {
  const { home, legacyRoot, settingsPath, knownPath, installedPath } = buildLegacy032Fixture(t)
  mkdirSync(join(home, '.claude/plugins/cache', market, 'pstack-orca/0.3.2'), { recursive: true })

  const beforeStatus = status({ home })
  assert.equal(beforeStatus.upgradeAvailable, true)

  const upgraded = autoSync({ home })
  assert.ok(upgraded)
  assert.equal(existsSync(legacyRoot), false)
  assert.equal(existsSync(join(home, '.claude/skills/setup-pstack/SKILL.md')), false)
  assert.equal(existsSync(join(pstackHome(home), 'claude-profile/skills/setup-pstack/SKILL.md')), true)
  assert.equal(existsSync(join(pstackHome(home), 'claude-profile/agents/poteto-agent.md')), true)

  const cleanedSettings = readJson(settingsPath)
  assert.equal(cleanedSettings.model, 'keep')
  assert.deepEqual(cleanedSettings.env, { PRIVATE_VALUE: 'private-sentinel' })
  assert.equal(cleanedSettings.extraKnownMarketplaces, undefined)
  assert.deepEqual(cleanedSettings.enabledPlugins, { 'existing@other': true })

  assert.deepEqual(readJson(knownPath), { other: { source: { source: 'directory', path: home } } })
  assert.deepEqual(readJson(installedPath), { version: 2, plugins: { other: [] } })

  const afterStatus = status({ home })
  assert.equal(afterStatus.upgradeAvailable, false)
  assert.doesNotMatch(summarize(afterStatus, { inOrca: true }), /pstack-orca:/)
})

test('uninstalling an unmigrated 0.3.2 Claude installation cleans up claude-plugin and settings.json', t => {
  const { home, legacyRoot, settingsPath } = buildLegacy032Fixture(t)
  uninstall({ home, only: ['claude'] })
  assert.equal(existsSync(legacyRoot), false)
  const cleanedSettings = readJson(settingsPath)
  assert.equal(cleanedSettings.extraKnownMarketplaces, undefined)
  assert.deepEqual(cleanedSettings.enabledPlugins, { 'existing@other': true })
})

test('rollback cleans newly created empty skill folders and orphan initial bundle directories so retries install cleanly', t => {
  const { home, settingsPath } = buildLegacy032Fixture(t)
  const concurrent = readJson(settingsPath)
  concurrent.model = 'changed-concurrently'
  assert.throws(
    () => install({ home, only: ['codex'], onImpact: () => writeFileSync(settingsPath, JSON.stringify(concurrent)) }),
    /changed during deployment/,
  )
  assert.equal(existsSync(join(home, '.claude/skills')), false)
  const retried = autoSync({ home })
  assert.equal(retried.agents.find(a => a.agent === 'claude').placed, 61)

  const freshHome = mkdtempSync(join(tmpdir(), 'rollback-fresh-'))
  t.after(() => rmSync(freshHome, { recursive: true, force: true, maxRetries: 5 }))
  mkdirSync(join(freshHome, '.codex'), { recursive: true })
  assert.throws(
    () => install({
      home: freshHome,
      onImpact: () => {
        mkdirSync(join(freshHome, '.codex/agents'), { recursive: true })
        writeFileSync(join(freshHome, '.codex/agents/poteto-agent.toml'), 'concurrent')
      },
    }),
    /changed during deployment/,
  )
  rmSync(join(freshHome, '.codex/agents/poteto-agent.toml'))
  assert.equal(install({ home: freshHome }).agents.find(a => a.agent === 'codex').placed, 61)
})

test('uninstall decisions persist across blank-home opt-out, 0.3.2 full/partial uninstalls, stale locks, and concurrent uninstalls', t => {
  // 1. Blank-home uninstall persists opt-out
  const blank = mkdtempSync(join(tmpdir(), 'blank-optout-'))
  t.after(() => rmSync(blank, { recursive: true, force: true, maxRetries: 5 }))
  mkdirSync(join(blank, '.claude'), { recursive: true })
  mkdirSync(join(blank, '.codex'), { recursive: true })
  uninstall({ home: blank, only: ['claude'] })
  const syncedBlank = autoSync({ home: blank })
  assert.equal(syncedBlank, null)
  assert.equal(existsSync(join(blank, '.claude/skills')), false)
  assert.equal(existsSync(join(blank, '.codex/skills/poteto-mode/SKILL.md')), false)
  install({ home: blank, only: ['codex'] })
  assert.equal(existsSync(join(blank, '.codex/skills/poteto-mode/SKILL.md')), true)

  // 2. 0.3.2 full uninstall (hosts: [], no removed key) is respected by 0.4.0 autoSync
  const legacyEmpty = mkdtempSync(join(tmpdir(), 'legacy-empty-'))
  t.after(() => rmSync(legacyEmpty, { recursive: true, force: true, maxRetries: 5 }))
  mkdirSync(join(legacyEmpty, '.claude'), { recursive: true })
  install({ home: legacyEmpty })
  uninstall({ home: legacyEmpty })
  const hostsFile = join(pstackHome(legacyEmpty), '.hosts.json')
  const oldState = readJson(hostsFile)
  delete oldState.removed
  oldState.pluginVersion = '0.3.2'
  writeFileSync(hostsFile, JSON.stringify(oldState) + '\n')
  assert.equal(autoSync({ home: legacyEmpty }), null)
  assert.equal(existsSync(join(legacyEmpty, '.claude/skills/poteto-mode')), false)

  // 3. Stale dead-PID .install.lock is reclaimed automatically
  writeFileSync(join(pstackHome(blank), '.install.lock'), JSON.stringify({ pid: 99999999, startedAt: 0 }))
  assert.equal(install({ home: blank, only: ['claude'] }).agents.find(a => a.agent === 'claude').placed, 61)
})
