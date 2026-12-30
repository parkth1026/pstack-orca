import { randomBytes } from 'node:crypto'
import { lstatSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'

export const CASE_INSENSITIVE = process.platform === 'win32' || process.platform === 'darwin'

export function foldPath(path, caseInsensitive = CASE_INSENSITIVE) {
  const absolute = resolve(path).replaceAll(sep, '/')
  return caseInsensitive ? absolute.toLowerCase() : absolute
}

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

export function pathConflict(targetPath, stopRoot) {
  const root = foldPath(stopRoot)
  let cur = resolve(targetPath)
  const paths = [cur]
  while (foldPath(cur) !== root) {
    const parent = dirname(cur)
    if (parent === cur) return 'symlink_refused'
    paths.push(parent)
    cur = parent
  }
  for (let i = paths.length - 1; i >= 0; i--) {
    const st = lstatOrNull(paths[i])
    if (!st) break
    if (st.isSymbolicLink()) return 'symlink_refused'
    if (i > 0 && !st.isDirectory()) return 'existing_unmanaged_file'
  }
  return null
}

function withTempFile(target, content, stopRoot, finish) {
  const checkPath = () => {
    const reason = pathConflict(target, stopRoot)
    if (reason === 'symlink_refused') throw new Error(`Refusing to write through symlink: ${target}`)
    if (reason) throw new Error(`Not a directory on path to ${target}`)
  }
  checkPath()
  const parent = dirname(target)
  mkdirSync(parent, { recursive: true })
  checkPath()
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
