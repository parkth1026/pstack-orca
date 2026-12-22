import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { checkDir, digest, kind, planChange, readOptional } from './deployment.mjs'
import { isPortable, orcaLaunch, portableKey, portableRoots } from './runtime/execution.mjs'

export function detectPortable() {
  const launch = orcaLaunch()
  const response = JSON.parse(execFileSync(launch.command, ['agent', 'installed', '--json'], {
    encoding: 'utf8', windowsHide: true, timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'],
    env: launch.env,
  }))
  const agents = response.result?.agents
  if (!response.ok || !Array.isArray(agents) || !agents.every(a => typeof a?.id === 'string'))
    throw Error('Invalid Orca agent list')
  return [...new Set(agents.map(a => a.id).filter(isPortable))]
}

function gatewayText(releaseRoot) {
  const root = releaseRoot.replaceAll('\\', '/')
  return `---
name: pstack-orca
description: "In Orca, use the community pstack port when explicitly asked for pstack-orca. Accept an agent ID, a skill name and a goal."
disable-model-invocation: true
---

Use this entry only in Orca. Determine your actual Orca agent ID. Stop if unknown or different from the requested ID.
Use poteto-help when no skill was named, setup-pstack for setup, or poteto-mode for a coding goal.
Use only lowercase agent and skill IDs with letters, digits and hyphens. Never put a goal into the command.
Run node "${root}/runtime/check.mjs" <actual-host> <skill-name> from the task directory.
Stop on failure, a different host, a different gateway path or a different release.
Read the returned adapter and then the returned path in full. Follow them for the user's goal.
Check each nested skill and role separately. Never substitute a same-name skill or role from another installation.
`
}

function chooseRoot(agent, home, base, managed) {
  const scope = portableRoots[agent]
  if (!scope) return base
  const root = join(home, scope)
  const override = { kiro: process.env.KIRO_HOME, openclaude: process.env.OPENCLAUDE_CONFIG_DIR }[agent]
  if (override && home === resolve(homedir()) && resolve(override) !== root) return base
  if (managed.has(root)) return root
  try {
    if (checkDir(root) === 'none' && scope !== '.agents') return base
    checkDir(join(root, 'skills'))
    if (kind(dirname(join(root, portableKey))) === 'none') return root
  } catch {
    // A linked profile is not a safe installation target. Offer the private entry instead.
  }
  return base
}

// Each gateway is a single managed file. Multiple hosts share it until the last owner leaves.
export function planPortable({ home, base, previous, hosts, entries, releaseRoot, changes, hostChanges, remove }) {
  const managed = new Map()
  for (const agent of previous.hosts.filter(isPortable)) {
    const { root, files } = previous.entries[agent]
    if (managed.has(root) && managed.get(root) !== files[portableKey]) throw Error('Inconsistent gateway inventory')
    managed.set(root, files[portableKey])
  }
  const next = new Set()
  const text = remove ? null : gatewayText(releaseRoot)
  for (const agent of hosts) {
    if (!isPortable(agent)) continue
    const root = previous.hosts.includes(agent) ? previous.entries[agent].root : chooseRoot(agent, home, base, managed)
    next.add(root)
    if (!remove) entries[agent] = { root, files: { [portableKey]: digest(text) } }
  }
  for (const root of new Set([...managed.keys(), ...next])) {
    if (remove && next.has(root)) continue
    const file = join(root, portableKey)
    if (!managed.has(root) && kind(dirname(file)) !== 'none') throw Error('Unmanaged gateway: ' + file)
    const before = changes.length
    planChange(changes, file, next.has(root) ? text : null, managed.get(root))
    if (before !== changes.length) {
      for (const [id, changed] of hostChanges) {
        if (isPortable(id) && (entries[id] ?? previous.entries[id])?.root === root) changed.add(portableKey)
      }
    }
  }
}

export function portableStatus(agent, entry, releaseRoot, versions) {
  const gateway = entry ? join(entry.root, portableKey) : null
  let intact = false
  if (gateway) {
    checkDir(dirname(gateway))
    const data = readOptional(gateway)
    intact = Boolean(data && digest(data) === entry.files[portableKey] && data.toString() === gatewayText(releaseRoot))
  }
  return {
    agent, gateway, portable: true, mode: 'orca', registered: Boolean(entry),
    installed: intact ? 'yes' : entry ? 'partial' : 'no', conflicts: entry && !intact ? [gateway] : [],
    upgradeAvailable: Boolean(entry && versions?.upgradeAvailable),
    loaded: 'not checked', executable: 'not checked', delegation: 'not checked',
  }
}
