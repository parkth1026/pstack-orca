import { randomUUID } from 'node:crypto'
import { mkdirSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkDir, kind, readOptional } from './integrity.mjs'

export const journalName = '.install-journal.json'
const lockName = '.install.lock'
const ownerPattern = /^([1-9]\d*)-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const busy = path => Error('Installation locked. Once the writer exits, retry install or uninstall. Keep the lock in place: ' + path)

export function assertIdle(base) {
  if (kind(join(base, journalName)) !== 'none')
    throw Error('Interrupted installation. Retry the original install or uninstall to recover. Keep the journal and user files in place: ' + join(base, journalName))
  if (kind(join(base, lockName)) !== 'none') throw busy(join(base, lockName))
}

function dead(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return false
  } catch (error) {
    return error.code === 'ESRCH'
  }
}

// A lock is published as a nonempty directory. Its only child has a name
// unique to this acquisition. A delayed cleanup cannot unlink a successor.
function retire(dir, marker) {
  try {
    unlinkSync(join(dir, marker))
  } catch (error) {
    if (error.code === 'ENOENT') return
    throw error
  }
  try {
    rmdirSync(dir)
  } catch (error) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error
  }
}

function reclaim(base, path) {
  const type = kind(path)
  if (type === 'none') return
  if (type === 'file' && kind(join(base, '.hosts.json')) === 'file') {
    // Older installers wrote a PID file. unlink cannot remove a new lock directory.
    const raw = readOptional(path)?.toString().trim()
    let pid
    try {
      pid = /^\d+$/.test(raw) ? Number(raw) : JSON.parse(raw).pid
    } catch {
      throw busy(path)
    }
    if (!dead(pid)) throw busy(path)
    unlinkSync(path)
    return
  }
  if (type !== 'dir') {
    if (type === 'file')
      throw Error('Unverified installation lock without a registry. Preserve the folder and compare it with a backup: ' + path)
    throw busy(path)
  }
  const markers = readdirSync(path)
  if (!markers.length) return rmdirSync(path)
  const marker = markers[0]
  const match = ownerPattern.exec(marker)
  if (markers.length !== 1 || !match || kind(join(path, marker)) !== 'file' || !dead(Number(match[1])))
    throw busy(path)
  retire(path, marker)
}

export function acquireLock(base) {
  const path = join(base, lockName)
  const releases = join(base, 'releases')
  checkDir(releases)
  try {
    reclaim(base, path)
  } catch (error) {
    if (!['ENOENT','EISDIR','ENOTEMPTY','ENOTDIR','EPERM','EEXIST'].includes(error.code)) throw error
    throw busy(path)
  }
  const marker = process.pid + '-' + randomUUID()
  const stage = join(releases, '.claim-' + marker)
  mkdirSync(releases, { recursive: true })
  mkdirSync(stage, { mode: 0o700 })
  try {
    writeFileSync(join(stage, marker), '', { flag: 'wx', mode: 0o600 })
    renameSync(stage, path)
  } catch (error) {
    retire(stage, marker)
    if (kind(path) !== 'none' || ['ENOTEMPTY', 'EEXIST', 'EPERM', 'ENOTDIR'].includes(error.code))
      throw busy(path)
    throw error
  }
  return () => retire(path, marker)
}
