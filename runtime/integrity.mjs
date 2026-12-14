import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
export const digest = (data) => createHash('sha256').update(data).digest('hex')
export const isDigest = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)

export function kind(path) {
  const st = lstatSync(path, { throwIfNoEntry: false })
  if (!st) return 'none'
  if (st.isSymbolicLink()) return 'link'
  if (st.isDirectory()) return 'dir'
  return st.isFile() && st.nlink === 1 ? 'file' : 'unsafe'
}

export function checkDir(path) {
  const p = resolve(path)
  if (dirname(p) !== p) checkDir(dirname(p))
  const type = kind(p)
  if (!['dir', 'none'].includes(type)) throw Error('Unsafe directory or link: ' + p)
  return type
}

export function readOptional(file) {
  const type = kind(file)
  if (type === 'none') return null
  if (type !== 'file') throw Error('Unsafe file or link: ' + file)
  return readFileSync(file)
}

export function managedPath(host, root, key) {
  const base = host === 'antigravity' && (key === 'agents' || key.startsWith('agents/'))
    ? join(dirname(root), 'config')
    : root
  return join(base, key)
}

export function hasNestedAgent(file) {
  const dir = file.slice(0, -3)
  return checkDir(dir) === 'dir' && kind(join(dir, 'agent.md')) !== 'none'
}

export function contents(root, sub = '', entries = new Map()) {
  for (const name of readdirSync(join(root, sub)).sort()) {
    const key = sub ? sub + '/' + name : name
    const path = join(root, key)
    if (kind(path) === 'dir') contents(root, key, entries)
    else {
      const data = readOptional(path)
      if (!data) throw Error('Missing release file: ' + path)
      entries.set(key, data)
    }
  }
  return entries
}

export function fingerprint(entries) {
  return digest(JSON.stringify([...entries.keys()].sort().map((k) => [k, digest(entries.get(k))])))
}

export function verifyRelease(root, expected) {
  if (checkDir(root) !== 'dir' || fingerprint(contents(root)) !== expected)
    throw Error('Release missing or modified: ' + root)
}
