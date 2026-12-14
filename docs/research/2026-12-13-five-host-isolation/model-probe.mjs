import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// Research fixture. The two writers below are deterministic substitutes, not live agent sessions.
const tree = fileURLToPath(new URL('../../../tree/', import.meta.url))
const read = (file) => readFileSync(file, 'utf8')
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const audit = {}
for (const root of ['skills', 'agents', 'docs/harness']) {
  for (const name of readdirSync(join(tree, root), { recursive: true })) {
    if (!/\.(md|sh)$/.test(name)) continue
    const path = join(tree, root, name)
    const rules = [
      ['originalModels', /pstack-models\.mdc/],
      ['originalPluginSearch', /search .~\/.cursor\/plugins\//],
      ['grokWorker', /--agent grok\b/],
      ['cursorSkillPath', /\.cursor\/skills\//],
      ['cursorTranscript', /\.cursor\/projects\//],
    ]
    read(path)
      .split(/\r?\n/)
      .forEach((line, i) => {
        for (const [kind, re] of rules)
          if (re.test(line)) {
            const key = relative(tree, path).split(sep).join('/')
            ;((audit[kind] ??= {})[key] ??= []).push(i + 1)
          }
      })
  }
}

const home = mkdtempSync(join(tmpdir(), 'pstack-model-check-'))
const originalRoot = join(home, '.cursor', 'rules')
const official = join(originalRoot, 'pstack-models.mdc')
const runtime = join(home, 'private')
const config = join(runtime, 'config')
const models = join(config, 'pstack-models.md')
const hosts = ['claude', 'codex', 'omp', 'antigravity', 'zcode']
const installed = new Set(['claude', 'codex', 'omp', 'antigravity', 'copilot', 'grok', 'dsh'])
const budgets = new Set(['small', 'medium', 'large'])
const rejected = []
function route(source, destination) {
  if (!hosts.includes(source)) throw Error('outside port')
  const target = ['inherit-parent', 'auto'].includes(destination) ? source : destination
  if (!hosts.includes(target) || !installed.has(target)) throw Error('unsupported worker')
  return target
}
function privateFile() {
  for (const d of [runtime, config]) {
    const stat = lstatSync(d)
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error('foreign directory')
  }
  const file = lstatSync(models, { throwIfNoEntry: false })
  if (file && (!file.isFile() || file.nlink !== 1)) throw Error('foreign file')
  return models
}
function update(source, budget, destination) {
  if (!budgets.has(budget)) throw Error('invalid budget')
  const agent = route(source, destination)
  const file = privateFile()
  const next = file + '.pending'
  writeFileSync(next, '# defaults: 3\n# budget: ' + budget + '\nbug-fix: ' + agent + '\n', { flag: 'wx' })
  try {
    renameSync(next, file)
  } finally {
    rmSync(next, { force: true })
  }
}
function deny(label, fn, reason) {
  const before = sha(official)
  assert.throws(fn, reason)
  assert.equal(sha(official), before)
  rejected.push(label)
}
try {
  mkdirSync(originalRoot, { recursive: true })
  mkdirSync(config, { recursive: true })
  writeFileSync(official, '---\nalwaysApply: true\n---\n# budget: large\n')
  const before = sha(official)
  deny('missing private file does not read Cursor', () => read(privateFile()), /ENOENT/)
  for (const host of hosts) {
    update(host, 'small', 'codex')
    assert.ok(read(models).includes('budget: small'))
    assert.equal(sha(official), before)
  }
  const after = sha(models)
  writeFileSync(official, '---\nalwaysApply: true\n---\n# budget: medium\n')
  assert.equal(sha(models), after)
  for (const [source, target] of [
    ['grok', 'codex'],
    ['codex', 'grok'],
    ['omp', 'cursor'],
    ['claude', 'grok-4'],
    ['codex', 'dsh'],
    ['zcode', 'auto'],
  ]) {
    deny(source + ' -> ' + target, () => update(source, 'large', target), /outside port|unsupported worker/)
  }
  assert.equal(sha(models), after)
  assert.equal(route('omp', 'inherit-parent'), 'omp')
  writeFileSync(models + '.pending', 'interrupted')
  deny('interrupted write', () => update('claude', 'medium', 'omp'), /EEXIST/)
  assert.equal(sha(models), after)
  renameSync(config, join(runtime, 'prior'))
  symlinkSync(originalRoot, config, 'junction')
  deny('config links to original', () => update('codex', 'small', 'omp'), /foreign directory/)
  assert.deepEqual(readdirSync(originalRoot), ['pstack-models.mdc'])
  console.log(
    JSON.stringify(
      {
        audit,
        fixture: { writers: hosts, unmodifiedOppositeHashes: true, rejected },
        liveModelTasks: 'NOT_RUN',
      },
      null,
      2,
    ),
  )
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 3 })
}
