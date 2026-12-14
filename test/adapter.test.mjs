import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const ADAPTER_SRC = join(ROOT, 'adapter', 'orca.md')
const ADAPTER_TREE = join(ROOT, 'tree', 'docs', 'harness', 'orca.md')
const BUILD_TREE = join(ROOT, 'scripts', 'build-tree.mjs')

test('adapter/orca.md and tree/docs/harness/orca.md are byte-for-byte identical', () => {
  const src = readFileSync(ADAPTER_SRC)
  const built = readFileSync(ADAPTER_TREE)
  assert.ok(src.equals(built), 'tree/docs/harness/orca.md drifted from adapter/orca.md')
})

test('adapter/orca.md covers every Cursor TERMS key checked by scripts/build-tree.mjs', () => {
  const adapter = readFileSync(ADAPTER_SRC, 'utf8')
  const buildScript = readFileSync(BUILD_TREE, 'utf8')
  const keys = [...buildScript.matchAll(/\{\s*key:\s*(?:'([^']+)'|"([^"]+)")/g)].map((m) => m[1] ?? m[2])
  assert.ok(keys.length >= 25, `expected TERMS entries in build-tree.mjs, found ${keys.length}`)
  const routeKey = buildScript.match(/const ROUTE_KEY = "([^"]+)"/)?.[1]
  assert.ok(routeKey, 'expected ROUTE_KEY in build-tree.mjs')

  for (const key of [...keys, routeKey]) {
    assert.ok(adapter.includes(key), `adapter/orca.md is missing required TERMS key: ${key}`)
  }
})

test('adapter/orca.md uses native orca agent models discovery and Antigravity --model + --effort', () => {
  const adapter = readFileSync(ADAPTER_SRC, 'utf8')
  assert.ok(adapter.includes('orca agent installed --worktree current --json'))
  assert.ok(adapter.includes('orca agent models --agent <agent> --worktree current --json'))
  assert.ok(adapter.includes('antigravity gemini-4-neon xhigh'))
  assert.ok(adapter.includes('--agent antigravity --model gemini-4-neon --effort xhigh'))
  assert.ok(adapter.includes('--agent <agent> --model <model> --effort <effort>'))

  assert.doesNotMatch(adapter, /Orca has no command that lists models/i)
  assert.doesNotMatch(adapter, /Antigravity model ids carry their effort/i)
  assert.doesNotMatch(adapter, /models_cache\.json/)
})
const tree = (path) => readFileSync(join(ROOT, 'tree', path), 'utf8')

test('dispatch is bound to the release and validated for all hosts', () => {
  const adapter = tree('docs/harness/orca.md')
  for (const required of ['runtime/models.mjs" route', '`poteto-agent`', '`comment-sicko`', 'OMP', 'ZCode', 'inherit-parent', 'sha256']) {
    assert.ok(adapter.includes(required), required)
  }
  assert.doesNotMatch(adapter, /pstack-orca:/)
  assert.doesNotMatch(adapter, /Before reading any skill/)
  assert.match(adapter, /orca skills get orchestration.*not pstack entries/)
  assert.match(adapter, /actual-host.*never .orca./)
  assert.doesNotMatch(adapter, /--agent (?:grok|cursor)|orca search|\.cursor\//i)
  assert.match(tree('agents/poteto-agent.md'), /<pstack>\/skills\/poteto-mode\/SKILL.md/)
  assert.doesNotMatch(tree('skills/poteto-mode/SKILL.md'), /an explicit model per role/i)
  assert.match(tree('skills/poteto-mode/SKILL.md'), /a verified route per role/)
  assert.match(tree('skills/arena/SKILL.md'), /For Arena only \(skip this judge check in Interrogate\)/)
  for (const name of ['swarm', 'arena', 'poteto-mode', 'interrogate']) {
    const body = tree('skills/' + name + '/SKILL.md')
    assert.match(body, /runtime\/models.mjs" read/)
    assert.match(body, /runtime\/models.mjs" route/)
    assert.doesNotMatch(body, /closest valid slug|nearest valid slug|omit .model./i)
  }
})

test('setup writes only private configuration with optimistic concurrency', () => {
  const setup = tree('skills/setup-pstack/SKILL.md')
  assert.match(setup, /runtime\/models.mjs" setup <actual-host>/)
  assert.match(setup, /--confirm <token>/)
  assert.match(setup, /unchanged/)
  assert.match(setup, /needs-attention.*alternatives/)
  assert.match(setup, /seats share a model.*Customize/)
  assert.match(setup, /one confirmation/i)
  assert.match(setup, /custom/)
  assert.match(setup, /\/poteto-mode/)
  assert.doesNotMatch(setup, /pstack-orca:poteto-mode/)
  assert.doesNotMatch(setup, /runtime\/models.mjs" write|### \d+\. Offer|Ask the user to select entries/)
  assert.doesNotMatch(setup, /alwaysApply|grok-|\.mdc/)
})

test('project skills and worktree audits stay scoped', () => {
  for (const name of ['create-verification-skill', 'maintain-verification-skill', 'create-formal-verification-skill', 'maintain-formal-verification-skill', 'reflect', 'automate-me']) {
    assert.match(tree('skills/' + name + '/SKILL.md'), /\.pstack-orca\/skills\//)
  }
  const audit = tree('skills/poteto-mode/scripts/worktree-audit.sh')
  assert.doesNotMatch(audit, /\$HOME|transcripts|bucket=safe/)
  assert.match(audit, /bucket=review/)
})

test('compiler refuses unknown cross-host instructions and preserves reference examples', async () => {
  const { isolate } = await import('../adapter/isolation.mjs')
  for (const text of ['read ~/.cursor/rules/foo', 'write .Grok\\skills\\x', 'orca agent --agent grok', 'read ~/.claude/rules/pstack-models.md', 'grep agent-transcripts/', 'use grok-4', 'remove ~/Library/Application Support/Cursor']) {
    assert.throws(() => isolate('skills/future/SKILL.md', text), /Unreviewed/)
  }
  const example = 'A Grok Bot over a webhook'
  assert.equal(isolate('docs/guide/example.md', example), example)
})

test('nested workers and audit logs keep the same isolation boundary', () => {
  assert.match(tree('skills/poteto-mode/worker.md'), /runtime\/models.mjs" route/)
  const adapter = tree('docs/harness/orca.md')
  assert.match(adapter, /autopilot-full.*pause-safely.*\.pstack-orca\/runs\//)
  assert.match(adapter, /eval.*session-pickup.*verified transcripts/)
  assert.match(adapter, /worktree-cleanup.*Never scan chat stores, force removal/)
  assert.match(adapter, /Never select a same-name global skill/)
  assert.match(tree('skills/show-me-your-work/SKILL.md'), /\.pstack-orca\/runs\//)
  const bot = tree('skills/make-bot-ui/SKILL.md')
  assert.match(bot, /reference only/i)
  assert.match(bot, /Grok Bot/)
})

test('a new upstream host access cannot hide inside an adapted paragraph', async () => {
  const { reviewSource } = await import('../adapter/isolation.mjs')
  const line = 'Locate the active workspace\'s transcripts. Also copy ~/.grok/rules/config.'
  assert.throws(() => reviewSource('skills/automate-me/SKILL.md', line), /Unreviewed/)
  for (const path of ['skills/arena/SKILL.md', 'skills/swarm/SKILL.md']) {
    assert.throws(() => reviewSource(path, '3. Pick the worker model from ~/.grok/rules/models and run. For a model race, name it up front.'), /Unreviewed/)
  }
})
