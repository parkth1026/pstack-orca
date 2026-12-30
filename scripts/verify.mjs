#!/usr/bin/env node
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { orcaLaunch } from '../main.mjs'
import { buildTree } from './build-tree.mjs'
import { readPinnedVersion } from './upstream.mjs'
import { CONFIG_FILE, INSTALL_STATE_FILE, openConfigFile } from './config-store.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const INSTALL_CLI = join(ROOT, 'scripts', 'install.mjs')
const PANEL_CHECKS = join(ROOT, '.agents', 'skills', 'verify-pstack-orca', 'scripts', 'panel-browser.mjs')
const PLUGIN_VERSION = JSON.parse(readFileSync(join(ROOT, 'orca-plugin.json'), 'utf8')).version
const SEMVER_RE = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/
const UNSAFE_CMD_RE = /["%!&|<>^\r\n]/
const ORCA_CHECKS = ['validate', 'inspect', 'check', 'test', 'release-entry']
const VALUE_FLAGS = new Set(['--upstream', '--release'])

const step = (id, status, exitCode, summary) => ({ id, status, exitCode, summary })
const fileHash = (p) => (existsSync(p) ? createHash('sha256').update(readFileSync(p)).digest('hex') : null)
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024, ...opts })

export function checkChangelogPolicy({ changelogText, pluginVersion, releaseVersion } = {}) {
  const text = String(changelogText || '').replace(/\r\n/g, '\n')
  if (releaseVersion !== undefined && releaseVersion !== null) {
    if (typeof releaseVersion !== 'string' || !SEMVER_RE.test(releaseVersion)) return { ok: false, message: `Invalid --release version: '${String(releaseVersion)}'` }
    if (pluginVersion !== releaseVersion) return { ok: false, message: `orca-plugin.json (${pluginVersion}) does not match --release ${releaseVersion}` }
    const esc = releaseVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (!new RegExp(`^## \\[${esc}\\](?:\\s|$)`, 'm').test(text)) return { ok: false, message: `CHANGELOG.md missing "## [${releaseVersion}]" heading` }
    return { ok: true, message: `release ${releaseVersion} matches orca-plugin.json and CHANGELOG.md` }
  }
  return /^## Unreleased\s*$/m.test(text)
    ? { ok: true, message: 'CHANGELOG.md contains ## Unreleased' }
    : { ok: false, message: 'CHANGELOG.md missing "## Unreleased" heading' }
}

export function parseArgs(argv) {
  const opts = { json: false, skipOrca: false, skipE2e: false, upstream: undefined, release: undefined }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--json') { opts.json = true; continue }
    if (arg === '--skip-orca') { opts.skipOrca = true; continue }
    if (arg === '--skip-e2e') { opts.skipE2e = true; continue }
    const eqIdx = arg.indexOf('=')
    if (eqIdx !== -1) {
      const name = arg.slice(0, eqIdx)
      if (!VALUE_FLAGS.has(name)) return { ok: false, json: argv.includes('--json'), error: `Unknown flag: ${arg}` }
      opts[name.slice(2)] = arg.slice(eqIdx + 1)
      continue
    }
    if (VALUE_FLAGS.has(arg)) {
      const next = argv[i + 1]
      if (next !== undefined && !next.startsWith('--')) {
        opts[arg.slice(2)] = next
        i += 1
      } else {
        opts[arg.slice(2)] = ''
      }
      continue
    }
    return { ok: false, json: argv.includes('--json'), error: arg.startsWith('-') ? `Unknown flag: ${arg}` : `Unexpected argument: ${arg}` }
  }
  return { ok: true, opts }
}

function runOrca(command, args, env) {
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(command)) {
    if ([command, ...args].some((p) => typeof p !== 'string' || UNSAFE_CMD_RE.test(p))) return { status: 1, stdout: '', stderr: 'Unsafe cmd.exe argument' }
    const line = [command, ...args].map((p) => `"${p}"`).join(' ')
    return run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], { env, windowsVerbatimArguments: true })
  }
  return run(command, args, { env })
}

function parseTrailingJson(stdout) {
  const s = (stdout || '').trim()
  try { return JSON.parse(s) } catch {}
  const idx = s.lastIndexOf('\n{')
  try { return idx !== -1 ? JSON.parse(s.slice(idx + 1)) : null } catch { return null }
}

export function stepUnitTests() {
  const files = readdirSync(join(ROOT, 'test')).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => join(ROOT, 'test', f))
  const res = run(process.execPath, ['--test', ...files])
  const ok = res.status === 0
  return step('unit-tests', ok ? 'pass' : 'fail', res.status ?? 1, ok ? `${files.length} files, ${res.stdout?.match(/^ℹ pass (\d+)/m)?.[1] ?? '?'} passed` : `${res.stdout?.match(/^ℹ fail (\d+)/m)?.[1] ?? '?'} failed`)
}

export function stepBuildTreeCheck(upstreamFlag) {
  let upstream = null
  if (upstreamFlag !== undefined) {
    const target = upstreamFlag ? resolvePath(upstreamFlag) : ''
    if (!target || !existsSync(target)) {
      return step('build-tree-check', 'fail', 1, upstreamFlag ? `explicit --upstream not found: ${upstreamFlag}` : 'explicit --upstream requires a path')
    }
    upstream = target
  } else {
    const candidates = [process.env.PSTACK_UPSTREAM, join(ROOT, '.references', 'upstream'), resolvePath(ROOT, '..', 'pstack-orca', '.references', 'upstream')]
      .filter(Boolean)
      .map((p) => resolvePath(p))
    upstream = candidates.find((p) => existsSync(p))
    if (!upstream) return step('build-tree-check', 'skipped', null, 'upstream checkout not found')
  }
  const pinned = readPinnedVersion()
  if (!pinned?.commit) return step('build-tree-check', 'fail', 1, 'missing pinned commit in tree/VERSION')
  const tmp = mkdtempSync(join(tmpdir(), 'pstack-upstream-'))
  const repo = join(tmp, 'repo')
  try {
    const cloned = run('git', ['clone', '--quiet', '--shared', '-c', 'core.autocrlf=false', upstream, repo])
    if (cloned.status !== 0) return step('build-tree-check', 'fail', cloned.status ?? 1, (cloned.stderr || 'git clone failed').trim())
    const co = run('git', ['-C', repo, '-c', 'core.autocrlf=false', 'checkout', '--quiet', '--detach', pinned.commit])
    if (co.status !== 0) return step('build-tree-check', 'fail', co.status ?? 1, (co.stderr || 'git checkout failed').trim())
    const res = buildTree({ source: repo, check: true })
    if (!res.ok) return step('build-tree-check', 'fail', 1, res.code === 'tree_drifted' ? `${res.drifted.length} drifted files` : (res.problems?.[0] || res.code))
    return step('build-tree-check', 'pass', 0, `tree/ matches ${pinned.version} (${pinned.commit.slice(0, 7)})`)
  } finally { rmSync(tmp, { recursive: true, force: true, maxRetries: 4 }) }
}

export function runOrcaChecks() {
  const { command, env } = orcaLaunch()
  const checks = {}
  for (const name of ORCA_CHECKS) {
    const args = ['plugin', name, '.', '--json']
    let res = runOrca(command, args, env)
    if (res.error?.code === 'ENOENT' && command === 'orca-ide' && !env.ORCA_CLI_COMMAND) {
      res = runOrca('orca', args, env)
    }
    if (name === 'validate' && res.error?.code === 'ENOENT') return null
    const data = parseTrailingJson(res.stdout)
    checks[name] = { ok: res.status === 0 && data?.ok === true, exitCode: res.status, result: data?.result }
  }
  return checks
}

function stepOrcaPlugin(skip) {
  if (skip) return step('orca-plugin', 'skipped', null, 'skipped via --skip-orca')
  const checks = runOrcaChecks()
  if (!checks) return step('orca-plugin', 'skipped', null, 'Orca CLI unavailable')
  for (const [name, check] of Object.entries(checks)) {
    if (!check.ok) return step('orca-plugin', 'fail', check.exitCode || 1, `orca plugin ${name} failed`)
  }
  return step('orca-plugin', 'pass', 0, `${ORCA_CHECKS.join(', ')} ok`)
}

function stepPanelBrowser() {
  const res = run(process.execPath, [PANEL_CHECKS])
  if (res.status === 2) return step('panel-browser', 'skipped', null, 'playwright-core not found')
  const summary = res.stdout?.match(/^\d+\/\d+ passed in .*$/m)?.[0]
  if (res.status === 0) return step('panel-browser', 'pass', 0, summary)
  const failed = [...(res.stdout ?? '').matchAll(/^FAIL (.*)$/gm)].map(([, name]) => name)
  return step('panel-browser', 'fail', res.status ?? 1, failed.length ? `${summary}: ${failed.join('; ')}` : (res.stderr || 'no result').trim().split('\n')[0])
}

function stepIsolatedE2e(skip) {
  if (skip) return step('isolated-cli-e2e', 'skipped', null, 'skipped via --skip-e2e')
  const [home, legacyHome] = [mkdtempSync(join(tmpdir(), 'pstack-verify-')), mkdtempSync(join(tmpdir(), 'pstack-legacy-'))]
  const cli = (targetHome, ...args) => {
    const res = run(process.execPath, [INSTALL_CLI, ...args, '--home', targetHome, '--json'])
    try {
      return { status: res.status, data: JSON.parse(res.stdout) }
    } catch {
      throw new Error(`install.mjs ${args[0]} exited ${res.status}: ${(res.stderr || res.stdout || '').trim()}`)
    }
  }
  try {
    for (const rel of ['.claude', '.codex', join('.gemini', 'config')]) mkdirSync(join(home, rel), { recursive: true })
    const cfgPath = join(home, '.config', 'pstack-orca', CONFIG_FILE)
    const statePath = join(home, '.config', 'pstack-orca', INSTALL_STATE_FILE)
    const st0 = cli(home, 'status')
    assert.deepEqual([st0.status, st0.data.legacy.detected, existsSync(cfgPath), existsSync(statePath)], [0, false, false, false])
    const st0ById = Object.fromEntries(st0.data.firstClassHosts.map((h) => [h.id, h]))
    for (const id of ['claude', 'codex', 'antigravity']) {
      assert.deepEqual([st0ById[id]?.installed, st0ById[id]?.fileCount], [false, 0])
    }

    const synced = cli(home, 'sync', '--hosts', 'codex,antigravity,claude')
    assert.deepEqual([synced.status, synced.data.skipped], [0, []])
    const syncedCfgRaw = readFileSync(cfgPath, 'utf8')
    const syncedCfg = JSON.parse(syncedCfgRaw)
    const syncedState = JSON.parse(readFileSync(statePath, 'utf8'))
    assert.deepEqual(Object.keys(syncedCfg), ['version', 'routing'])
    assert.ok(Buffer.byteLength(syncedCfgRaw) < 1024)
    assert.deepEqual(Object.keys(syncedState), ['version', 'pluginVersion', 'installed'])
    const byId = Object.fromEntries(cli(home, 'status').data.firstClassHosts.map((h) => [h.id, h]))
    assert.ok(byId.claude.fileCount > 0)
    assert.equal(byId.claude.fileCount, byId.antigravity.fileCount)
    assert.ok(byId.codex.fileCount > byId.antigravity.fileCount)

    const rm = cli(home, 'remove', '--hosts', 'codex')
    assert.deepEqual([rm.status, rm.data.keptModified], [0, []])
    assert.ok(rm.data.keptSharedFiles > 0)
    assert.ok(rm.data.deletedFiles > 0)
    assert.equal(rm.data.deletedFiles + rm.data.keptSharedFiles, byId.codex.fileCount)
    assert.equal(synced.data.writtenFiles, byId.claude.fileCount + byId.codex.fileCount + (byId.antigravity.fileCount - rm.data.keptSharedFiles))

    const [validFile, badFile] = [join(home, 'valid.json'), join(home, 'bad.json')]
    writeFileSync(validFile, JSON.stringify({ code: { agent: 'codex', model: 'gpt-5.4', effort: 'high' } }))
    writeFileSync(badFile, JSON.stringify({ code: { agent: 'claude', effort: 'high' } }))
    const stateBeforeRouting = readFileSync(statePath, 'utf8')
    assert.equal(cli(home, 'save-routing', '--routing-file', validFile).status, 0)
    assert.equal(readFileSync(statePath, 'utf8'), stateBeforeRouting)
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(cfgPath, 'utf8'))), ['version', 'routing'])
    const beforeBad = readFileSync(cfgPath, 'utf8')
    const bad = cli(home, 'save-routing', '--routing-file', badFile)
    assert.deepEqual([bad.status, bad.data.code, readFileSync(cfgPath, 'utf8')], [1, 'invalid_config', beforeBad])
    const leg = cli(home, 'save-routing', '--worker', 'codex', '--reviewers', 'claude,antigravity', '--judge', 'auto')
    assert.deepEqual([leg.status, leg.data.routing.code, leg.data.routing.reviewers], [0, { agent: 'codex' }, [{ agent: 'claude' }, { agent: 'antigravity' }]])
    const reset = cli(home, 'save-routing', '--reset')
    assert.deepEqual([reset.status, reset.data.routing], [0, {}])

    mkdirSync(join(legacyHome, '.pstack-orca'), { recursive: true })
    mkdirSync(join(legacyHome, '.codex', 'skills', 'poteto-mode'), { recursive: true })
    writeFileSync(join(legacyHome, '.codex', 'skills', 'poteto-mode', '.pstack-orca.json'), '{}')
    const blocked = cli(legacyHome, 'sync', '--hosts', 'codex')
    assert.deepEqual([blocked.status, blocked.data.code], [1, 'legacy_detected'])
    const noConfirm = cli(legacyHome, 'cleanup-legacy')
    assert.deepEqual([noConfirm.status, noConfirm.data.code], [1, 'confirmation_required'])
    assert.equal(cli(legacyHome, 'cleanup-legacy', '--confirm').status, 0)
    assert.equal(cli(legacyHome, 'sync', '--hosts', 'codex').status, 0)
    return step('isolated-cli-e2e', 'pass', 0, `status, sync(${synced.data.writtenFiles}), remove(${rm.data.deletedFiles}/${rm.data.keptSharedFiles}), routing, legacy cleanup ok`)
  } catch (err) { return step('isolated-cli-e2e', 'fail', 1, err.message) } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 4 })
    rmSync(legacyHome, { recursive: true, force: true, maxRetries: 4 })
  }
}

function main(argv) {
  const parsed = parseArgs(argv)
  if (!parsed.ok) {
    if (parsed.json) console.log(JSON.stringify({ ok: false, error: parsed.error }, null, 2))
    else console.error(parsed.error)
    process.exitCode = 1
    return
  }
  const { opts } = parsed
  const userConfigPath = openConfigFile(CONFIG_FILE).path
  const userStatePath = openConfigFile(INSTALL_STATE_FILE).path
  const beforeConfigHash = fileHash(userConfigPath)
  const beforeStateHash = fileHash(userStatePath)
  let changelogRes
  try {
    changelogRes = checkChangelogPolicy({ changelogText: readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8'), pluginVersion: PLUGIN_VERSION, releaseVersion: opts.release })
  } catch (err) {
    changelogRes = { ok: false, message: err.code === 'ENOENT' ? 'CHANGELOG.md not found' : `Failed to read CHANGELOG.md: ${err.message}` }
  }
  const steps = [
    stepUnitTests(),
    stepBuildTreeCheck(opts.upstream),
    step('changelog-policy', changelogRes.ok ? 'pass' : 'fail', changelogRes.ok ? 0 : 1, changelogRes.message),
    stepOrcaPlugin(opts.skipOrca),
    stepPanelBrowser(),
    stepIsolatedE2e(opts.skipE2e),
  ]
  const userConfigUnchanged = beforeConfigHash === fileHash(userConfigPath) && beforeStateHash === fileHash(userStatePath)
  const counts = { pass: 0, fail: 0, skipped: 0 }
  for (const s of steps) counts[s.status] += 1
  const ok = counts.fail === 0 && userConfigUnchanged
  let commit = null
  try { commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim() } catch {}
  const report = { ok, commit, version: PLUGIN_VERSION, counts, userConfigUnchanged, steps }
  if (opts.json) console.log(JSON.stringify(report, null, 2))
  else {
    for (const s of steps) console.log(`${s.status.toUpperCase().padEnd(7)} ${s.id.padEnd(18)} ${s.summary}`)
    console.log(`CONFIG  userConfigUnchanged=${userConfigUnchanged} | pass=${counts.pass} fail=${counts.fail} skipped=${counts.skipped}`)
  }
  process.exitCode = ok ? 0 : 1
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
