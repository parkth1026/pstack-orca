import { randomBytes } from 'node:crypto'
import { lstatSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

export function resolveHome(explicitHome) {
  if (explicitHome) return resolve(explicitHome)
  if (process.platform === 'win32') return resolve(process.env.USERPROFILE || process.env.HOME || homedir())
  return resolve(process.env.HOME || process.env.USERPROFILE || homedir())
}

export function lstatOrNull(path) {
  try {
    return lstatSync(path)
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null
    throw err
  }
}

// True when stopRoot or anything below it on the way to targetPath is a link, or when targetPath is outside stopRoot.
export function hasSymlinkSegment(targetPath, stopRoot) {
  const target = resolve(targetPath)
  const root = resolve(stopRoot)
  const rootStat = lstatOrNull(root)
  if (rootStat?.isSymbolicLink()) return true
  const rel = relative(root, target)
  if (rel.startsWith('..') || isAbsolute(rel)) return true
  let cur = root
  if (!rel) return false
  for (const part of rel.split(sep).filter(Boolean)) {
    cur = join(cur, part)
    const st = lstatOrNull(cur)
    if (!st) break
    if (st.isSymbolicLink()) return true
  }
  return false
}

function withTempFile(target, content, stopRoot, finish) {
  const refuseLinks = () => {
    if (hasSymlinkSegment(target, stopRoot)) throw new Error(`Refusing to write through symlink: ${target}`)
  }
  refuseLinks()
  const parent = dirname(target)
  mkdirSync(parent, { recursive: true })
  refuseLinks()
  const tmp = join(parent, `.pstack-tmp-${process.pid}-${randomBytes(4).toString('hex')}`)
  try {
    writeFileSync(tmp, content)
    finish(tmp)
  } catch (err) {
    try { unlinkSync(tmp) } catch {}
    throw err
  }
}

export function writeFileAtomic(filePath, content, stopRoot = dirname(filePath)) {
  const target = resolve(filePath)
  withTempFile(target, content, stopRoot, (tmp) => renameSync(tmp, target))
}

// Throws when writeFileAtomic with the same path and stopRoot would be refused. Leaves the target untouched.
export function assertWritable(filePath, stopRoot = dirname(filePath)) {
  const target = resolve(filePath)
  withTempFile(target, '', stopRoot, unlinkSync)
  // Windows refuses to rename over a read-only file; POSIX only needs a writable directory.
  const st = process.platform === 'win32' ? lstatOrNull(target) : null
  if (st && !(st.mode & 0o200)) throw new Error(`File is read-only: ${target}`)
}
