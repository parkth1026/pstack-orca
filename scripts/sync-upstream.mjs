#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EXPECTED_AGENTS, readPinnedVersion, sha256Normalized, UPSTREAM_ANCHORS } from './build-tree.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const LOCAL_UPSTREAM = join(ROOT, '.references', 'upstream')
const SIBLING_UPSTREAM = resolvePath(ROOT, '..', 'pstack-orca', '.references', 'upstream')
const BUILD_SCRIPT = join(ROOT, 'scripts', 'build-tree.mjs')
const INSTALL_SCRIPT = join(ROOT, 'scripts', 'install.mjs')
const UPSTREAM_URL = 'https://github.com/cursor/plugins.git'

function parseFlag(argv, name) {
  const eq = argv.find((a) => a.startsWith(`${name}=`))
  if (eq) return eq.slice(name.length + 1)
  const idx = argv.indexOf(name)
  return idx !== -1 && argv[idx + 1] && !argv[idx + 1].startsWith('--') ? argv[idx + 1] : undefined
}

function runStep(cmd, args, cwd = ROOT) {
  const res = spawnSync(cmd, args, { cwd, encoding: 'utf8' })
  return { ok: res.status === 0, stdout: (res.stdout || '').trim(), stderr: (res.stderr || '').trim() }
}

function resolveUpstreamSource(explicitSource, noFetch) {
  if (explicitSource) return resolvePath(explicitSource)
  if (existsSync(LOCAL_UPSTREAM)) return LOCAL_UPSTREAM
  if (existsSync(SIBLING_UPSTREAM)) return SIBLING_UPSTREAM
  return noFetch ? null : LOCAL_UPSTREAM
}

function prepareSource(source, noFetch) {
  if (!source) return { ok: false, error: 'Upstream source not found. Pass --source <path> or omit --no-fetch.' }
  if (noFetch) {
    return existsSync(source) ? { ok: true, action: 'existing' } : { ok: false, error: `Upstream source does not exist: ${source}` }
  }
  if (!existsSync(source)) {
    mkdirSync(dirname(source), { recursive: true })
    const cloned = runStep('git', ['clone', '-c', 'core.autocrlf=false', '--depth', '1', UPSTREAM_URL, source])
    return cloned.ok ? { ok: true, action: 'cloned' } : { ok: false, error: cloned.stderr || 'git clone failed' }
  }
  if (!runStep('git', ['-C', source, 'remote', 'get-url', 'origin']).ok) {
    return { ok: false, error: `No git origin remote in ${source}. Pass --no-fetch to use this checkout as-is.` }
  }
  const dirty = runStep('git', ['-C', source, 'status', '--porcelain'])
  if (!dirty.ok || dirty.stdout) return { ok: false, error: `Working tree in ${source} is dirty. Clean it or pass --no-fetch.` }
  const fetched = runStep('git', ['-C', source, 'fetch', '--depth', '1', 'origin', 'HEAD'])
  if (!fetched.ok) return { ok: false, error: fetched.stderr || 'git fetch failed' }
  const out = runStep('git', ['-C', source, '-c', 'core.autocrlf=false', 'checkout', '--detach', 'FETCH_HEAD'])
  return out.ok ? { ok: true, action: 'fetched' } : { ok: false, error: out.stderr || 'git checkout FETCH_HEAD failed' }
}

function inspectDelta(source, pinned) {
  const version = JSON.parse(readFileSync(join(source, 'pstack', 'plugin.json'), 'utf8')).version
  const commit = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const anchorsChanged = Object.entries(UPSTREAM_ANCHORS)
    .filter(([rel, hash]) => !existsSync(join(source, rel)) || sha256Normalized(readFileSync(join(source, rel), 'utf8')) !== hash)
    .map(([rel]) => rel)
  const agentsDir = join(source, 'pstack', 'agents')
  const actualAgents = existsSync(agentsDir) ? readdirSync(agentsDir).filter((n) => n !== '.DS_Store').sort() : []
  const agentsChanged = [
    ...actualAgents.filter((n) => !EXPECTED_AGENTS.includes(n)).map((n) => `+pstack/agents/${n}`),
    ...EXPECTED_AGENTS.filter((n) => !actualAgents.includes(n)).map((n) => `-pstack/agents/${n}`),
  ]

  let diffStat = ''
  if (pinned?.commit && runStep('git', ['-C', source, 'cat-file', '-e', `${pinned.commit}^{commit}`]).ok) {
    const stat = runStep('git', ['-C', source, 'diff', '--stat', `${pinned.commit}..HEAD`, '--', 'pstack', 'cursor-team-kit'])
    if (stat.ok) diffStat = stat.stdout
    const names = runStep('git', ['-C', source, 'diff', '--name-only', `${pinned.commit}..HEAD`, '--', 'pstack/agents'])
    for (const line of (names.ok ? names.stdout : '').split('\n').filter(Boolean)) {
      if (!agentsChanged.includes(line)) agentsChanged.push(line)
    }
  }
  return { upstream: { version, commit }, diffStat, anchorsChanged, agentsChanged }
}

function resyncInstalledHosts() {
  const status = runStep(process.execPath, [INSTALL_SCRIPT, 'status', '--json'])
  if (!status.ok) return { ok: false, error: status.stderr || status.stdout || 'install status failed' }
  const hosts = (JSON.parse(status.stdout).firstClassHosts || []).filter((h) => h.installed).map((h) => h.id)
  if (hosts.length === 0) return { ok: true, hosts: [], skipped: 'no_installed_hosts' }
  const synced = runStep(process.execPath, [INSTALL_SCRIPT, 'sync', '--hosts', hosts.join(','), '--json'])
  return synced.ok ? { ok: true, hosts, result: JSON.parse(synced.stdout) } : { ok: false, error: synced.stderr || synced.stdout || 'install sync failed' }
}

function emit(report, asJson) {
  if (asJson) return console.log(JSON.stringify(report, null, 2))
  if (report.pinned || report.upstream) {
    const from = report.pinned ? `${report.pinned.version} (${report.pinned.commit?.slice(0, 7) || '?'})` : 'none'
    const to = report.upstream ? `${report.upstream.version} (${report.upstream.commit?.slice(0, 7) || '?'})` : 'unknown'
    console.log(`Upstream: ${from} -> ${to}`)
  }
  if (report.diffStat) console.log(report.diffStat)
  console.log(`Anchors changed: ${report.anchorsChanged?.length ? report.anchorsChanged.join(', ') : 'none'}`)
  console.log(`Agents changed:  ${report.agentsChanged?.length ? report.agentsChanged.join(', ') : 'none'}`)
  if (report.buildOutput) console.log(report.buildOutput)
  if (report.install) console.log(`Install sync:    ${report.install.hosts?.length ? report.install.hosts.join(', ') : 'no installed hosts'}`)
  if (!report.ok) console.error(report.error)
}

function main(argv) {
  const noFetch = argv.includes('--no-fetch')
  const dryRun = argv.includes('--dry-run')
  const asJson = argv.includes('--json')
  const pinned = readPinnedVersion()
  const source = resolveUpstreamSource(parseFlag(argv, '--source'), noFetch)
  const report = { ok: false, source, dryRun, pinned }
  const fail = (stage, error) => {
    emit(Object.assign(report, { stage, error }), asJson)
    process.exit(1)
  }

  const prep = prepareSource(source, noFetch)
  if (!prep.ok) return fail('source', prep.error)
  report.sourceAction = prep.action

  try {
    Object.assign(report, inspectDelta(source, pinned))
  } catch (err) {
    return fail('inspect', err.message)
  }

  const built = runStep(process.execPath, dryRun ? [BUILD_SCRIPT, source, '--dry-run'] : [BUILD_SCRIPT, source])
  report.buildOutput = built.stdout
  if (!built.ok) return fail('build', built.stderr || built.stdout || 'build-tree failed')

  if (!dryRun) {
    const checked = runStep(process.execPath, [BUILD_SCRIPT, source, '--check'])
    if (!checked.ok) return fail('check', checked.stderr || checked.stdout || 'build-tree --check failed')
  }

  if (!argv.includes('--skip-tests')) {
    const testFiles = readdirSync(join(ROOT, 'test')).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => join(ROOT, 'test', f))
    const tested = runStep(process.execPath, ['--test', ...testFiles])
    report.testsPassed = tested.ok
    if (!tested.ok) return fail('test', tested.stderr || tested.stdout || 'unit tests failed')
  }

  if (argv.includes('--install') && !dryRun) {
    const installed = resyncInstalledHosts()
    if (!installed.ok) return fail('install', installed.error)
    report.install = installed
  }

  report.ok = true
  emit(report, asJson)
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2))
}
