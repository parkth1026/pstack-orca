import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { nativeHosts } from './runtime/execution.mjs'
import {
  checkDir,
  contents,
  digest,
  fingerprint,
  kind,
  readOptional,
  verifyRelease,
} from './runtime/integrity.mjs'
export { checkDir, digest, isDigest, kind, readOptional, verifyRelease } from './runtime/integrity.mjs'

export function prepare(tree, base) {
  checkDir(tree)
  const files = contents(tree)
  for (const name of ['models.mjs', 'worker.mjs', 'dispatch.mjs', 'evidence.mjs', 'shared.mjs', 'check.mjs', 'integrity.mjs', 'execution.mjs', 'lock.mjs']) {
    const key = 'runtime/' + name
    if (files.has(key)) throw Error('Unexpected runtime in upstream')
    files.set(key, readFileSync(fileURLToPath(new URL('./' + key, import.meta.url))))
  }
  for (const name of [
    'VERSION',
    'docs/harness/orca.md',
    ...Object.keys(nativeHosts).map(host => 'docs/harness/' + host + '.md'),
    'skills/poteto-mode/SKILL.md',
    'agents/poteto-agent.md',
    'agents/comment-sicko.md',
  ]) {
    if (!files.has(name)) throw Error('Missing required input: ' + name)
  }
  const release = fingerprint(files)
  const releaseRoot = join(base, 'releases', release)
  return { files, release, releaseRoot, version: files.get('VERSION').toString().trim() }
}

export function publish({ release, releaseRoot, files }) {
  if (checkDir(releaseRoot) === 'dir') {
    verifyRelease(releaseRoot, release)
    return
  }
  mkdirSync(dirname(releaseRoot), { recursive: true })
  const stage = mkdtempSync(join(dirname(releaseRoot), '.stage-'))
  try {
    for (const [key, bytes] of files) {
      const path = join(stage, key)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, bytes, { flag: 'wx' })
    }
    verifyRelease(stage, release)
    renameSync(stage, releaseRoot)
  } finally {
    if (kind(stage) === 'dir') rmSync(stage, { recursive: true, force: true })
  }
}

export function emptyDir(dir) {
  try {
    rmdirSync(dir)
  } catch (error) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error
  }
}

// All destinations are checked before the first write. The host registry is committed last.
export function planChange(changes, path, next, expected) {
  checkDir(dirname(path))
  const before = readOptional(path)
  if (before && digest(before) !== expected) throw Error('Unmanaged or modified file: ' + path)
  const after = next === null ? null : Buffer.from(next)
  if (after ? !before?.equals(after) : before) changes.push({ path, before, after })
}

function replace(path, before, after, id = randomUUID()) {
  function checkTarget() {
    checkDir(dirname(path))
    const current = readOptional(path)
    if (before ? !current?.equals(before) : current) throw Error('File changed during deployment: ' + path)
  }
  checkTarget()
  if (!after) {
    rmSync(path)
    return
  }
  mkdirSync(dirname(path), { recursive: true })
  const pending = path + '.' + id + '.pending'
  const mode = before ? statSync(path).mode & 0o777 : 0o600
  writeFileSync(pending, after, { flag: 'wx', mode })
  try {
    checkTarget()
    for (let delay = 25; ; delay *= 2) {
      try {
        return renameSync(pending, path)
      } catch (error) {
        if (process.platform !== 'win32' || delay > 200 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code))
          throw error
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delay)
        checkTarget()
      }
    }
  } catch (error) {
    checkDir(dirname(path))
    rmSync(pending, { force: true })
    throw error
  }
}

export function commit(changes, stopRoots = new Set(), id) {
  const missingParents = new Set()
  for (const { path, after } of changes) {
    if (!after) continue
    for (let d = dirname(path); !stopRoots.has(d) && d !== dirname(d); d = dirname(d)) {
      if (kind(d) === 'none') missingParents.add(d)
    }
  }
  const done = []
  try {
    for (const change of changes) {
      replace(change.path, change.before, change.after, id)
      done.push(change)
    }
  } catch (cause) {
    const errors = [cause]
    for (const { path, before, after } of done.reverse()) {
      try {
        replace(path, after, before, id)
      } catch (error) {
        errors.push(error)
      }
    }
    for (const d of [...missingParents].sort((a, b) => b.length - a.length)) {
      try {
        emptyDir(d)
      } catch {
        /* Best-effort empty directory cleanup after rollback. */
      }
    }
    if (errors.length > 1)
      throw new AggregateError(
        errors,
        'Deployment failed, rollback incomplete: ' + errors.map((e) => e.message).join(', '),
      )
    throw cause
  }
}
