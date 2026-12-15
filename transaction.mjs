import { randomUUID } from 'node:crypto'
import { readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkDir, commit, digest, emptyDir, kind, readOptional } from './deployment.mjs'
import { managedPath } from './runtime/integrity.mjs'
import { acquireLock, assertIdle, journalName } from './runtime/lock.mjs'

const checksum = bytes => bytes ? digest(bytes) : null
const conflict = path => Error('Recovery conflict. Preserve the journal and back up the changed file before retrying: ' + path)

function inventory(state) {
  const paths = new Map()
  for (const id of state.hosts) {
    const entry = state.entries[id]
    for (const [key, hash] of Object.entries(entry.files))
      paths.set(managedPath(id, entry.root, key), hash)
  }
  return paths
}

// The registry is the last rename. Its digest decides whether recovery must
// undo a prefix of the writes or just finish cleanup after a successful commit.
export function commitInstallation(base, changes, roots, previous, next, cleanup) {
  if (!changes.length) return
  const id = randomUUID()
  const path = join(base, journalName)
  const registry = join(base, '.hosts.json')
  const edits = changes.filter(c => c.path !== registry).map(c => ({
    path: c.path, before: c.before?.toString('base64') ?? null, after: checksum(c.after),
  }))
  const missing = new Set()
  for (const c of changes) {
    for (let d = dirname(c.path); !roots.has(d) && kind(d) === 'none'; d = dirname(d)) missing.add(d)
  }
  const priorRegistry = changes.find(c => c.path === registry)?.before
  const record = JSON.stringify({
    id, base, from: previous.checksum ?? null, next, edits, missing: [...missing],
    priorRegistry: priorRegistry?.toString('base64'),
  })
  const staging = join(base, 'releases', id + '.journal')
  writeFileSync(staging, JSON.stringify({ digest: digest(record), record }), { flag: 'wx', mode: 0o600, flush: true })
  renameSync(staging, path)
  try {
    commit(changes, roots, id)
  } catch (error) {
    if (!(error instanceof AggregateError)) unlinkSync(path)
    throw error
  }
  cleanup()
  unlinkSync(path)
}

function restore(base, bytes, decode) {
  const journal = join(base, journalName)
  const { record, digest: expected } = JSON.parse(bytes)
  if (typeof record !== 'string' || digest(record) !== expected) throw conflict(journal)
  const tx = JSON.parse(record)
  if (tx.base !== base || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(tx.id))
    throw conflict(journal)
  const registry = join(base, '.hosts.json')
  const current = readOptional(registry)
  const next = Buffer.from(JSON.stringify(tx.next) + '\n')
  const committed = checksum(current) !== tx.from
  if (committed && !current?.equals(next)) throw conflict(registry)
  const after = inventory(decode(next))
  const from = committed ? (tx.priorRegistry ? Buffer.from(tx.priorRegistry, 'base64') : null) : current
  if (checksum(from) !== tx.from) throw conflict(journal)
  const old = from ? decode(from) : { hosts: [] }
  const before = inventory(old)
  const legacy = old.entries?.claude?.root === join(base, 'claude-plugin')
  const settings = new Set(['settings.json', 'plugins/known_marketplaces.json', 'plugins/installed_plugins.json']
    .map(file => join(dirname(base), '.claude', file)))
  const changes = []
  const pending = []
  const parents = new Set()
  const paths = new Set()
  function checkPending(path, first, last) {
    const file = path + '.' + tx.id + '.pending'
    const data = readOptional(file)
    if (!data) return
    if (![first, last].includes(digest(data))) throw conflict(file)
    pending.push(file)
  }
  checkPending(registry, tx.from, digest(next))
  for (const edit of tx.edits) {
    const { path } = edit
    if (paths.has(path)) throw conflict(path)
    paths.add(path)
    const prior = edit.before === null ? null : Buffer.from(edit.before, 'base64')
    if (!(legacy && settings.has(path))) {
      if (!before.has(path) && !after.has(path)) throw conflict(path)
      if (prior && checksum(prior) !== before.get(path)) throw conflict(path)
      if (edit.after !== (after.get(path) ?? null)) throw conflict(path)
    }
    if (committed) {
      // Only retire empty folders of skills that the previous registry owned.
      // A leftover folder would block a later reinstall or profile switch.
      if (prior && edit.after === null && before.has(path) && /[\\/]skills[\\/][a-z0-9-]+[\\/]SKILL\.md$/.test(path)) {
        const dir = dirname(path)
        checkDir(dir)
        parents.add(dir)
        if (before.has(join(dir, 'agents/openai.yaml'))) {
          checkDir(join(dir, 'agents'))
          parents.add(join(dir, 'agents'))
        }
      }
      continue
    }
    checkDir(dirname(path))
    checkPending(path, checksum(prior), edit.after)
    const data = readOptional(path)
    const hash = checksum(data)
    if (hash !== checksum(prior)) {
      if (hash !== edit.after) throw conflict(path)
      changes.push({ path, before: data, after: prior })
    }
    for (let d = dirname(path); d !== dirname(d) && tx.missing.includes(d); d = dirname(d))
      parents.add(d)
  }
  // Validate the entire interrupted operation before changing even one file.
  if (!committed) for (const dir of parents) {
    if (kind(dir) !== 'dir') continue
    for (const name of readdirSync(dir)) {
      const item = join(dir, name)
      if (!paths.has(item) && !parents.has(item) && !pending.includes(item)) throw conflict(item)
    }
  }
  for (const path of pending) unlinkSync(path)
  commit(changes.reverse(), new Set([base]), tx.id)
  for (const dir of [...parents].sort((a, b) => b.length - a.length)) emptyDir(dir)
  unlinkSync(journal)
}

export function recoverInstallation(base, decode, readOnly) {
  if (checkDir(base) !== 'dir') return
  const path = join(base, journalName)
  const lockType = kind(join(base, '.install.lock'))
  if (kind(path) === 'none' && lockType === 'none') return
  if (readOnly) return assertIdle(base)
  if (lockType === 'file') {
    const bytes = readOptional(join(base, '.hosts.json'))
    if (bytes) decode(bytes)
  }
  const unlock = acquireLock(base)
  try {
    const bytes = readOptional(path)
    if (bytes) restore(base, bytes, decode)
  } catch (error) {
    throw Error('Cannot recover installation from ' + path + '. ' + error.message, { cause: error })
  } finally {
    unlock()
  }
}
