import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { legacyFixture, migrate } from '../scripts/migrate-legacy.mjs'
import { pstackHome } from '../skill-placement.mjs'

test('verified migration refuses edits, backs up only old entries, restores exact original', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'pstack-cutover-'))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 4 }))
  await legacyFixture(home)
  const original = join(home, '.agents/skills/poteto-mode/SKILL.md')
  const copy = readFileSync(original)
  const old = join(home, '.pstack-orca/pstack-models.md')
  writeFileSync(old, 'old private choices')
  const conflictSkill = join(home, '.agents/skills/tdd')
  mkdirSync(conflictSkill)
  writeFileSync(join(conflictSkill, 'SKILL.md'), 'keep me')
  for (const mode of ['preview', 'apply']) {
    await assert.rejects(migrate(home, mode), /conflicting shared entries.*tdd/)
    assert.deepEqual(readFileSync(original), copy)
    assert.equal(readFileSync(join(conflictSkill, 'SKILL.md'), 'utf8'), 'keep me')
    assert.ok(!existsSync(pstackHome(home)))
  }
  const foreign = join(home, '.agents/skills/personal-tdd')
  renameSync(conflictSkill, foreign)
  const official = join(home, '.cursor/rules/pstack-models.mdc')
  mkdirSync(join(home, '.cursor/rules'), { recursive: true })
  writeFileSync(official, 'grok')
  const snapshot = await migrate(home)
  assert.equal(snapshot.stubs, 122)
  assert.equal(snapshot.roles, 8)
  assert.ok(!existsSync(pstackHome(home)))
  writeFileSync(original, 'modified entry')
  await assert.rejects(migrate(home, 'apply'), /legacy mismatch/i)
  assert.ok(!existsSync(pstackHome(home)))
  writeFileSync(original, copy)
  const conflict = join(home, '.codex/skills/poteto-help')
  mkdirSync(conflict, { recursive: true })
  writeFileSync(join(conflict, 'SKILL.md'), 'external')
  await assert.rejects(migrate(home, 'apply'), /conflicting/)
  assert.deepEqual(readFileSync(original), copy)
  assert.equal(readFileSync(join(conflict, 'SKILL.md'), 'utf8'), 'external')
  rmSync(conflict, { recursive: true })
  const result = await migrate(home, 'apply')
  assert.ok(!existsSync(original))
  assert.ok(existsSync(join(result.backup, '.agents/skills/poteto-mode/SKILL.md')))
  assert.equal(readFileSync(old, 'utf8'), 'old private choices')
  assert.equal(readFileSync(official, 'utf8'), 'grok')
  const runtime = join(result.releaseRoot, 'runtime/models.mjs')
  assert.equal(JSON.parse(execFileSync(process.execPath, [runtime, 'read'])).sha256, 'missing')
  assert.match(
    execFileSync(process.execPath, ['scripts/doctor.mjs', '--home', home], { encoding: 'utf8' }),
    /codex: 61 stubs/,
  )
  await migrate(home, 'rollback')
  assert.equal(existsSync(result.backup), false)
  assert.deepEqual(readFileSync(original), copy)
  assert.equal(readFileSync(join(foreign, 'SKILL.md'), 'utf8'), 'keep me')
  assert.equal(readFileSync(official, 'utf8'), 'grok')
  assert.equal(readFileSync(old, 'utf8'), 'old private choices')
  assert.equal((await migrate(home)).stubs, 122)
})
