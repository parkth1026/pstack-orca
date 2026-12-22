import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const revision = 'c184ab1d69285ee1ce2d83cc48386ae304087ac2'
const report = execFileSync('git', ['show', revision + ':docs/host-discovery.json'], { encoding: 'utf8' })
const { grok, claude } = JSON.parse(report)
assert.ok(grok.clean.official > 0)
assert.equal(grok.clean.collisions, 0)
assert.equal(grok.clean.ruleLoaded, true)
assert.deepEqual(grok.clean.roles, ['pstack:comment-sicko', 'pstack:poteto-agent'])
for (const state of ['portable', 'private', 'migrated', 'removed']) {
  assert.deepEqual(grok[state], grok.clean, state)
}
assert.ok(grok.global.collisions > 0)
assert.ok(grok.global.otherSources.includes('user:poteto-mode'))
assert.deepEqual(grok.thirdParty.otherSources, ['user:teach'])
assert.deepEqual(grok.thirdPartyPrivate, grok.thirdParty)
assert.ok(claude.private.commands.includes('poteto-mode'))
assert.deepEqual(claude.private.roles, ['comment-sicko', 'poteto-agent'])
assert.deepEqual(claude.default, { commands: [], roles: [] })
console.log('Historical discovery evidence only:', revision, 'private', grok.private.collisions, 'global', grok.global.collisions)
