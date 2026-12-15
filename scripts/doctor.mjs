#!/usr/bin/env node
// Checks an install without writing: each stub must point at a pstack home that has its skill, carry the installed version,
// and hold what the installer would write now from the pstack home it names, and the installed Orca adapter must match
// what this checkout ships. A marker the installer did not write is reported too.
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  agentRoots,
  currentClaudeProfile,
  nativeRoleCount,
  nativeRoleStatus,
  pstackHome,
  recovery,
  registry,
  sharedConflicts,
  stubFiles,
  stubMarker,
  unreadableMarker,
} from '../skill-placement.mjs'

import { managedPath } from '../runtime/integrity.mjs'
import { executionMode, isPortable } from '../runtime/execution.mjs'
import { portableStatus } from '../portable.mjs'
import { checkDir, digest, kind, verifyRelease, readOptional } from '../deployment.mjs'

const TREE = join(dirname(fileURLToPath(import.meta.url)), '..', 'tree')
const ADAPTER = join('docs', 'harness', 'orca.md')
const USAGE = 'Usage: node scripts/doctor.mjs --home <dir>'
const MARKER = '.parkth1026-pstack-orca.json'
const SHOWN = 5

// Why 2: exit code 1 means a broken, stale or outdated stub, or an unreadable marker.
function fail(message) {
  console.error(`${message}\n${USAGE}`)
  process.exit(2)
}

function attempt(read) {
  try {
    return read()
  } catch {
    return undefined
  }
}

const isFolder = (path) => attempt(() => statSync(path).isDirectory()) === true
// Why: a VERSION saved with CRLF is still the same version.
const clean = (version) => (typeof version === 'string' ? version.replace(/\r\n/g, '\n').trim() : '')

// The pstack home a stub names: the path the installer was given, which may not be spelled like --home.
function pointedAt(dir) {
  const text = attempt(() => readFileSync(join(dir, 'SKILL.md'), 'utf8'))
  return text?.match(/^This is a stub\. pstack is installed at `([^`\r\n]+)`\./m)?.[1]
}

function broken(pointed, skill) {
  if (!pointed) return 'names no pstack home'
  if (!isFolder(pointed)) return `points at ${pointed}, which does not exist`
  if (attempt(() => statSync(join(pointed, 'skills', skill, 'SKILL.md')).isFile()) !== true)
    return `${pointed} does not have this skill`
  return null
}

// Why the first differing line: VERSION has several lines, and the first one often still matches.
function stale(recorded, installed) {
  if (recorded === installed && installed) return null
  if (!recorded) return 'records no version'
  if (!installed) return 'pstack home has no VERSION'
  const [have, want] = [recorded.split('\n'), installed.split('\n')]
  let line = 0
  while (have[line] === want[line]) line += 1
  return `records "${have[line] ?? ''}", pstack home has "${want[line] ?? ''}"`
}

function outdated(dir, skill, pointed, shape, named) {
  // Why the path the stub names, as target: a link to the home, or another letter case of a Windows drive, reaches the same
  // folder under another name, and the stub would differ only by that name.
  // Why the same path as the tree: the check is about this install, not about how far the checkout has moved from it.
  const expected = attempt(() => stubFiles(skill, pointed, shape, pointed))
  if (!expected) return 'the pstack home has no usable copy of this skill'
  // Why reported: a marker from before it recorded the name is the installer's only while the copy has that skill,
  // and the next install names it.
  const reasons = named ? [] : ['marker does not name its skill']
  for (const [file, want] of Object.entries(expected)) {
    const have = attempt(() => readFileSync(join(dir, file), 'utf8')) ?? null
    if (have === want) continue
    reasons.push(
      want === null
        ? `${file} should not be there`
        : have === null
          ? `${file} is missing`
          : `${file} differs from what the installer writes`,
    )
  }
  return reasons.join(' and ') || null
}

// Why no default: a check must never land on the real home folder by accident.
const [flag, value, ...extra] = process.argv.slice(2)
if (flag !== '--home' || !value || value.startsWith('-') || extra.length)
  fail('--home needs a folder, and is the only option')
const home = resolve(value)
if (!isFolder(home)) fail(`Not a folder: ${home}`)

function inspectState() {
  try {
    return registry(home)
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}
const state = inspectState()
const base = pstackHome(home)
const target = state.release ? join(base, 'releases', state.release) : base
let issues = 0
function issue(text) {
  console.log(text)
  issues++
}
if (!state.hosts.length) issue('No active private installation.')
if (state.hosts.length) {
  try {
    verifyRelease(target, state.release)
    const modelFile = join(base, 'config/pstack-models.md')
    checkDir(dirname(modelFile))
    for (const agent of state.hosts) {
      if (isPortable(agent)) {
        const result = portableStatus(agent, state.entries[agent], target)
        if (result.installed !== 'yes') issue(agent + ': missing or modified portable gateway: ' + result.gateway)
        else console.log(agent + ': Orca portable entry, verified bundle roles by path')
        continue
      }
      const mode = executionMode(agent)
      console.log(`${agent}: mode ${mode}.${mode.endsWith('-native') ? ' No setup required.' : ''}`)
    }
    console.log('Host loading, execution and delegation were not checked.')
    if (kind(modelFile) === 'none') console.log('Orca catalog: no model settings saved.')
    else {
      const cli = join(target, 'runtime/models.mjs')
      if (digest(readFileSync(cli)) !== digest(readFileSync(join(TREE, '../runtime/models.mjs'))))
        issue('Models: different runtime version, validation skipped.')
      else {
        const read = spawnSync(process.execPath, [cli, 'read'], {
          encoding: 'utf8',
          timeout: 10000,
          windowsHide: true,
        })
        if (read.status !== 0) {
          const detail = read.stderr?.trim()
          issue('Models: configuration rejected' + (detail ? ` (${detail}).` : '.'))
        } else console.log('Models: valid private configuration.')
      }
    }
  } catch (error) {
    issue(error.message)
  }
}
const shared = sharedConflicts(home, readdirSync(join(TREE, 'skills')))
if (shared.length)
  console.log('Note: unmanaged shared entries (' + shared.length + '): ' + shared.slice(0, SHOWN).join(', '))
const wanted =
  state.hosts.length && kind(join(target, 'skills')) === 'dir' ? readdirSync(join(target, 'skills')) : []
const installed = clean(attempt(() => readFileSync(join(target, 'VERSION'), 'utf8')))
console.log(`pstack home: ${target} (${installed.split('\n')[0] || 'no VERSION'})`)
const norm = (text) => (typeof text === 'string' ? text.replace(/\r\n/g, '\n') : undefined)
let adapterOutdated = false
if (installed) {
  const shippedAdapter = norm(attempt(() => readFileSync(join(TREE, ADAPTER), 'utf8')))
  const installedAdapter = norm(attempt(() => readFileSync(join(target, ADAPTER), 'utf8')))
  if (installedAdapter === undefined) {
    adapterOutdated = true
    console.log('adapter: docs/harness/orca.md is missing')
  } else if (shippedAdapter !== undefined && installedAdapter !== shippedAdapter) {
    adapterOutdated = true
    console.log('adapter: docs/harness/orca.md differs from what this checkout ships')
  }
}
const listed = (names) =>
  names.slice(0, SHOWN).join(', ') + (names.length > SHOWN ? `, +${names.length - SHOWN} more` : '')

let bad = 0
let unreadable = 0
for (const { agent, skills: root, ...shape } of agentRoots(home, currentClaudeProfile(home, state))) {
  if (!state.hosts.includes(agent)) {
    console.log(agent + ': not registered')
    continue
  }
  const managed = state.entries[agent]
  checkDir(root)
  const changed = []
  for (const [key, hash] of Object.entries(managed.files)) {
    const file = managedPath(agent, managed.root, key)
    checkDir(dirname(file))
    const actual = readOptional(file)
    if (!actual || digest(actual) !== hash) changed.push(file)
  }
  if (changed.length) issue(agent + ': missing or modified inventory: ' + listed(changed))
  const roles = attempt(() => nativeRoleStatus(agent, managed, target))
  if (roles === undefined) issue(agent + ': cannot render roles from installed release')
  for (const [name, problem] of Object.entries(roles?.issues ?? {})) {
    issue(agent + ': native role ' + name + ' (' + problem + ') ' + roles.paths[name])
  }
  const roleCount = roles === undefined ? 'native roles unknown' : nativeRoleCount(roles)
  const counts = { broken: 0, stale: 0, outdated: 0 }
  const found = new Map()
  const note = (kind, reason, skill) => {
    if (!reason) return
    counts[kind] += 1
    found.set(`${kind}, ${reason}`, [...(found.get(`${kind}, ${reason}`) ?? []), skill])
  }
  const entries = isFolder(root) ? readdirSync(root) : []
  // Why the installer's own test: a link the user made, or a stub they copied under another name, is never counted as a stub.
  const markers = new Map(
    entries.map((name) => [name, stubMarker(join(root, name))]).filter(([, marker]) => marker),
  )
  const names = [...markers.keys()]
  // Why apart: the installer takes such a folder as the user's, so running it again changes nothing.
  const strange = entries.filter((name) => unreadableMarker(join(root, name)))
  const missing = wanted.filter((s) => !markers.has(s))
  if (missing.length) issue(agent + ': missing or foreign skills: ' + listed(missing) + ' under ' + root)
  for (const skill of names) {
    const marker = markers.get(skill)
    if (
      marker.release !== state.release ||
      marker.agent !== agent ||
      !managed.files['skills/' + skill + '/' + MARKER]
    )
      issue(agent + ': wrong release or owner: ' + join(root, skill))
    const dir = join(root, skill)
    const pointed = pointedAt(dir)
    const why = pointed && resolve(pointed) !== target ? 'unexpected release path' : broken(pointed, skill)
    note('broken', why, skill)
    note(
      'stale',
      stale(clean(attempt(() => JSON.parse(readFileSync(join(dir, MARKER), 'utf8')).version)), installed),
      skill,
    )
    // Why not when broken: that reason already covers the stub, and it has no pstack home to build from.
    if (!why)
      note('outdated', outdated(dir, skill, pointed, { ...shape, agent }, 'skill' in markers.get(skill)), skill)
  }
  bad += counts.broken + counts.stale + counts.outdated
  unreadable += strange.length
  const also = strange.length ? `, ${strange.length} unreadable marker${strange.length > 1 ? 's' : ''}` : ''
  console.log(
    `${agent}: ${names.length} stubs, ${counts.broken} broken, ${counts.stale} stale, ${counts.outdated} outdated${also}, ${roleCount}`,
  )
  // Why capped: one changed VERSION makes every stub stale, and sixty names say nothing the count does not.
  for (const [problem, skills] of found) {
    const all = skills.length === names.length && names.length > 1
    console.log(`  ${problem}: ${all ? `all ${names.length}` : listed(skills)} under ${root}`)
  }
  if (strange.length)
    console.log(`  unreadable marker, ${MARKER} is not one the installer writes: ${listed(strange)}`)
}
if (inspectState().checksum !== state.checksum) issue('Installation changed during diagnosis. Run doctor again.')
if (bad || unreadable || adapterOutdated || issues) console.log(recovery)
if (unreadable)
  console.log('Check each folder with an unreadable marker. The installer takes it as yours and leaves it alone.')
if (bad || unreadable || adapterOutdated || issues) process.exitCode = 1
