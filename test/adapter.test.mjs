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
  assert.ok(adapter.includes('orca agent installed --json'))
  assert.ok(adapter.includes('orca agent models --agent <agent> --json'))
  assert.ok(adapter.includes('antigravity gemini-4-neon xhigh'))
  assert.ok(adapter.includes('--agent antigravity --model gemini-4-neon --effort xhigh'))
  assert.ok(adapter.includes('--agent antigravity --model gemini-<version>-<name> --effort <effort>'))

  assert.doesNotMatch(adapter, /Orca has no command that lists models/i)
  assert.doesNotMatch(adapter, /Antigravity model ids carry their effort/i)
  assert.doesNotMatch(adapter, /models_cache\.json/)
})
