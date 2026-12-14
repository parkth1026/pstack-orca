import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { install, status, uninstall } from '../../../skill-placement.mjs'

const repo = fileURLToPath(new URL('../../../', import.meta.url))
const official = join(repo, '.references/upstream/pstack')
const community = join(repo, '.references/Tauri-EPO-pstack-orca/tree')
const local = join(repo, 'tree')
const read = (...parts) => readFileSync(join(...parts), 'utf8')
const plays = 'skills/poteto-mode/playbooks'
const names = readdirSync(join(official, plays)).sort()
const differences = dir => names.filter(file => !readFileSync(join(official, plays, file)).equals(readFileSync(join(dir, plays, file))))
assert.equal(names.length, 22)
assert.deepEqual(readdirSync(join(community, plays)).sort(), names)
assert.deepEqual(differences(community), [])
const counts = { identical: 0, adapter: 0, adapterAndLink: 0 }
for (const skill of readdirSync(join(official, 'skills'))) {
  const source = read(official, 'skills', skill, 'SKILL.md')
  const port = read(community, 'skills', skill, 'SKILL.md')
  const body = port.replace(/^In Orca, read \[the Orca adapter\].*?\r?\n\r?\n/m, '')
  if (source === port) counts.identical++
  else if (source === body) counts.adapter++
  else {
    assert.equal(skill, 'poteto-help')
    assert.equal(body, source.replace('../../docs/harness/claude-code.md', 'https://github.com/cursor/plugins/blob/main/pstack/docs/harness/claude-code.md'))
    counts.adapterAndLink++
  }
}
assert.deepEqual(counts, { identical: 37, adapter: 22, adapterAndLink: 1 })
console.log('Reference skill files', counts, 'identical playbooks', names.length)
assert.deepEqual(differences(local), [], 'Build the upstream playbooks without rewriting them')
const changed = []
const officialSkills = readdirSync(join(official, 'skills'))
assert.equal(officialSkills.length, 60)
for (const skill of officialSkills) {
  const source = read(official, 'skills', skill, 'SKILL.md')
  const port = read(local, 'skills', skill, 'SKILL.md')
  assert.equal(port.match(/^name: (.+)$/m)?.[1], source.match(/^name: (.+)$/m)?.[1])
  const body = port.replace(/^Use only the adapter returned by the entry check\..*?\r?\n\r?\n/m, '')
  if (source !== body) changed.push(skill)
}
console.log('Local skills with changes beyond the adapter line', changed)

const scratch = mkdtempSync(join(tmpdir(), 'pstack-orca-scope-'))
const home = join(scratch, 'home')
const tree = local
try {
  for (const folder of ['.codex', '.claude', '.gemini/antigravity-cli', '.gemini/config', '.omp/agent', '.zcode', '.cursor/rules', '.grok', '.agents/skills'])
    mkdirSync(join(home, folder), { recursive: true })
  writeFileSync(join(home, '.gemini/config/.migrated'), '')
  const rule = join(home, '.cursor/rules/pstack-models.mdc')
  writeFileSync(rule, 'preserve this fixture')
  const { releaseRoot } = install({ home, tree })
  console.log('Installed release', releaseRoot)
  assert.deepEqual(readdirSync(join(releaseRoot, plays)).sort(), names)
  assert.deepEqual(differences(releaseRoot), [])
  const { agents } = status({ home, tree })
  assert.equal(agents.length, 5)
  for (const { agent, installed, placed, nativeRoles } of agents) {
    assert.equal(installed, 'yes')
    assert.equal(placed, 61)
    assert.equal(nativeRoles.valid.length, 2)
    const check = JSON.parse(execFileSync(process.execPath, [join(releaseRoot, 'runtime/check.mjs'), agent, 'poteto-mode'], {
      cwd: scratch, env: { ...process.env, ORCA_STRUCTURED_SESSION: 'true' }, encoding: 'utf8',
    }))
    assert.equal(check.host, agent)
    assert.equal(check.mode, 'orca')
    assert.equal(check.adapter, join(releaseRoot, 'docs/harness/orca.md'))
    for (const name of ['tdd', 'teach', 'unslop']) {
      const entry = JSON.parse(execFileSync(process.execPath, [join(releaseRoot, 'runtime/check.mjs'), agent, name], {
        cwd: scratch, env: { ...process.env, ORCA_STRUCTURED_SESSION: 'true' }, encoding: 'utf8',
      }))
      assert.equal(entry.entry, name)
      assert.ok(entry.path.endsWith(join('skills', entry.entry, 'SKILL.md')))
    }
  }
  const preview = install({ home, tree, dryRun: true })
  assert.ok(preview.impact.hosts.every(h => !h.affected && !h.filesChanged))
  uninstall({ home, tree })
  assert.ok(status({ home, tree }).agents.every(h => !h.registered))
  assert.equal(install({ home, tree }).releaseRoot, releaseRoot)
  assert.ok(status({ home, tree }).agents.every(h => h.installed === 'yes'))
  uninstall({ home, tree })
  assert.equal(read(rule), 'preserve this fixture')
  for (const folder of ['.agents/skills', '.grok']) assert.deepEqual(readdirSync(join(home, folder)), [])
  console.log('Temporary install: 22 original playbooks, 5 Orca entry checks, unchanged preview, uninstall OK. No agent or model invoked.')
} finally {
  rmSync(scratch, { recursive: true, force: true, maxRetries: 3 })
}
