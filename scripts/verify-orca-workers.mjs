#!/usr/bin/env node
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { executionMode, isAgentId, orcaCommand, supportedHosts } from '../runtime/execution.mjs'
import { digest, isDigest } from '../runtime/integrity.mjs'

const repo = dirname(dirname(fileURLToPath(import.meta.url)))
const args = process.argv.slice(2)
const requested = args.length ? [...new Set(args.flatMap(a => a.split(',').map(id => id.trim())))] : ['copilot', 'dsh', 'grok']
const report = {
  ok: false, complete: false, dispatched: false, source: 'codex', requested,
  passed: [], notInstalled: [], failed: [], targets: Object.create(null),
}

function verify(home) {
  const codex = join(home, '.codex')
  mkdirSync(codex)
  const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: codex }
  function run(command, ...argv) {
    const result = spawnSync(command, argv, {
      cwd: repo, env, encoding: 'utf8', timeout: 90000, windowsHide: true, maxBuffer: 16 * 1024 * 1024,
    })
    if (result.error) throw result.error
    if (result.signal) throw Error('Interrupted: ' + result.signal)
    return result
  }
  function json(...argv) {
    const { status, stdout, stderr } = run(...argv)
    if (status !== 0) throw Error((stderr || stdout || 'Command failed: ' + status).trim().slice(0, 1500))
    return JSON.parse(stdout)
  }

  const base = join(home, '.parkth1026-pstack-orca')
  const registry = join(base, '.hosts.json')
  const config = join(base, 'config/pstack-models.md')
  const { releaseRoot } = json(process.execPath, 'scripts/place.mjs', 'install', '--home', home, '--agent', 'codex', '--json')
  const release = basename(releaseRoot)
  assert.ok(isDigest(release))
  assert.equal(releaseRoot, join(base, 'releases', release))
  const inventory = readFileSync(registry)
  const state = JSON.parse(inventory)
  assert.equal(state.release, release)
  assert.deepEqual(state.hosts, ['codex'])
  report.release = release
  report.registered = state.hosts

  const check = join(releaseRoot, 'runtime/check.mjs')
  const models = (...argv) => json(process.execPath, join(releaseRoot, 'runtime/models.mjs'), ...argv)
  const adapter = join(releaseRoot, 'docs/harness/orca.md')
  assert.ok(statSync(adapter).isFile())
  const entries = [
    ['poteto-mode', 'skills/poteto-mode/SKILL.md', 'skills/poteto-mode/SKILL.md'],
    ['role:poteto-agent', 'agents/poteto-agent.toml', 'agents/poteto-agent.md'],
  ]
  for (const [entry, local] of entries) {
    const path = join(codex, local)
    assert.deepEqual(json(process.execPath, check, 'codex', entry), { host: 'codex', entry, release, path, mode: 'orca', adapter })
    assert.ok(statSync(path).isFile())
  }

  const preview = models('setup', 'codex', 'medium')
  assert.equal(preview.state, 'preview')
  assert.ok(isDigest(preview.confirm))
  assert.ok(preview.routes.every(r => !['grok', 'cursor'].includes(r.agent)), 'Unexpected automatic peer')
  const saved = models('setup', 'codex', 'medium', '--confirm', preview.confirm)
  assert.equal(saved.state, 'saved')
  const { sha256 } = models('read')
  assert.ok(isDigest(sha256))
  assert.equal(sha256, saved.sha256)
  const fileHash = digest(readFileSync(config))
  const live = json(orcaCommand(), 'agent', 'installed', '--worktree', 'current', '--json')
  assert.equal(live.ok, true)
  report.installed = live.result.agents.map(a => a.id)
  report.notInstalled = requested.filter(id => !report.installed.includes(id))

  for (const host of requested) {
    if (report.notInstalled.includes(host)) continue
    const result = report.targets[host] = { entries: [] }
    try {
      result.route = models('route', 'codex', '--named', host)
      assert.deepEqual(result.route, { agent: host, model: null, effort: null, release, sha256 })
      for (const [entry, , bundled] of entries) {
        const path = join(releaseRoot, bundled)
        const info = json(process.execPath, check, host, entry, '--worker', 'codex')
        assert.deepEqual(info, { worker: true, host, entry, release, path, mode: 'orca', adapter })
        assert.ok(statSync(path).isFile())
        if (host !== 'codex') {
          const normal = run(process.execPath, check, host, entry)
          assert.equal(normal.status, 1)
          assert.equal(normal.stderr.trim(), supportedHosts.includes(host)
            ? 'Inactive host or unregistered source: ' + host : 'Invalid host or entry')
        }
        result.entries.push(entry)
      }
      report.passed.push(host)
    } catch (error) {
      report.failed.push(host)
      result.error = error.message
    }
  }

  report.invariants = {
    hostsUnchanged: inventory.equals(readFileSync(registry)),
    modelHashUnchanged: models('read').sha256 === sha256,
    modelFileUnchanged: digest(readFileSync(config)) === fileHash,
  }
  assert.ok(Object.values(report.invariants).every(Boolean), 'Registry or configuration changed')
  report.complete = report.notInstalled.length === 0
}

let home
try {
  if (!requested.every(isAgentId)) {
    process.exitCode = 2
    throw Error('Invalid target. Use agent IDs such as copilot dsh grok.')
  }
  assert.equal(executionMode('codex'), 'orca', 'Run in an Orca session')
  home = mkdtempSync(join(tmpdir(), 'pstack-orca-workers-'))
  verify(home)
} catch (error) {
  report.error = error.message
} finally {
  if (home) {
    try {
      rmSync(home, { recursive: true, force: true, maxRetries: 6 })
      report.cleanup = { tempHomeRemoved: !existsSync(home) }
    } catch (error) {
      report.cleanup = { tempHomeRemoved: false, error: error.message }
    }
  }
}
report.ok = !report.error && report.complete && report.passed.length === requested.length && report.cleanup?.tempHomeRemoved === true
if (!report.ok) process.exitCode ??= 1
console.log(JSON.stringify(report, null, 2))
