import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { assertWritable, lstatOrNull, resolveHome, writeFileAtomic } from './user-files.mjs'

export const CONFIG_FILE = 'config.json'
export const INSTALL_STATE_FILE = 'install-state.json'

function locate(name, home) {
  const xdg = process.env.XDG_CONFIG_HOME
  if (!home && xdg) {
    // The user chose this directory, so links above pstack-orca/ are theirs to make.
    const path = join(resolve(xdg), 'pstack-orca', name)
    return { path, stopRoot: dirname(path) }
  }
  const root = resolveHome(home)
  return { path: join(root, '.config', 'pstack-orca', name), stopRoot: root }
}

/**
 * One JSON object file in the user's pstack-orca config directory. Passing `home` ignores XDG_CONFIG_HOME.
 *
 * read() returns { ok: true, value } with value null when the file does not exist, or { ok: false, code, message }.
 * All three methods throw on I/O errors, and write() and assertWritable() also throw on a refused link. Call assertWritable() before changing files that the config must record.
 */
export function openConfigFile(name, { home } = {}) {
  const { path, stopRoot } = locate(name, home)
  const invalid = (message) => ({ ok: false, code: 'invalid_config', message })
  return {
    path,
    read() {
      const st = lstatOrNull(path)
      if (!st) return { ok: true, value: null }
      if (!st.isFile()) return invalid(`${name} is not a regular file: ${path}`)
      const text = readFileSync(path, 'utf8')
      let value
      try {
        value = JSON.parse(text)
      } catch (err) {
        return invalid(`Malformed ${name}: ${err.message}`)
      }
      if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid(`${name} root must be a JSON object`)
      return { ok: true, value }
    },
    write: (value) => writeFileAtomic(path, `${JSON.stringify(value, null, 2)}\n`, stopRoot),
    assertWritable: () => assertWritable(path, stopRoot),
  }
}
