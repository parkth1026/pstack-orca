// Pause a real filesystem operation in a child process, without modifying the installer.
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { basename, join } from 'node:path'

const { PSTACK_LAB: home, PSTACK_PAUSE: phase } = process.env
const base = join(home, '.parkth1026-pstack-orca')
const hosts = join(base, '.hosts.json')
const marker = join(home, '.codex/skills/architect/.parkth1026-pstack-orca.json')
const signal = () => {
  fs.writeFileSync(join(home, phase + '.ready'), '')
  const until = Date.now() + 30000
  while (!fs.existsSync(join(home, phase + '.go'))) {
    if (Date.now() > until) throw Error('Timed out at ' + phase)
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
  }
}

const rename = fs.renameSync
const unlink = fs.unlinkSync
fs.unlinkSync = (path, ...args) => {
  if (phase === 'stale' && path === join(base, '.install.lock')) signal()
  return unlink(path, ...args)
}
fs.renameSync = (from, to) => {
  if (to === hosts && phase === 'hold') signal()
  if (to === hosts && phase === 'before-registry') process.exit(79)
  if (to === marker && phase === 'pending') process.exit(79)
  const result = rename(from, to)
  if ((phase === 'release' && /^[a-f0-9]{64}$/.test(basename(to))) ||
      (phase === 'skill' && to === marker) ||
      (phase === 'after-registry' && to === hosts)) process.exit(79)
  return result
}
syncBuiltinESMExports()
