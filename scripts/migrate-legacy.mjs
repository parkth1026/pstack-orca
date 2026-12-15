#!/usr/bin/env node
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { install, registry, sharedConflicts, uninstall } from '../skill-placement.mjs'
import { checkDir, contents, digest, kind, readOptional } from '../runtime/integrity.mjs'

const previous = '9b7431786aa1c747159beabd6094f781eff24639'
const here = fileURLToPath(import.meta.url)
const repo = dirname(dirname(here))
const profiles = ['.codex', '.omp/agent', '.zcode', '.claude', '.gemini/antigravity-cli']
const forward = (p) => p.replaceAll('\\', '/')
const git = (args, input) =>
  execFileSync('git', ['--no-replace-objects', '-C', repo, ...args], {
    input,
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  })

// Reconstruct the exact historical renderer. Never execute code from a user's installed bundle.
function exportBaseline(dir) {
  const records = git(['ls-tree', '-rz', previous, '--', 'tree', 'skill-placement.mjs', 'agent-placement.mjs'])
    .toString()
    .split('\0')
    .filter(Boolean)
  const files = records.map((row) => {
    const match = row.match(/^100(?:644|755) blob ([0-9a-f]{40})\t(.+)$/)
    if (!match || match[2].split('/').includes('..')) throw Error('Unexpected historical tree')
    return { name: match[2], sha: match[1] }
  })
  const batch = git(['cat-file', '--batch'], files.map((f) => f.sha + '\n').join(''))
  let offset = 0
  for (const { name, sha } of files) {
    const end = batch.indexOf(10, offset)
    const [object, type, size] = batch.subarray(offset, end).toString().split(' ')
    if (type !== 'blob' || object !== sha) throw Error('Missing historical object: ' + name)
    const path = join(dir, name)
    mkdirSync(dirname(path), { recursive: true })
    offset = end + 1
    writeFileSync(path, batch.subarray(offset, offset + Number(size)), { flag: 'wx' })
    offset += Number(size) + 1
  }
}

export async function legacyFixture(home) {
  home = resolve(home)
  const validRel = (base) => {
    const rel = relative(base, home)
    return Boolean(rel) && !rel.startsWith('..') && !rel.includes(sep) && rel.startsWith('pstack-cutover-')
  }
  if (
    (!validRel(resolve(tmpdir())) && !validRel(realpathSync(tmpdir()))) ||
    checkDir(home) !== 'dir' ||
    readdirSync(home).length
  )
    throw Error('Expected a fresh temporary fixture')
  const dir = mkdtempSync(join(tmpdir(), 'pstack-reference-'))
  try {
    exportBaseline(dir)
    for (const profile of [...profiles, '.gemini/config']) mkdirSync(join(home, profile), { recursive: true })
    writeFileSync(join(home, '.gemini/config/.migrated'), '')
    const legacy = await import(pathToFileURL(join(dir, 'skill-placement.mjs')))
    legacy.install({ home })
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 4 })
  }
}

function inspect(home, sample, source) {
  const candidates = []
  for (const root of ['.agents/skills', '.claude/skills']) {
    for (const name of readdirSync(join(sample, root))) candidates.push([root + '/' + name, true])
  }
  let roles = 0
  for (const profile of profiles.slice(0, 4)) {
    const dir = profile + '/agents'
    for (const name of readdirSync(join(sample, dir))) {
      if (!name.startsWith('.')) roles++
      candidates.push([dir + '/' + name, false])
    }
  }
  const mismatches = []
  function verify(key, expected, from) {
    const actual = readOptional(join(from, key))
    const translated = expected.toString().replaceAll(forward(sample) + '/', () => forward(home) + '/')
    if (!actual || digest(actual) !== digest(translated)) mismatches.push(key)
  }
  for (const [key, bytes] of contents(join(sample, '.pstack-orca'))) {
    const path = '.pstack-orca/' + key
    checkDir(dirname(join(home, path)))
    const current = readOptional(join(home, path))
    if (!current || !current.equals(bytes)) mismatches.push(path)
  }
  for (const [key, folder] of candidates) {
    const path = join(source, key)
    checkDir(dirname(path))
    if (!folder) {
      verify(key, readFileSync(join(sample, key)), source)
      continue
    }
    if (kind(path) !== 'dir') {
      mismatches.push(key)
      continue
    }
    const expected = contents(join(sample, key))
    if (contents(path).size !== expected.size) mismatches.push(key)
    for (const [file, data] of expected) verify(key + '/' + file, data, source)
    const extra = readdirSync(path, { recursive: true }).filter(
      (f) => !expected.has(forward(f)) && !expected.has(forward(f) + '/openai.yaml'),
    )
    if (extra.length) mismatches.push(key)
  }
  if (mismatches.length)
    throw Error('Legacy mismatch (' + mismatches.length + '): ' + mismatches.slice(0, 4).join(', '))
  return {
    keys: candidates.map(([key]) => key),
    counts: { stubs: candidates.filter(([, folder]) => folder).length, roles },
  }
}

function retireBackup(backup) {
  // The payload is back at its original paths. Retain the receipt outside the next migration's destination.
  const archived = backup + '.restored-' + randomUUID()
  renameSync(backup, archived)
}

function move(keys, from, to) {
  const done = []
  try {
    for (const key of keys) {
      const source = join(from, key),
        dest = join(to, key)
      checkDir(dirname(source))
      checkDir(dirname(dest))
      if (kind(dest) !== 'none') throw Error('Destination occupied: ' + dest)
      mkdirSync(dirname(dest), { recursive: true })
      renameSync(source, dest)
      done.push(key)
    }
  } catch (error) {
    for (const key of done.reverse()) {
      if (kind(join(from, key)) !== 'none') throw Error('Restore conflict: ' + key)
      renameSync(join(to, key), join(from, key))
    }
    throw error
  }
}

export async function migrate(home, mode = 'preview') {
  if (!['preview', 'apply', 'rollback'].includes(mode)) throw Error('Expected preview, apply or rollback')
  home = resolve(home)
  const backup = join(home, '.parkth1026-pstack-legacy-9b74317')
  const sample = mkdtempSync(join(tmpdir(), 'pstack-cutover-'))
  const rollback = mode === 'rollback'
  try {
    await legacyFixture(sample)
    const { keys, counts } = inspect(home, sample, rollback ? backup : home)
    const report = { mode, previous, ...counts, backup }
    if (!rollback) {
      const managed = new Set(keys.map(key => join(home, key)))
      const conflicts = sharedConflicts(home, readdirSync(join(repo, 'tree/skills'))).filter(path => !managed.has(path))
      if (conflicts.length) throw Error('Move conflicting shared entries aside before migration: ' + conflicts.join(', '))
    }
    if (mode === 'preview') return report
    if (rollback) {
      const state = registry(home)
      const receipt = JSON.parse(readOptional(join(backup, 'receipt.json')))
      if (!receipt || receipt.release !== state.release || receipt.previous !== previous)
        throw Error('Not the original migration release')
      for (const key of keys) {
        const path = join(home, key)
        checkDir(dirname(path))
        if (
          kind(path) !== 'none' &&
          !state.hosts.some((id) => {
            const entry = state.entries[id]
            const relPath = forward(relative(entry.root, path))
            if (kind(path) === 'file') {
              const hash = entry.files[relPath]
              return hash && digest(readFileSync(path)) === hash
            }
            if (kind(path) === 'dir') {
              const files = contents(path)
              return files.size > 0 && [...files].every(([file, bytes]) => entry.files[relPath + '/' + file] === digest(bytes))
            }
            return false
          })
        )
          throw Error('Rollback conflict: ' + key)
      }
      uninstall({ home })
      move(keys, backup, home)
      inspect(home, sample, home)
      retireBackup(backup)
      return report
    }
    if (registry(home).hosts.length || kind(backup) !== 'none')
      throw Error('Private installation or previous migration backup already exists')
    mkdirSync(backup)
    move(keys, home, backup)
    let result
    try {
      inspect(home, sample, backup)
      const preview = install({ home, dryRun: true })
      if (
        preview.agents.some((a) => a.status !== 'ok' || a.skipped.length) ||
        preview.roles.some((a) => a.skipped.length)
      )
        throw Error('Native host unavailable or conflicting. Migration blocked.')
      result = install({ home })
      const state = registry(home)
      writeFileSync(join(backup, 'receipt.json'), JSON.stringify({ ...report, release: state.release }) + '\n', {
        flag: 'wx',
      })
      execFileSync(process.execPath, [join(repo, 'scripts/doctor.mjs'), '--home', home], { windowsHide: true })
      return { ...report, releaseRoot: result.releaseRoot }
    } catch (error) {
      if (result) uninstall({ home })
      move(keys, backup, home)
      inspect(home, sample, home)
      retireBackup(backup)
      throw error
    }
  } finally {
    rmSync(sample, { recursive: true, force: true, maxRetries: 4 })
  }
}

function isEntry(path) {
  try {
    return Boolean(process.argv[1]) && relative(realpathSync(resolve(process.argv[1])), realpathSync(path)) === ''
  } catch {
    return false
  }
}

if (isEntry(here)) {
  try {
    const { values } = parseArgs({
      options: { home: { type: 'string' }, apply: { type: 'boolean' }, rollback: { type: 'boolean' } },
    })
    if (values.home === '' || (values.apply && values.rollback)) throw Error('Conflicting migration arguments')
    const mode = values.apply ? 'apply' : values.rollback ? 'rollback' : 'preview'
    console.log(JSON.stringify(await migrate(values.home ?? homedir(), mode), null, 2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
