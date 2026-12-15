import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { claudeStartup, pluginId } from '../claude-settings.mjs'

const legacy = '.pstack-orca'
const privateRoot = '.parkth1026-pstack-orca'
const legacyAliases = new Map(['tdd', 'teach', 'unslop'].map(name => ['pstack-' + name, name]))
const roleNames = ['poteto-agent', 'comment-sicko']
const hosts = ['.claude', '.codex', '.omp/agent', '.zcode']
const pluginName = /^(?:parkth1026-)?pstack(?:-orca)?(?:@|$)/i
const safeName = /^[a-z0-9][a-z0-9-]*$/
const object = value => value && typeof value === 'object' && !Array.isArray(value)

// Never resolve a registry or manifest path to choose what to open.
function reader(home, blockers) {
  function issue(kind) {
    blockers.add('incomplete-scan')
    return { kind }
  }
  const contents = new WeakMap()
  function inspect(path, expected = 'file') {
    try {
      const homeStat = lstatSync(home)
      if (homeStat.isSymbolicLink()) return issue('link')
      if (!homeStat.isDirectory()) return issue('invalid-parent')
      const full = resolve(home, path)
      const rel = relative(home, full)
      if (rel.startsWith('..') || isAbsolute(rel)) return issue('invalid-path')
      if (rel === '') return expected === 'file' ? issue('not-file') : { kind: 'directory' }
      let current = home
      for (const part of rel.split(sep)) {
        current = join(current, part)
        const stat = lstatSync(current)
        if (stat.isSymbolicLink()) {
          if (current !== full || expected !== 'entry') return issue('link')
          return { kind: 'link' }
        }
        if (current !== full && !stat.isDirectory()) return issue('invalid-parent')
        if (current !== full) continue
        if (expected === 'entry') return { kind: stat.isDirectory() ? 'directory' : 'other' }
        if (expected !== 'file') return stat.isDirectory() ? { kind: 'directory' } : issue('not-directory')
        if (!stat.isFile()) return issue('not-file')
        if (stat.nlink !== 1) return issue('hardlink')
        if (stat.size > 8 * 1024 * 1024) return issue('oversized')
        const data = readFileSync(current)
        const result = { kind: 'file', sha256: createHash('sha256').update(data).digest('hex') }
        contents.set(result, data)
        return result
      }
      return issue('invalid-path')
    } catch (error) {
      return error.code === 'ENOENT' ? { kind: 'missing' } : issue('unreadable')
    }
  }
  function list(path) {
    if (inspect(path, 'directory').kind !== 'directory') return []
    try { return readdirSync(join(home, path)).sort() }
    catch { issue('unreadable'); return [] }
  }
  const text = file => contents.get(file)?.toString('utf8').replace(/^\uFEFF/, '')
  function json(file) {
    if (file.kind !== 'file') return null
    try {
      const value = JSON.parse(text(file))
      if (object(value)) return value
    } catch {}
    issue('invalid-json')
    return null
  }
  return { inspect, list, json, text }
}

function inspectGrok({ inspect, list, json }, blockers, home) {
  const root = '.grok/installed-plugins'
  const registry = inspect(root + '/registry.json')
  const repos = json(registry)?.repos
  const official = []
  let otherRegistrations = 0
  for (const [key, repo] of Object.entries(object(repos) ? repos : {})) {
    for (const name of Object.keys(repo?.plugins ?? {})) {
      if (!pluginName.test(name)) continue
      const plugin = repo.plugins[name]
      const base = root + '/' + key
      if (name !== 'pstack' || !/^plugins-pstack-[a-z0-9]+$/.test(key) ||
          repo.kind?.type !== 'Git' || repo.kind.url !== 'https://github.com/cursor/plugins' ||
          typeof repo.kind.commit !== 'string' || !/^[0-9a-f]{40}$/.test(repo.kind.commit) || plugin?.subdir !== 'pstack' ||
          repo.path !== join(home, base)) {
        otherRegistrations++
        continue
      }
      const dir = base + '/pstack'
      const skills = list(dir + '/skills').filter(name => safeName.test(name))
        .map(name => ({ name, ...inspect(dir + '/skills/' + name + '/SKILL.md') }))
      const roles = roleNames.map(name => ({ name, ...inspect(dir + '/agents/' + name + '.md') }))
      if (!skills.length || [...skills, ...roles].some(file => file.kind !== 'file')) blockers.add('official-files-incomplete')
      const version = typeof plugin.version === 'string' && /^\d+\.\d+\.\d+$/.test(plugin.version) ? plugin.version : null
      if (!version) blockers.add('official-version-unverified')
      official.push({ dir, commit: repo.kind.commit, version,
        skills: skills.filter(s => s.kind === 'file'), roles: roles.filter(r => r.kind === 'file') })
    }
  }
  if (official.length !== 1) blockers.add('official-origin-unverified')
  if (otherRegistrations) blockers.add('other-grok-registration')
  return { registry: registry.kind, official, otherRegistrations }
}

function inspectOrca({ inspect, list, json }, blockers) {
  const dir = 'AppData/Roaming/orca/plugins'
  const lock = inspect(dir + '/plugins.lock.json')
  const entries = json(lock)?.plugins
  const candidate = key => pluginName.test(key.split('.').at(-1))
  if (lock.kind === 'file' && !object(entries)) blockers.add('incomplete-scan')
  const registrations = Object.keys(entries ?? {}).filter(candidate).length
  const manifests = list(dir).filter(candidate).map(name => inspect(dir + '/' + name + '/orca-plugin.json'))
  if (registrations || manifests.length) blockers.add('orca-plugin-review')
  return { lock: lock.kind, registrations, manifests }
}

export function auditLegacy({ home = homedir() } = {}) {
  home = resolve(home)
  const blockers = new Set(['publisher-verification-required'])
  const io = reader(home, blockers)
  const { inspect, list, json, text } = io
  const grok = inspectGrok(io, blockers, home)
  const orca = inspectOrca(io, blockers)
  const models = {
    legacy: inspect(legacy + '/pstack-models.md'),
    official: inspect('.cursor/rules/pstack-models.mdc'),
    private: inspect(privateRoot + '/config/pstack-models.md'),
    previous: inspect(privateRoot + '/pstack-models.md')
  }
  if (models.official.kind !== 'file') blockers.add('official-rule-unverified')
  if (models.legacy.kind !== 'missing' || models.previous.kind !== 'missing') blockers.add('manual-model-review')
  const version = inspect(legacy + '/VERSION')
  const adapter = inspect(legacy + '/docs/harness/orca.md')
  const root = join(home, legacy).replaceAll('\\', '/')
  const installed = text(version)?.trim()
  const matches = marker => marker && !Object.hasOwn(marker, 'owner') && installed &&
    marker.version === installed && adapter.kind === 'file'
  const pointsHere = file => text(file)?.includes('`' + root + '/docs/harness/orca.md`')
  const names = new Set([...legacyAliases.keys(), ...readdirSync(new URL('../tree/skills/', import.meta.url)),
    ...grok.official.flatMap(plugin => plugin.skills.map(skill => skill.name))])
  const activeState = json(inspect(privateRoot + '/.hosts.json'))
  const activeOwned = activeState?.owner === 'parkth1026/pstack-orca' && activeState?.schema === 2 ? activeState : null
  const isCurrentManaged = (hostId, hostRelDir, relKey, inspected) => {
    const entry = activeOwned?.entries?.[hostId]
    return Boolean(
      entry &&
      entry.root === join(home, hostRelDir) &&
      inspected?.kind === 'file' &&
      entry.files?.[relKey] === inspected.sha256,
    )
  }
  const shared = []
  let unknownMarkers = 0
  for (const parent of ['.agents/skills', '.claude/skills']) {
    for (const name of list(parent)) {
      const dir = parent + '/' + name
      const known = names.has(name.toLowerCase())
      const entry = inspect(dir, 'entry')
      if (entry.kind !== 'directory') {
        if (known) shared.push({ dir, status: entry.kind === 'link' ? 'external-link' : 'unattributed', ...entry })
        continue
      }
      const marker = inspect(dir + '/.pstack-orca.json')
      const newer = inspect(dir + '/.parkth1026-pstack-orca.json')
      const marked = marker.kind !== 'missing' || newer.kind !== 'missing'
      if (!known) {
        if (marked) unknownMarkers++
        continue
      }
      const file = inspect(dir + '/SKILL.md')
      if (
        parent === '.claude/skills' &&
        marker.kind === 'missing' &&
        isCurrentManaged('claude', '.claude', 'skills/' + name + '/.parkth1026-pstack-orca.json', newer) &&
        isCurrentManaged('claude', '.claude', 'skills/' + name + '/SKILL.md', file)
      )
        continue
      const claim = json(marker)
      const source = legacyAliases.get(name) ?? name
      const target = inspect(legacy + '/skills/' + source + '/SKILL.md')
      const consistent = matches(claim) && newer.kind === 'missing' && claim.skill === name &&
        (claim.sourceSkill ?? name) === source && target.kind === 'file' && pointsHere(file) &&
        text(file).includes('`' + root + '/skills/' + source + '/SKILL.md`')
      const status = consistent ? 'suspected-legacy' : marked || pointsHere(file) || file.kind !== 'file' ? 'unattributed' : 'user-same-name'
      shared.push({ dir, status, marker, newer, file, target })
    }
  }
  if (unknownMarkers || shared.length) blockers.add('shared-entry-review')
  const roles = []
  const manifests = []
  const hostMap = { '.claude': 'claude', '.codex': 'codex', '.omp/agent': 'omp', '.zcode': 'zcode' }
  for (const host of hosts) {
    const dir = host + '/agents'
    const ext = host === '.codex' ? '.toml' : '.md'
    const files = roleNames.flatMap(name => [name + ext, 'pstack-' + name + ext])
    const marker = inspect(dir + '/.pstack-orca-agents.json')
    const newer = inspect(dir + '/.parkth1026-pstack-orca-agents.json')
    const claim = json(marker)
    const valid = Boolean(matches(claim) && newer.kind === 'missing' && Array.isArray(claim.files) &&
      new Set(claim.files).size === claim.files.length && claim.files.every(f => files.includes(f)))
    if (marker.kind !== 'missing' || newer.kind !== 'missing') manifests.push({ dir, marker, newer, valid })
    for (const name of files) {
      const file = inspect(dir + '/' + name)
      const listed = Array.isArray(claim?.files) && claim.files.includes(name)
      if (!listed && file.kind === 'missing') continue
      if (!listed && isCurrentManaged(hostMap[host], host, 'agents/' + name, file)) continue
      const id = name.slice(0, -ext.length)
      const declared = text(file)?.match(/^name\s*[:=]\s*["']?([a-z-]+)["']?\s*$/m)?.[1]
      const consistent = listed && valid && pointsHere(file) && id === declared
      const status = file.kind === 'missing' ? 'missing' : consistent ? 'suspected-legacy' :
        listed || pointsHere(file) || file.kind !== 'file' || newer.kind !== 'missing' ? 'unattributed' : 'user-same-name'
      roles.push({ dir, name, status, file })
    }
  }
  if (roles.length || manifests.length) blockers.add('role-review')
  const registry = inspect('.claude/plugins/installed_plugins.json')
  const plugins = json(registry)?.plugins
  if (registry.kind === 'file' && !object(plugins)) blockers.add('incomplete-scan')
  const claudeRegistrations = Object.keys(plugins ?? {}).filter(name => {
    if (!pluginName.test(name)) return false
    if (name !== pluginId) return true
    const state = json(inspect(privateRoot + '/.hosts.json'))
    const dir = join(home, privateRoot, 'claude-plugin')
    return state?.entries?.claude?.root !== dir || !claudeStartup(home, dir).registered
  }).length
  if (claudeRegistrations) blockers.add('claude-plugin-review')
  const externalLinks = shared.filter(s => s.status === 'external-link').length
  const officialNames = new Set(grok.official.flatMap(plugin => plugin.skills.map(s => s.name)))
  function overlaps(status) {
    const names = shared.filter(entry => entry.status === status).map(entry => entry.dir.split('/').at(-1))
    return new Set(names.filter(name => officialNames.has(name))).size
  }
  const nameOverlaps = { suspectedLegacy: overlaps('suspected-legacy'), externalLinks: overlaps('external-link'),
    unattributed: overlaps('unattributed'), userSameName: overlaps('user-same-name') }
  return { readOnly: true, legacy: { version, adapter }, shared, unknownMarkers, manifests, roles, models, orca, nameOverlaps,
    grok, claudeRegistrations, externalLinks, blockers: [...blockers] }
}

function isEntry(url) {
  try {
    return (
      Boolean(process.argv[1]) &&
      relative(realpathSync(resolve(process.argv[1])), realpathSync(fileURLToPath(url))) === ''
    )
  } catch {
    return false
  }
}

if (isEntry(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { home: { type: 'string' }, json: { type: 'boolean' } } })
    if (values.home === '') throw new Error()
    const report = auditLegacy(values)
    if (values.json) console.log(JSON.stringify(report, null, 2))
    else {
      console.log('Read-only disk inventory. Ownership and live discovery are unverified.')
      console.log('Official skill name overlaps:', report.nameOverlaps)
      for (const item of [...report.shared, ...report.roles]) console.log(item.status, item.dir, item.name ?? '')
      console.log('Migration blockers:', report.blockers.join(', '))
      console.log('Use --json for manifests, hashes, model locations and plugin inventory.')
    }
  } catch {
    console.error('Audit failed. Usage: node scripts/legacy-audit.mjs [--home DIR] [--json]')
    process.exitCode = 2
  }
}
