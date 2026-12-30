import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { removeHosts, syncHosts } from '../../../../scripts/install.mjs'

const hosts = ['codex', 'antigravity']
const operations = { remove: removeHosts, sync: syncHosts }
const claims = ['none', 'canonical', 'alias']
const original = 'retired bundle\n'
const hash = createHash('sha256').update(original).digest('hex')

function* traces() {
  for (const [first, second] of [hosts, [...hosts].reverse()]) {
    for (const action of Object.keys(operations)) {
      yield [[action, [first, second]]]
      for (const next of Object.keys(operations)) {
        yield [[action, [first]], [next, [second]]]
      }
    }
  }
}

function seed(home, state) {
  const installed = { codex: { files: {} }, antigravity: { files: {} } }
  const cases = []
  for (const codex of claims) {
    for (const antigravity of claims) {
      for (const bytes of [null, original, 'user edit\n']) {
        const path = join(home, '.agents', 'skills', `retired-${cases.length}`, 'SKILL.md')
        const key = path.replaceAll('\\', '/')
        const owners = []
        for (const [host, claim] of Object.entries({ codex, antigravity })) {
          if (claim === 'none') continue
          owners.push(host)
          const file = claim === 'alias' ? key.replace(/\/SKILL\.md$/, '/./SKILL.md') : key
          installed[host].files[file] = hash
        }
        if (bytes !== null) {
          mkdirSync(dirname(path), { recursive: true })
          writeFileSync(path, bytes)
        }
        cases.push({ path, owners, codex, antigravity, bytes })
      }
    }
  }
  mkdirSync(dirname(state), { recursive: true })
  writeFileSync(state, JSON.stringify({ version: 1, installed }))
  return cases
}

function checkTrace(home, trace) {
  const state = join(home, '.config', 'pstack-orca', 'install-state.json')
  const cases = seed(home, state)
  const released = new Set()
  const steps = []
  for (const [action, targets] of trace) {
    steps.push(`${action} ${targets.join(',')}`)
    const result = operations[action]({ home, hosts: targets })
    assert.equal(result.ok, true, JSON.stringify({ steps, result }))
    for (const host of targets) released.add(host)
    const { installed } = JSON.parse(readFileSync(state, 'utf8'))
    const claimsByPath = new Map()
    for (const host of hosts) {
      for (const [file, digest] of Object.entries(installed[host]?.files ?? {})) {
        const path = resolve(file)
        if (!claimsByPath.has(path)) claimsByPath.set(path, [])
        claimsByPath.get(path).push([host, digest])
      }
    }
    for (const item of cases) {
      const { path, owners, bytes } = item
      const remaining = owners.filter(host => !released.has(host))
      const deleteFile = owners.length > 0 && remaining.length === 0 && bytes === original
      const actual = existsSync(path) ? readFileSync(path, 'utf8') : null
      const context = JSON.stringify({ ...item, steps })
      assert.equal(actual, deleteFile ? null : bytes, context)
      assert.deepEqual(claimsByPath.get(path) ?? [], remaining.map(host => [host, hash]), context)
    }
  }
  return cases.length * trace.length
}

let observations = 0
for (const trace of traces()) {
  const home = mkdtempSync(join(tmpdir(), 'pstack-removal-'))
  try {
    observations += checkTrace(home, trace)
  } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 4 })
  }
}
assert.equal(observations, 540)
console.log(`PASS ${observations} shared file checks after remove and sync`)
