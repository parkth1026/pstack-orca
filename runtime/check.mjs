import { basename, dirname, join, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { executionMode, supportedHosts } from './execution.mjs'
import { checkDir, managedPath, hasNestedAgent, digest, isDigest, kind, readOptional, verifyRelease } from './integrity.mjs'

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
  if (
    basename(base) !== '.parkth1026-pstack-orca' ||
    !isDigest(release) ||
    basename(dirname(root)) !== 'releases' ||
    relative(resolve(process.argv[1]), source) !== ''
  )
    throw Error('Unexpected runtime location')
  const lock = join(base, '.install.lock')
  const inventory = join(base, '.hosts.json')
  const before = readOptional(inventory)
  const state = JSON.parse(before)
  const active = state?.entries?.[host]
  if (
    kind(lock) !== 'none' ||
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
  const suffix = role ? 'agents/' + name + (host === 'codex' ? '.toml' : '.md') : 'skills/' + name + '/SKILL.md'
  const keys = role ? [suffix] : [suffix, 'skills/' + name + '/.parkth1026-pstack-orca.json']
  if (host === 'claude') keys.push('.claude-plugin/plugin.json', '.claude-plugin/marketplace.json')
  for (const key of keys) {
    const path = managedPath(host, active.root, key)
    checkDir(dirname(path))
    const bytes = readOptional(path)
    if (!bytes || active.files[key] !== digest(bytes)) throw Error('Unregistered or modified entry: ' + key)
  }
  const selected = managedPath(host, active.root, suffix)
  const agyRole = role && host === 'antigravity'
  if (agyRole && hasNestedAgent(selected)) throw Error('Ambiguous source: ' + selected)
  const roots = role
    ? ['.claude', '.codex', '.omp/agent', '.zcode', ...(agyRole ? ['.agents', '.agent', '_agents', '_agent'] : [])]
    : ['.agents', '.claude', '.codex', '.gemini', '.gemini/antigravity-cli', '.omp/agent', '.zcode']
  const checkCandidate = (dir) => {
    const path = join(dir, suffix)
    if (relative(path, selected) !== '' && (kind(path) !== 'none' || (agyRole && hasNestedAgent(path))))
      throw Error('Ambiguous source: ' + path)
  }
  for (const dir of ['.claude', '.agents']) checkCandidate(join(home, dir))
  for (let dir = process.cwd(); dir !== dirname(dir) && relative(home, dir) !== ''; dir = dirname(dir)) {
    for (const prefix of roots) checkCandidate(join(dir, prefix))
    if (kind(join(dir, '.git')) !== 'none') break
  }
  if (kind(lock) !== 'none' || !readOptional(inventory)?.equals(before)) throw Error('Installation changed')
  const mode = executionMode(host)
  const adapter = mode.endsWith('-native') ? host + '.md' : 'orca.md'
  return { host, entry, release, path: selected, mode, adapter: join(root, 'docs/harness', adapter) }
}
try {
  console.log(JSON.stringify(verify(...process.argv.slice(2))))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
