#!/usr/bin/env node
// Checks an install without writing: each stub must point at a pstack home that has its skill, carry the installed version,
// and hold what the installer would write now from the pstack home it names, and the installed Orca adapter must match
// what this checkout ships. A marker the installer did not write is reported too.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { agentRoots, placedSkillName, pstackHome, sourceSkillName, stubFiles, stubMarker, unreadableMarker } from '../skill-placement.mjs'

const TREE = join(dirname(fileURLToPath(import.meta.url)), '..', 'tree')
const ADAPTER = join('docs', 'harness', 'orca.md')
const USAGE = 'Usage: node scripts/doctor.mjs --home <dir>'
const MARKER = '.pstack-orca.json'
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
  if (attempt(() => statSync(join(pointed, 'skills', skill, 'SKILL.md')).isFile()) !== true) return `${pointed} does not have this skill`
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
    reasons.push(want === null ? `${file} should not be there` : have === null ? `${file} is missing` : `${file} differs from what the installer writes`)
  }
  return reasons.join(' and ') || null
}

// Why no default: a check must never land on the real home folder by accident.
const [flag, value, ...extra] = process.argv.slice(2)
if (flag !== '--home' || !value || value.startsWith('-') || extra.length) fail('--home needs a folder, and is the only option')
const home = resolve(value)
if (!isFolder(home)) fail(`Not a folder: ${home}`)

const target = pstackHome(home)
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
// The names a marker with no `skill` can stand for, as in the installer.
const copySkills = (attempt(() => readdirSync(join(target, 'skills'))) ?? []).map(placedSkillName)
const listed = (names) => names.slice(0, SHOWN).join(', ') + (names.length > SHOWN ? `, +${names.length - SHOWN} more` : '')

let bad = 0
let unreadable = 0
for (const { agent, skills: root, ...shape } of agentRoots(home)) {
  const counts = { broken: 0, stale: 0, outdated: 0 }
  const found = new Map()
  const note = (kind, reason, skill) => {
    if (!reason) return
    counts[kind] += 1
    found.set(`${kind}, ${reason}`, [...(found.get(`${kind}, ${reason}`) ?? []), skill])
  }
  const entries = isFolder(root) ? readdirSync(root) : []
  // Why the installer's own test: a link the user made, or a stub they copied under another name, is never counted as a stub.
  const markers = new Map(entries.map((name) => [name, stubMarker(join(root, name), copySkills)]).filter(([, marker]) => marker))
  const names = [...markers.keys()]
  // Why apart: the installer takes such a folder as the user's, so running it again changes nothing.
  const strange = entries.filter((name) => unreadableMarker(join(root, name)))
  for (const skill of names) {
    const dir = join(root, skill)
    const pointed = pointedAt(dir)
    const srcSkill = markers.get(skill)?.sourceSkill || sourceSkillName(skill)
    const why = broken(pointed, srcSkill)
    note('broken', why, skill)
    note('stale', stale(clean(attempt(() => JSON.parse(readFileSync(join(dir, MARKER), 'utf8')).version)), installed), skill)
    // Why not when broken: that reason already covers the stub, and it has no pstack home to build from.
    if (!why) note('outdated', outdated(dir, srcSkill, pointed, shape, 'skill' in markers.get(skill)), skill)
  }
  bad += counts.broken + counts.stale + counts.outdated
  unreadable += strange.length
  const also = strange.length ? `, ${strange.length} unreadable marker${strange.length > 1 ? 's' : ''}` : ''
  console.log(`${agent}: ${names.length} stubs, ${counts.broken} broken, ${counts.stale} stale, ${counts.outdated} outdated${also}`)
  // Why capped: one changed VERSION makes every stub stale, and sixty names say nothing the count does not.
  for (const [problem, skills] of found) {
    const all = skills.length === names.length && names.length > 1
    console.log(`  ${problem}: ${all ? `all ${names.length}` : listed(skills)}`)
  }
  if (strange.length) console.log(`  unreadable marker, ${MARKER} is not one the installer writes: ${listed(strange)}`)
}
if (bad) console.log('Run the installer again to fix broken, stale or outdated stubs.')
if (adapterOutdated) console.log('Run the installer again to update docs/harness/orca.md.')
if (unreadable) console.log('Check or delete each folder with an unreadable marker. The installer takes it as yours and leaves it alone.')
if (bad || unreadable || adapterOutdated) process.exitCode = 1
