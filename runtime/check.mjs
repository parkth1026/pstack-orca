import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertIdle } from './lock.mjs'
import { executionMode, isPortable, portableKey, supportedHosts, validPortableEntry } from './execution.mjs'
import { checkDir, managedPath, hasNestedAgent, digest, isDigest, kind, readOptional, sameEntry, verifyRelease } from './integrity.mjs'

const source = fileURLToPath(import.meta.url)
const root = dirname(dirname(source))
const release = basename(root)
const base = dirname(dirname(root))
const home = dirname(base)

function verify(host, entry, ...extra) {
  if (
    !supportedHosts.includes(host) ||
    !entry ||
    extra.length ||
    !/^(?:role:(?:poteto-agent|comment-sicko)|[a-z0-9][a-z0-9-]*)$/.test(entry)
  )
    throw Error('Invalid host or entry')
  const entryPath = process.argv[1] ? resolve(process.argv[1]) : ''
  const entryRoot = entryPath ? dirname(dirname(entryPath)) : ''
  const entryBase = entryRoot ? dirname(dirname(entryRoot)) : ''
  if (
    basename(base) !== '.parkth1026-pstack-orca' ||
    !isDigest(release) ||
    basename(dirname(root)) !== 'releases' ||
    basename(entryBase) !== '.parkth1026-pstack-orca' ||
    basename(entryRoot) !== release ||
    basename(dirname(entryRoot)) !== 'releases' ||
    !entryPath ||
    !sameEntry(entryPath, source)
  )
    throw Error('Unexpected runtime location')
  assertIdle(base)
  const inventory = join(base, '.hosts.json')
  const before = readOptional(inventory)
  const state = JSON.parse(before)
  const active = state?.entries?.[host]
  if (
    state?.owner !== 'parkth1026/pstack-orca' ||
    state.schema !== 2 ||
    state.release !== release ||
    !state.hosts.includes(host) ||
    !active
  )
    throw Error('Inactive host, release or installation in progress')
  verifyRelease(root, release)
  const role = entry.startsWith('role:')
  const name = role ? entry.slice(5) : entry
  if (isPortable(host)) {
    if (executionMode(host) !== 'orca') throw Error('Portable entries require an Orca session')
    if (!validPortableEntry(host, active, base, entryBase)) throw Error('Invalid portable registration')
    const gateway = join(active.root, portableKey)
    checkDir(dirname(gateway))
    const bytes = readOptional(gateway)
    if (!bytes || active.files[portableKey] !== digest(bytes))
      throw Error('Unregistered or modified portable entry')
    const path = role ? join(entryRoot, 'agents', name + '.md') : join(entryRoot, 'skills', name, 'SKILL.md')
    if (kind(path) !== 'file') throw Error('Unknown bundled entry: ' + entry)
    assertIdle(base)
    if (!readOptional(inventory)?.equals(before)) throw Error('Installation changed')
    return { host, entry, release, path, gateway, mode: 'orca', adapter: join(entryRoot, 'docs/harness/orca.md') }
  }
  const suffix = role ? 'agents/' + name + (host === 'codex' ? '.toml' : '.md') : 'skills/' + name + '/SKILL.md'
  const keys = role ? [suffix] : [suffix, 'skills/' + name + '/.parkth1026-pstack-orca.json']
  if (host === 'claude' && active.files['.claude-plugin/plugin.json']) {
    keys.push('.claude-plugin/plugin.json', '.claude-plugin/marketplace.json')
  }
  for (const key of keys) {
    const path = managedPath(host, active.root, key)
    checkDir(dirname(path))
    const bytes = readOptional(path)
    if (!bytes || active.files[key] !== digest(bytes)) throw Error('Unregistered or modified entry: ' + key)
  }
  const selected = managedPath(host, active.root, suffix)
  const agyRole = role && host === 'antigravity'
  if (agyRole && hasNestedAgent(selected)) throw Error('Ambiguous source: ' + selected)
  const hostSkillRoots = {
    claude: ['.claude'],
    codex: ['.agents', '.codex'],
    antigravity: ['.agents', '.gemini', '.gemini/antigravity-cli'],
    omp: ['.agents', '.claude', '.omp/agent'],
    zcode: ['.agents', '.zcode'],
  }
  const hostRoleRoots = {
    claude: ['.claude'],
    codex: ['.codex'],
    antigravity: ['.agents', '.agent', '_agents', '_agent'],
    omp: ['.omp/agent'],
    zcode: ['.zcode'],
  }
  const roots = role ? hostRoleRoots[host] : hostSkillRoots[host]
  const checkCandidate = (dir) => {
    const path = join(dir, suffix)
    if (!sameEntry(path, selected) && (kind(path) !== 'none' || (agyRole && hasNestedAgent(path))))
      throw Error('Ambiguous source: ' + path)
  }
  const privateClaude = host === 'claude' && sameEntry(active.root, join(base, 'claude-profile'))
  if (privateClaude && (!process.env.CLAUDE_CONFIG_DIR || !sameEntry(process.env.CLAUDE_CONFIG_DIR, active.root)))
    throw Error('Start Claude Code with CLAUDE_CONFIG_DIR=' + active.root)
  const homeDirs = host === 'claude' ? (privateClaude ? [] : ['.claude']) : role ? [] : ['.agents']
  for (const dir of homeDirs) checkCandidate(join(home, dir))
  for (let dir = process.cwd(); dir !== dirname(dir) && !sameEntry(home, dir); dir = dirname(dir)) {
    for (const prefix of roots) checkCandidate(join(dir, prefix))
    if (kind(join(dir, '.git')) !== 'none') break
  }
  assertIdle(base)
  if (!readOptional(inventory)?.equals(before)) throw Error('Installation changed')
  const mode = executionMode(host)
  const adapter = mode.endsWith('-native') ? host + '.md' : 'orca.md'
  return { host, entry, release, path: selected, mode, adapter: join(entryRoot, 'docs/harness', adapter) }
}
try {
  console.log(JSON.stringify(verify(...process.argv.slice(2))))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
