import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs, {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CONFIG_FILE,
  INSTALL_STATE_FILE,
  openConfigFile as rawOpenConfigFile,
} from '../../../../scripts/config-store.mjs'
import {
  autoResyncIfNeeded as rawAutoResyncIfNeeded,
  removeHosts as rawRemoveHosts,
  saveRouting as rawSaveRouting,
  statusReport as rawStatusReport,
  syncHosts as rawSyncHosts,
} from '../../../../scripts/install.mjs'
import {
  FIRST_CLASS_HOSTS,
  LIST_ROLES,
  SINGLE_ROLES,
  formatRoutingSummary as rawFormatRoutingSummary,
  inferModelVendor as rawInferModelVendor,
  resolveCatalogVendor as rawResolveCatalogVendor,
  reviewerSlots as rawReviewerSlots,
  selectCrossVendorJudge as rawSelectCrossVendorJudge,
  selectReviewerPanel as rawSelectReviewerPanel,
  validateRouting as rawValidateRouting,
} from '../../../../scripts/routing.mjs'

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || ArrayBuffer.isView(value) || Object.isFrozen(value)) return value
  if (value instanceof Map || value instanceof Set) return value
  Object.freeze(value)
  for (const v of Object.values(value)) deepFreeze(v)
  return value
}

function cloneArg(value) {
  if (!value || typeof value !== 'object') return value
  if (value instanceof Set) return new Set([...value].map(cloneArg))
  if (value instanceof Map) return new Map([...value.entries()].map(([k, v]) => [cloneArg(k), cloneArg(v)]))
  if (Array.isArray(value)) return value.map(cloneArg)
  const proto = Object.getPrototypeOf(value)
  const out = proto === Object.prototype ? {} : Object.create(proto)
  for (const [k, v] of Object.entries(value)) {
    Object.defineProperty(out, k, { value: cloneArg(v), enumerable: true, writable: true, configurable: true })
  }
  return out
}

const openConfigFile = (name, opts) => {
  const handle = rawOpenConfigFile(name, cloneArg(opts))
  return {
    ...handle,
    write: (value) => handle.write(cloneArg(value)),
  }
}
const autoResyncIfNeeded = (opts) => rawAutoResyncIfNeeded(cloneArg(opts))
const removeHosts = (opts) => rawRemoveHosts(cloneArg(opts))
const saveRouting = (opts) => rawSaveRouting(cloneArg(opts))
const statusReport = (opts) => rawStatusReport(cloneArg(opts))
const syncHosts = (opts) => rawSyncHosts(cloneArg(opts))
const formatRoutingSummary = (routing) => rawFormatRoutingSummary(cloneArg(routing))
const inferModelVendor = (modelId) => rawInferModelVendor(cloneArg(modelId))
const resolveCatalogVendor = (catalog) => rawResolveCatalogVendor(cloneArg(catalog))
const reviewerSlots = (reviewers) => rawReviewerSlots(cloneArg(reviewers))
const selectCrossVendorJudge = (opts) => rawSelectCrossVendorJudge(cloneArg(opts))
const selectReviewerPanel = (opts) => rawSelectReviewerPanel(cloneArg(opts))
const validateRouting = (input) => rawValidateRouting(cloneArg(input))

const REPO_ROOT = fileURLToPath(new URL('../../../..', import.meta.url))
const TREE_DIR = join(REPO_ROOT, 'tree')
const PLUGIN_VERSION = JSON.parse(
  readFileSync(join(REPO_ROOT, 'orca-plugin.json'), 'utf8')
).version
const LEGACY_PLUGIN_VERSION = '0.9.9-legacy'
const EXPECTED_CONFIG_FILE = 'config.json'
const EXPECTED_INSTALL_STATE_FILE = 'install-state.json'
const EXPECTED_FIRST_CLASS_HOSTS = deepFreeze(['claude', 'codex', 'antigravity'])
const EXPECTED_SINGLE_ROLES = deepFreeze(['code', 'judgment', 'swarm'])
const EXPECTED_LIST_ROLES = deepFreeze(['reviewers', 'judge'])
const EXPECTED_LISTED_SKILLS = deepFreeze(['poteto-mode', 'interrogate', 'poteto-help', 'pstack-autopilot'])
const EXPECTED_ROLE_NAMES = deepFreeze(['poteto-agent', 'comment-sicko'])
const CODEX_MANUAL_POLICY = Buffer.from('policy:\n  allow_implicit_invocation: false\n')
const MAX_HELP_DESCRIPTION = 1024

const R1 = deepFreeze({ code: { agent: 'codex', model: 'gpt-5.4', effort: 'high' } })
const R2 = deepFreeze({ judgment: { agent: 'claude' }, swarm: { agent: 'antigravity' } })
const LEGACY_R3 = deepFreeze({ worker: 'codex', reviewers: ['claude'], judge: 'auto' })
const CONVERTED_R3 = deepFreeze({
  code: { agent: 'codex' },
  judgment: { agent: 'codex' },
  swarm: { agent: 'codex' },
  reviewers: [{ agent: 'claude' }],
})

const toPosix = (p) => p.replaceAll('\\', '/')
const sha256 = (data) => createHash('sha256').update(data).digest('hex')

function withTempRoot(prefix, fn) {
  const root = mkdtempSync(join(tmpdir(), prefix))
  try {
    return fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4 })
  }
}

function linkDir(target, path) {
  symlinkSync(target, path, process.platform === 'win32' ? 'junction' : 'dir')
}

function linkFileOrJunction(fileTarget, dirFallback, path) {
  try {
    symlinkSync(fileTarget, path, 'file')
  } catch (err) {
    if (process.platform === 'win32' && err.code === 'EPERM') {
      symlinkSync(dirFallback, path, 'junction')
      return
    }
    throw err
  }
}

function expectedHostDirs(hostId, home) {
  if (hostId === 'claude') {
    return { skillsDir: join(home, '.claude', 'skills'), agentsDir: join(home, '.claude', 'agents') }
  }
  if (hostId === 'codex') {
    return { skillsDir: join(home, '.agents', 'skills'), agentsDir: join(home, '.codex', 'agents') }
  }
  if (hostId === 'antigravity') {
    return { skillsDir: join(home, '.agents', 'skills'), agentsDir: join(home, '.gemini', 'config', 'agents') }
  }
  throw new Error(`Unexpected hostId: ${hostId}`)
}

function walkRegularFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkRegularFiles(full))
    else if (entry.isFile()) out.push(full)
  }
  return out
}

function splitFrontmatter(raw) {
  const match = raw.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!match) throw new Error('Expected YAML frontmatter in tree source')
  return { fm: match[1], body: match[2] }
}

function readFrontmatterFields(raw) {
  const { fm, body } = splitFrontmatter(raw)
  const fields = {}
  for (const line of fm.split('\n')) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!kv) continue
    fields[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '')
  }
  return { fields, body: body.trim() }
}

function rewriteHelpCatalogDescription(base, manualNames) {
  const displayNames = []
  let hasPrinciple = false
  for (const name of manualNames) {
    if (name.startsWith('principle-')) hasPrinciple = true
    else displayNames.push(name)
  }
  if (hasPrinciple) displayNames.push('principle-*')
  if (displayNames.length === 0) return base
  const lead = ' Also locates manual pstack skills when the user names one: '
  const full = `${lead}${displayNames.map((n) => `/${n}`).join(', ')}.`
  if (base.length + full.length <= MAX_HELP_DESCRIPTION) return base + full
  const kept = []
  for (let i = 0; i < displayNames.length; i += 1) {
    const rest = displayNames.length - i - 1
    const tail = rest > 0 ? `, and ${rest} more.` : '.'
    const candidate = `${lead}${[...kept, `/${displayNames[i]}`].join(', ')}${tail}`
    if (base.length + candidate.length > MAX_HELP_DESCRIPTION) break
    kept.push(`/${displayNames[i]}`)
  }
  if (kept.length === 0) return base
  const omitted = displayNames.length - kept.length
  return base + (omitted > 0 ? `${lead}${kept.join(', ')}, and ${omitted} more.` : `${lead}${kept.join(', ')}.`)
}

function loadTreeSnapshot() {
  const srcSkills = join(TREE_DIR, 'skills')
  const manualSkills = []
  for (const name of readdirSync(srcSkills).sort()) {
    if (EXPECTED_LISTED_SKILLS.includes(name)) continue
    const skillMd = join(srcSkills, name, 'SKILL.md')
    if (!existsSync(skillMd)) continue
    const { fm } = splitFrontmatter(readFileSync(skillMd, 'utf8'))
    if (/^disable-model-invocation:\s*true\s*$/m.test(fm)) manualSkills.push(name)
  }

  const staticSkillEntries = []
  let potetoAgentSkillSource = null
  for (const src of walkRegularFiles(srcSkills)) {
    const rel = toPosix(relative(srcSkills, src))
      .replace(/^(poteto-mode\/scripts\/watch-pr\/(?:cli|github|policy))\.spec\.ts$/, '$1.test.ts')
    const skillName = rel.split('/')[0]
    const rawBytes = readFileSync(src)
    if (rel === 'poteto-mode/poteto-agent.md') {
      potetoAgentSkillSource = readFrontmatterFields(rawBytes.toString('utf8'))
      continue
    }
    let bytes = rawBytes
    if (rel === 'poteto-help/SKILL.md') {
      const { fm, body } = splitFrontmatter(rawBytes.toString('utf8'))
      const lines = fm.split('\n').filter((line) => !/^disable-model-invocation:\s*true\s*$/.test(line))
      const descIdx = lines.findIndex((line) => /^description:\s*/.test(line))
      if (descIdx !== -1) {
        const base = lines[descIdx].replace(/^description:\s*/, '').trim().replace(/^["']|["']$/g, '')
        lines[descIdx] = `description: ${JSON.stringify(rewriteHelpCatalogDescription(base, manualSkills))}`
      }
      bytes = Buffer.from(`---\n${lines.join('\n')}\n---\n${body}`)
    } else if (EXPECTED_LISTED_SKILLS.includes(skillName) && rel === `${skillName}/SKILL.md`) {
      const { fm, body } = splitFrontmatter(rawBytes.toString('utf8'))
      const lines = fm.split('\n').filter((line) => !/^disable-model-invocation:\s*true\s*$/.test(line))
      bytes = Buffer.from(`---\n${lines.join('\n')}\n---\n${body}`)
    }
    staticSkillEntries.push({ rel, bytes, digest: sha256(bytes) })
  }

  const roleSources = EXPECTED_ROLE_NAMES.map((roleName) => ({
    roleName,
    ...readFrontmatterFields(readFileSync(join(TREE_DIR, 'agents', `${roleName}.md`), 'utf8')),
  }))

  return { manualSkills, staticSkillEntries, potetoAgentSkillSource, roleSources }
}

const TREE_SNAPSHOT = deepFreeze(loadTreeSnapshot())

function rewriteRoleBodyForSkillsDir(body, skillsDir) {
  const target = `${toPosix(skillsDir)}/poteto-mode/SKILL.md`
  return body
    .replaceAll('../poteto-mode/SKILL.md', target)
    .replace(/~\/\.cursor\/plugins\/[^\s`')"]*/g, target)
}

const EXPECTED_BUNDLE_CACHE = new Map()

function buildExpectedHostBundle(hostId, home) {
  const cacheKey = `${hostId}\0${home}`
  const cached = EXPECTED_BUNDLE_CACHE.get(cacheKey)
  if (cached) return cached
  const { skillsDir, agentsDir } = expectedHostDirs(hostId, home)
  const files = {}
  const contents = new Map()

  for (const { rel, bytes, digest } of TREE_SNAPSHOT.staticSkillEntries) {
    const dest = toPosix(join(skillsDir, rel))
    files[dest] = digest
    contents.set(dest, bytes)
  }

  if (TREE_SNAPSHOT.potetoAgentSkillSource) {
    const { fields, body } = TREE_SNAPSHOT.potetoAgentSkillSource
    const cleanBody = rewriteRoleBodyForSkillsDir(body, skillsDir)
    const bytes = Buffer.from(
      ['---', `name: ${fields.name || 'poteto-agent'}`, `description: ${JSON.stringify(fields.description || '')}`, '---', '', cleanBody, ''].join('\n')
    )
    const dest = toPosix(join(skillsDir, 'poteto-mode/poteto-agent.md'))
    files[dest] = sha256(bytes)
    contents.set(dest, bytes)
  }

  if (hostId === 'codex') {
    const policyDigest = sha256(CODEX_MANUAL_POLICY)
    for (const skill of TREE_SNAPSHOT.manualSkills) {
      const dest = toPosix(join(skillsDir, skill, 'agents', 'openai.yaml'))
      files[dest] = policyDigest
      contents.set(dest, CODEX_MANUAL_POLICY)
    }
  }

  for (const { roleName, fields, body } of TREE_SNAPSHOT.roleSources) {
    const desc = fields.description || `pstack ${roleName} role`
    const cleanBody = rewriteRoleBodyForSkillsDir(body, skillsDir)
    let fileName
    let text
    if (hostId === 'claude') {
      fileName = `${roleName}.md`
      text = ['---', `name: ${roleName}`, `description: ${JSON.stringify(desc)}`, '---', '', cleanBody, ''].join('\n')
    } else if (hostId === 'codex') {
      fileName = `${roleName}.toml`
      text = [
        `name = ${JSON.stringify(roleName)}`,
        `description = ${JSON.stringify(desc)}`,
        `developer_instructions = ${JSON.stringify(cleanBody)}`,
        '',
      ].join('\n')
    } else {
      fileName = `${roleName}.md`
      text = [
        '---',
        `name: ${roleName}`,
        `description: ${JSON.stringify(desc)}`,
        'mainAgent: true',
        'subagent: true',
        'tools: [read_file, run_command, manage_task, edit_file, write_file]',
        '---',
        '',
        cleanBody,
        '',
      ].join('\n')
    }
    const bytes = Buffer.from(text)
    const dest = toPosix(join(agentsDir, fileName))
    files[dest] = sha256(bytes)
    contents.set(dest, bytes)
  }

  const bundle = {
    manifest: {
      skillsDir: toPosix(skillsDir),
      agentsDir: toPosix(agentsDir),
      files,
    },
    contents,
  }
  EXPECTED_BUNDLE_CACHE.set(cacheKey, bundle)
  return bundle
}

function seedTinyInstalled(home, hosts) {
  const installed = {}
  for (const hostId of hosts) {
    const { skillsDir, agentsDir } = expectedHostDirs(hostId, home)
    const sample = join(skillsDir, `verify-sentinel-${hostId}`, 'SKILL.md')
    const body = `sentinel-${hostId}\n`
    mkdirSync(dirname(sample), { recursive: true })
    writeFileSync(sample, body, 'utf8')
    installed[hostId] = {
      skillsDir: toPosix(skillsDir),
      agentsDir: toPosix(agentsDir),
      files: { [toPosix(sample)]: sha256(body) },
    }
  }
  return installed
}

function materializeExpectedHome(home, hosts) {
  mkdirSync(home, { recursive: true })
  const installed = {}
  for (const hostId of hosts) {
    const { manifest, contents } = buildExpectedHostBundle(hostId, home)
    for (const [filePath, bytes] of contents.entries()) {
      mkdirSync(dirname(filePath), { recursive: true })
      writeFileSync(filePath, bytes)
    }
    installed[hostId] = manifest
  }
  return installed
}

function resetStoreDir(home) {
  const storeDir = join(home, '.config', 'pstack-orca')
  rmSync(storeDir, { recursive: true, force: true, maxRetries: 4 })
  return {
    storeDir,
    configPath: join(storeDir, EXPECTED_CONFIG_FILE),
    statePath: join(storeDir, EXPECTED_INSTALL_STATE_FILE),
  }
}

function withStoreRenameHook(storePaths, { crashAt = null } = {}, fn) {
  const targets = new Set(storePaths.map(toPosix))
  const origRename = fs.renameSync
  const renames = []
  let storeRenameCount = 0
  fs.renameSync = (from, to) => {
    const norm = toPosix(to)
    if (targets.has(norm)) {
      storeRenameCount += 1
      renames.push(norm)
      if (crashAt !== null && storeRenameCount === crashAt) {
        const err = new Error(`injected crash at store rename #${storeRenameCount}: ${norm}`)
        err.code = 'EIO'
        throw err
      }
    }
    return origRename(from, to)
  }
  syncBuiltinESMExports()
  try {
    return { result: fn(), renames }
  } finally {
    fs.renameSync = origRename
    syncBuiltinESMExports()
  }
}

function readJsonOrNull(filePath) {
  return existsSync(filePath) ? JSON.parse(readFileSync(filePath, 'utf8')) : null
}

function writeJson(filePath, value) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

function assertNoTempFiles(dir) {
  if (!existsSync(dir)) return
  const leftovers = readdirSync(dir).filter((name) => name.startsWith('.pstack-tmp-'))
  assert.deepEqual(leftovers, [], `leftover temp files in ${dir}: ${leftovers.join(', ')}`)
}

function assertStoreRenameOrder(renames, statePath, configPath, context) {
  const stateIdx = renames.indexOf(toPosix(statePath))
  const configIdx = renames.indexOf(toPosix(configPath))
  if (stateIdx !== -1 && configIdx !== -1) {
    assert.ok(stateIdx < configIdx, `${context}: expected install-state.json before config.json (${renames.join(' -> ')})`)
  }
}

function assertSplitConfigSchema(config, expectedRouting, context) {
  assert.deepEqual(Object.keys(config), ['version', 'routing'], context)
  assert.equal(config.version, 1, context)
  assert.deepEqual(config.routing, expectedRouting, context)
}

function assertHostFilesMatchDisk(hostIds, home, context) {
  for (const hostId of hostIds) {
    const { manifest: expectedHost, contents } = buildExpectedHostBundle(hostId, home)
    for (const [targetPath, expectedDigest] of Object.entries(expectedHost.files)) {
      assert.equal(existsSync(targetPath), true, `${context} ${targetPath} missing on disk`)
      const diskBytes = readFileSync(targetPath)
      assert.equal(sha256(diskBytes), expectedDigest, `${context} ${targetPath} disk sha256`)
      assert.equal(Buffer.compare(diskBytes, contents.get(targetPath)), 0, `${context} ${targetPath} disk bytes`)
    }
  }
}

function assertHostFilesAbsent(hostId, home, context) {
  const { manifest } = buildExpectedHostBundle(hostId, home)
  for (const targetPath of Object.keys(manifest.files)) {
    assert.equal(existsSync(targetPath), false, `${context} ${targetPath} still exists on disk`)
  }
}

function assertSentinelUnchanged(filePath, expectedBytes, expectedDigest, context) {
  assert.equal(existsSync(filePath), true, `${context} deleted sentinel`)
  const diskBytes = readFileSync(filePath)
  assert.equal(sha256(diskBytes), expectedDigest, `${context} sentinel sha256`)
  assert.equal(Buffer.compare(diskBytes, expectedBytes), 0, `${context} sentinel bytes`)
}

function assertSyncedStateMatchesDisk(state, expectedPluginVersion, hostIds, home, context) {
  assert.ok(state && typeof state === 'object', `${context} missing install-state.json`)
  assert.deepEqual(Object.keys(state), ['version', 'pluginVersion', 'installed'], context)
  assert.equal(state.version, 1, context)
  assert.equal(state.pluginVersion, expectedPluginVersion, context)
  assert.deepEqual(Object.keys(state.installed).sort(), [...hostIds].sort(), context)
  for (const hostId of hostIds) {
    const actualHost = state.installed[hostId]
    const { manifest: expectedHost } = buildExpectedHostBundle(hostId, home)
    assert.equal(actualHost.skillsDir, expectedHost.skillsDir, `${context} ${hostId}.skillsDir`)
    assert.equal(actualHost.agentsDir, expectedHost.agentsDir, `${context} ${hostId}.agentsDir`)
    const expectedKeys = Object.keys(expectedHost.files).sort()
    assert.deepEqual(Object.keys(actualHost.files).sort(), expectedKeys, `${context} ${hostId}.files keys`)
    for (const [targetPath, expectedDigest] of Object.entries(expectedHost.files)) {
      const actualDigest = actualHost.files[targetPath]
      assert.match(actualDigest, /^[0-9a-f]{64}$/, `${context} ${targetPath} digest format`)
      assert.equal(actualDigest, expectedDigest, `${context} ${targetPath} expected sha256`)
    }
  }
  assertHostFilesMatchDisk(hostIds, home, context)
}

function checkFreshEmptyHomeSyncs(root) {
  const hosts = EXPECTED_FIRST_CLASS_HOSTS
  const ctx = `fresh-sync(${hosts.join('+')})`
  const home = join(root, 'fresh-all-hosts')
  mkdirSync(home, { recursive: true })
  const storeDir = join(home, '.config', 'pstack-orca')
  const configPath = join(storeDir, EXPECTED_CONFIG_FILE)
  const statePath = join(storeDir, EXPECTED_INSTALL_STATE_FILE)

  const { result, renames } = withStoreRenameHook([statePath, configPath], {}, () => syncHosts({ home, hosts }))
  assert.equal(result.ok, true, `${ctx}: ${result.message}`)
  assert.deepEqual(result.skipped, [], ctx)
  assert.deepEqual(result.synced, hosts, ctx)
  assert.ok(result.writtenFiles > 0, `${ctx} wrote no files`)
  assertNoTempFiles(storeDir)
  assertStoreRenameOrder(renames, statePath, configPath, ctx)
  assertSplitConfigSchema(readJsonOrNull(configPath), {}, ctx)
  assertSyncedStateMatchesDisk(readJsonOrNull(statePath), PLUGIN_VERSION, hosts, home, ctx)

  const preStatusConfigBytes = readFileSync(configPath, 'utf8')
  const preStatusStateBytes = readFileSync(statePath, 'utf8')

  const st = statusReport({ home })
  assert.equal(st.ok, true, `${ctx} status`)
  assertNoTempFiles(storeDir)
  assert.equal(readFileSync(configPath, 'utf8'), preStatusConfigBytes, `${ctx} status mutated config`)
  assert.equal(readFileSync(statePath, 'utf8'), preStatusStateBytes, `${ctx} status mutated state`)
  assertSplitConfigSchema(readJsonOrNull(configPath), {}, `${ctx} status`)
  assertSyncedStateMatchesDisk(readJsonOrNull(statePath), PLUGIN_VERSION, hosts, home, `${ctx} status`)
  for (const hostId of EXPECTED_FIRST_CLASS_HOSTS) {
    const entry = st.firstClassHosts.find((h) => h.id === hostId)
    const dirs = expectedHostDirs(hostId, home)
    assert.equal(entry.skillsDir, toPosix(dirs.skillsDir), `${ctx} status ${hostId}.skillsDir`)
    assert.equal(entry.agentsDir, toPosix(dirs.agentsDir), `${ctx} status ${hostId}.agentsDir`)
    assert.equal(entry.installed, true, `${ctx} status ${hostId}.installed`)
    const expectedCount = Object.keys(buildExpectedHostBundle(hostId, home).manifest.files).length
    assert.equal(entry.fileCount, expectedCount, `${ctx} status ${hostId}.fileCount`)
  }
  return hosts.length
}

function checkTwoHostNormalSaveAndRemove(root) {
  const ctx = 'two-host-normal-save-remove'
  const home = join(root, ctx)
  mkdirSync(home, { recursive: true })
  const storeDir = join(home, '.config', 'pstack-orca')
  const configPath = join(storeDir, EXPECTED_CONFIG_FILE)
  const statePath = join(storeDir, EXPECTED_INSTALL_STATE_FILE)

  const synced = syncHosts({ home, hosts: ['codex', 'claude'] })
  assert.equal(synced.ok, true, `${ctx} sync`)
  assertNoTempFiles(storeDir)
  assertSplitConfigSchema(readJsonOrNull(configPath), {}, `${ctx} sync`)
  assertSyncedStateMatchesDisk(readJsonOrNull(statePath), PLUGIN_VERSION, ['codex', 'claude'], home, `${ctx} sync`)

  const saved = saveRouting({ home, routing: R2 })
  assert.equal(saved.ok, true, `${ctx} saveRouting`)
  assertNoTempFiles(storeDir)
  assertSplitConfigSchema(readJsonOrNull(configPath), R2, `${ctx} saveRouting`)
  assertSyncedStateMatchesDisk(readJsonOrNull(statePath), PLUGIN_VERSION, ['codex', 'claude'], home, `${ctx} saveRouting`)

  const removed = removeHosts({ home, hosts: ['codex'] })
  assert.equal(removed.ok, true, `${ctx} remove`)
  assertNoTempFiles(storeDir)
  assertSplitConfigSchema(readJsonOrNull(configPath), R2, `${ctx} remove`)
  assertSyncedStateMatchesDisk(readJsonOrNull(statePath), PLUGIN_VERSION, ['claude'], home, `${ctx} remove`)
  assertHostFilesAbsent('codex', home, `${ctx} remove`)
  return 1
}

function checkDualFileStateMatrix(root, sharedHome, codexInstalled) {
  const configModes = ['absent', 'slim_empty', 'slim_r1', 'legacy_empty', 'legacy_codex', 'legacy_3field_codex']
  const stateModes = ['absent', 'empty', 'codex']
  const ops = ['status', 'saveRouting', 'sync', 'remove', 'autoResync']
  let checks = 0

  for (const cfgMode of configModes) {
    for (const stMode of stateModes) {
      for (const op of ops) {
        checks += 1
        const ctx = `dual-matrix(${cfgMode}, ${stMode}, ${op})`
        const effectiveCodex =
          stMode === 'codex' || (stMode === 'absent' && (cfgMode === 'legacy_codex' || cfgMode === 'legacy_3field_codex'))
        const usesIsolatedRemove = op === 'remove'
        const home = usesIsolatedRemove ? join(root, `m-${checks}`) : sharedHome
        const installedCodex = !usesIsolatedRemove
          ? codexInstalled
          : effectiveCodex
            ? materializeExpectedHome(home, ['codex'])
            : { codex: buildExpectedHostBundle('codex', home).manifest }
        const { storeDir, configPath, statePath } = resetStoreDir(home)

        if (cfgMode === 'slim_empty') writeJson(configPath, { version: 1, routing: {} })
        else if (cfgMode === 'slim_r1') writeJson(configPath, { version: 1, routing: R1 })
        else if (cfgMode === 'legacy_empty') writeJson(configPath, { version: 1, pluginVersion: LEGACY_PLUGIN_VERSION, routing: R1, installed: {} })
        else if (cfgMode === 'legacy_codex') writeJson(configPath, { version: 1, pluginVersion: LEGACY_PLUGIN_VERSION, routing: R1, installed: installedCodex })
        else if (cfgMode === 'legacy_3field_codex') writeJson(configPath, { version: 1, pluginVersion: LEGACY_PLUGIN_VERSION, routing: LEGACY_R3, installed: installedCodex })

        if (stMode === 'empty') writeJson(statePath, { version: 1, pluginVersion: PLUGIN_VERSION, installed: {} })
        else if (stMode === 'codex') writeJson(statePath, { version: 1, pluginVersion: PLUGIN_VERSION, installed: installedCodex })

        const preConfigBytes = existsSync(configPath) ? readFileSync(configPath, 'utf8') : null
        const preStateBytes = existsSync(statePath) ? readFileSync(statePath, 'utf8') : null

        const hasStore = cfgMode !== 'absent' || stMode !== 'absent'
        const hasLegacyState = cfgMode === 'legacy_empty' || cfgMode === 'legacy_codex' || cfgMode === 'legacy_3field_codex'
        const migratedLegacyRouting = cfgMode === 'legacy_3field_codex'
        const effectiveRouting =
          cfgMode === 'slim_r1' || cfgMode === 'legacy_empty' || cfgMode === 'legacy_codex'
            ? R1
            : cfgMode === 'legacy_3field_codex'
              ? CONVERTED_R3
              : {}
        const effectiveHosts = effectiveCodex ? ['codex'] : []
        const effectivePluginVersion = stMode !== 'absent' ? PLUGIN_VERSION : (hasLegacyState ? LEGACY_PLUGIN_VERSION : PLUGIN_VERSION)

        const { result, renames } = withStoreRenameHook([statePath, configPath], {}, () => {
          if (op === 'status') return statusReport({ home })
          if (op === 'saveRouting') return saveRouting({ home, routing: R2 })
          if (op === 'sync') return syncHosts({ home, hosts: ['codex'] })
          if (op === 'remove') return removeHosts({ home, hosts: ['codex'] })
          return autoResyncIfNeeded({ home })
        })

        assertNoTempFiles(storeDir)
        assertStoreRenameOrder(renames, statePath, configPath, ctx)

        if (op === 'status') {
          assert.equal(result.ok, true, ctx)
          assert.deepEqual(renames, [], ctx)
          assert.equal(existsSync(configPath) ? readFileSync(configPath, 'utf8') : null, preConfigBytes, ctx)
          assert.equal(existsSync(statePath) ? readFileSync(statePath, 'utf8') : null, preStateBytes, ctx)
          assert.deepEqual(result.routing, effectiveRouting, ctx)
          const codexHost = result.firstClassHosts.find((h) => h.id === 'codex')
          assert.equal(codexHost.installed, effectiveCodex, ctx)
          assert.equal(codexHost.fileCount, effectiveCodex ? Object.keys(installedCodex.codex.files).length : 0, ctx)
          assertHostFilesMatchDisk(effectiveHosts, home, ctx)
          continue
        }

        if (op === 'saveRouting') {
          assert.equal(result.ok, true, ctx)
          assert.deepEqual(result.routing, R2, ctx)
          assertSplitConfigSchema(readJsonOrNull(configPath), R2, ctx)
          const expectWriteState = hasLegacyState && stMode === 'absent'
          if (expectWriteState || stMode !== 'absent') {
            assertSyncedStateMatchesDisk(readJsonOrNull(statePath), effectivePluginVersion, effectiveHosts, home, ctx)
          } else {
            assert.equal(existsSync(statePath), false, ctx)
          }
          continue
        }

        if (op === 'sync') {
          assert.equal(result.ok, true, ctx)
          assertSyncedStateMatchesDisk(readJsonOrNull(statePath), PLUGIN_VERSION, ['codex'], home, ctx)
          assertSplitConfigSchema(readJsonOrNull(configPath), effectiveRouting, ctx)
          continue
        }

        if (op === 'remove') {
          if (!effectiveCodex) {
            assert.equal(result.ok, false, ctx)
            assert.equal(result.code, 'not_installed', ctx)
            assert.deepEqual(renames, [], ctx)
            assert.equal(existsSync(configPath) ? readFileSync(configPath, 'utf8') : null, preConfigBytes, ctx)
            assert.equal(existsSync(statePath) ? readFileSync(statePath, 'utf8') : null, preStateBytes, ctx)
          } else {
            assert.equal(result.ok, true, ctx)
            assertSyncedStateMatchesDisk(readJsonOrNull(statePath), effectivePluginVersion, [], home, ctx)
            assertHostFilesAbsent('codex', home, ctx)
            if (hasLegacyState || migratedLegacyRouting) {
              assertSplitConfigSchema(readJsonOrNull(configPath), effectiveRouting, ctx)
            } else if (cfgMode === 'absent') {
              assert.equal(existsSync(configPath), false, ctx)
            } else {
              assert.equal(readFileSync(configPath, 'utf8'), preConfigBytes, ctx)
              assertSplitConfigSchema(readJsonOrNull(configPath), effectiveRouting, ctx)
            }
          }
          continue
        }

        const expectConfigAfterAuto = cfgMode !== 'absent'
        const expectStateAfterAuto = stMode !== 'absent' || hasLegacyState
        const expectedPluginVersionAfterAuto =
          effectiveCodex && (hasLegacyState || migratedLegacyRouting) ? PLUGIN_VERSION : effectivePluginVersion

        assert.equal(result.ok, true, ctx)
        if (!hasStore) {
          assert.equal(result.reason, 'not_installed', ctx)
          assert.deepEqual(renames, [], ctx)
          assert.equal(existsSync(configPath), false, ctx)
          assert.equal(existsSync(statePath), false, ctx)
        } else if (!effectiveCodex) {
          assert.equal(result.reason, 'no_hosts', ctx)
          if (hasLegacyState) {
            assert.equal(result.migratedConfig, true, ctx)
            assertSplitConfigSchema(readJsonOrNull(configPath), effectiveRouting, ctx)
            assertSyncedStateMatchesDisk(readJsonOrNull(statePath), effectivePluginVersion, [], home, ctx)
          } else {
            assert.equal(result.migratedConfig, undefined, ctx)
            assert.deepEqual(renames, [], ctx)
            if (expectConfigAfterAuto) {
              assertSplitConfigSchema(readJsonOrNull(configPath), effectiveRouting, ctx)
            } else {
              assert.equal(existsSync(configPath), false, ctx)
            }
            if (stMode !== 'absent') {
              assertSyncedStateMatchesDisk(readJsonOrNull(statePath), PLUGIN_VERSION, [], home, ctx)
            } else {
              assert.equal(existsSync(statePath), false, ctx)
            }
          }
        } else if (hasLegacyState || migratedLegacyRouting) {
          assert.equal(result.autoResynced, true, ctx)
          assertSplitConfigSchema(readJsonOrNull(configPath), effectiveRouting, ctx)
          assertSyncedStateMatchesDisk(readJsonOrNull(statePath), PLUGIN_VERSION, ['codex'], home, ctx)
        } else {
          assert.equal(result.reason, 'up_to_date', ctx)
          assert.deepEqual(renames, [], ctx)
          if (expectConfigAfterAuto) {
            assertSplitConfigSchema(readJsonOrNull(configPath), effectiveRouting, ctx)
          } else {
            assert.equal(existsSync(configPath), false, ctx)
          }
          assertSyncedStateMatchesDisk(readJsonOrNull(statePath), PLUGIN_VERSION, ['codex'], home, ctx)
        }

        const second = withStoreRenameHook([statePath, configPath], {}, () => autoResyncIfNeeded({ home }))
        assert.equal(second.result.ok, true, `${ctx} idempotent`)
        assert.equal(second.result.synced, false, `${ctx} idempotent`)
        assert.equal(second.result.migratedConfig, undefined, `${ctx} idempotent`)
        assert.deepEqual(second.renames, [], `${ctx} idempotent`)
        assertNoTempFiles(storeDir)
        if (expectConfigAfterAuto) {
          assertSplitConfigSchema(readJsonOrNull(configPath), effectiveRouting, `${ctx} idempotent config`)
        } else {
          assert.equal(existsSync(configPath), false, `${ctx} idempotent config`)
        }
        if (expectStateAfterAuto) {
          assertSyncedStateMatchesDisk(
            readJsonOrNull(statePath),
            expectedPluginVersionAfterAuto,
            effectiveHosts,
            home,
            `${ctx} idempotent state`
          )
        } else {
          assert.equal(existsSync(statePath), false, `${ctx} idempotent state`)
        }
      }
    }
  }

  return checks
}

function checkCrashRecoveryGraph(root, sharedHome, sharedTwoInstalled, sharedOneInstalled) {
  const seeds = [
    { name: 'two_hosts', hosts: ['codex', 'claude'], sharedHome, sharedInstalled: sharedTwoInstalled },
    { name: 'one_host', hosts: ['codex'], sharedHome, sharedInstalled: sharedOneInstalled },
    { name: 'zero_hosts', hosts: [], sharedHome: null, sharedInstalled: {} },
  ]
  const ops = ['sync', 'remove', 'saveRouting', 'autoResync']
  let checks = 0

  for (const seed of seeds) {
    for (const op of ops) {
      if (op === 'remove' && seed.hosts.length === 0) continue
      for (const crashAt of [1, 2]) {
        checks += 1
        const ctx = `crash(${seed.name}, ${op}, rename#${crashAt})`
        let home
        let installed
        if (seed.hosts.length === 0) {
          home = join(root, `c-${checks}`)
          mkdirSync(home, { recursive: true })
          installed = {}
        } else if (op === 'remove') {
          home = join(root, `c-${checks}`)
          installed = materializeExpectedHome(home, seed.hosts)
        } else {
          home = seed.sharedHome
          installed = seed.sharedInstalled
        }
        const { storeDir, configPath, statePath } = resetStoreDir(home)
        const seedPluginVersion = op === 'saveRouting' || op === 'remove' || seed.hosts.length === 0
          ? LEGACY_PLUGIN_VERSION
          : PLUGIN_VERSION

        writeJson(configPath, {
          version: 1,
          pluginVersion: seedPluginVersion,
          routing: R1,
          installed,
        })
        const preConfigBytes = readFileSync(configPath, 'utf8')

        const { result: crashed, renames } = withStoreRenameHook([statePath, configPath], { crashAt }, () => {
          if (op === 'sync') return syncHosts({ home, hosts: ['codex'] })
          if (op === 'remove') return removeHosts({ home, hosts: ['codex'] })
          if (op === 'saveRouting') return saveRouting({ home, routing: R2 })
          return autoResyncIfNeeded({ home })
        })

        assert.equal(crashed.ok, false, ctx)
        assert.equal(crashed.code, 'io_error', ctx)
        assertNoTempFiles(storeDir)
        assert.equal(renames.length, crashAt, ctx)
        assert.equal(readFileSync(configPath, 'utf8'), preConfigBytes, `${ctx} configPath mutated on crash`)

        const expectedHostsAfterCrash =
          crashAt === 1
            ? seed.hosts
            : op === 'sync'
              ? [...new Set([...seed.hosts, 'codex'])]
              : op === 'remove'
                ? seed.hosts.filter((h) => h !== 'codex')
                : seed.hosts

        const expectedPluginVersionAtCrash2 =
          op === 'sync' || (op === 'autoResync' && seed.hosts.length > 0)
            ? PLUGIN_VERSION
            : seedPluginVersion

        const expectedFileCountAtCrash = (hostId) =>
          Object.keys(buildExpectedHostBundle(hostId, home).manifest.files).length

        const survivingDiskHosts = op === 'remove'
          ? seed.hosts.filter((h) => h !== 'codex')
          : op === 'sync'
            ? [...new Set([...seed.hosts, 'codex'])]
            : seed.hosts

        const assertPreRecoveryStoreAndDisk = (stage) => {
          assertNoTempFiles(storeDir)
          assert.equal(readFileSync(configPath, 'utf8'), preConfigBytes, `${ctx} ${stage} configPath mutated`)
          if (crashAt === 1) {
            assert.equal(existsSync(statePath), false, `${ctx} ${stage} statePath written despite rename#1 crash`)
            assertHostFilesMatchDisk(survivingDiskHosts, home, `${ctx} ${stage} disk`)
            if (op === 'remove') {
              assertHostFilesAbsent('codex', home, `${ctx} ${stage} removed host`)
            }
          } else {
            assertSyncedStateMatchesDisk(
              readJsonOrNull(statePath),
              expectedPluginVersionAtCrash2,
              expectedHostsAfterCrash,
              home,
              `${ctx} ${stage} state`
            )
            if (op === 'remove') {
              assertHostFilesAbsent('codex', home, `${ctx} ${stage} removed host`)
            }
          }
        }

        assertPreRecoveryStoreAndDisk('pre-recovery')

        const st = statusReport({ home })
        assert.equal(st.ok, true, `${ctx} status`)
        assertPreRecoveryStoreAndDisk('post-status')
        assert.deepEqual(st.routing, R1, `${ctx} status routing lost`)
        for (const hostId of EXPECTED_FIRST_CLASS_HOSTS) {
          const expected = expectedHostsAfterCrash.includes(hostId)
          const hostEntry = st.firstClassHosts.find((h) => h.id === hostId)
          const dirs = expectedHostDirs(hostId, home)
          assert.equal(hostEntry.skillsDir, toPosix(dirs.skillsDir), `${ctx} host ${hostId} skillsDir mismatch`)
          assert.equal(hostEntry.agentsDir, toPosix(dirs.agentsDir), `${ctx} host ${hostId} agentsDir mismatch`)
          assert.equal(hostEntry.installed, expected, `${ctx} host ${hostId} presence mismatch after crash`)
          assert.equal(
            hostEntry.fileCount,
            expected ? expectedFileCountAtCrash(hostId) : 0,
            `${ctx} host ${hostId} fileCount mismatch after crash`
          )
        }

        const recovery = withStoreRenameHook([statePath, configPath], {}, () => autoResyncIfNeeded({ home }))
        assert.equal(recovery.result.ok, true, `${ctx} autoResync recovery`)
        assertNoTempFiles(storeDir)
        assertStoreRenameOrder(recovery.renames, statePath, configPath, `${ctx} autoResync recovery`)

        const expectedPluginVersionAfterCrash =
          crashAt === 1 ? seedPluginVersion : expectedPluginVersionAtCrash2
        const expectedPostRecoveryPluginVersion =
          expectedHostsAfterCrash.length === 0 ? expectedPluginVersionAfterCrash : PLUGIN_VERSION

        assertSplitConfigSchema(readJsonOrNull(configPath), R1, `${ctx} post-recovery config`)
        assertSyncedStateMatchesDisk(
          readJsonOrNull(statePath),
          expectedPostRecoveryPluginVersion,
          expectedHostsAfterCrash,
          home,
          `${ctx} post-recovery state`
        )
        if (op === 'remove' && crashAt === 2) {
          assertHostFilesAbsent('codex', home, `${ctx} post-recovery removed host`)
        }

        const secondAuto = withStoreRenameHook([statePath, configPath], {}, () => autoResyncIfNeeded({ home }))
        assert.equal(secondAuto.result.ok, true, `${ctx} idempotent autoResync`)
        assert.equal(secondAuto.result.synced, false, `${ctx} idempotent autoResync`)
        assert.deepEqual(secondAuto.renames, [], `${ctx} idempotent autoResync`)
        assertNoTempFiles(storeDir)
        assertSplitConfigSchema(readJsonOrNull(configPath), R1, `${ctx} idempotent autoResync config`)
        assertSyncedStateMatchesDisk(
          readJsonOrNull(statePath),
          expectedPostRecoveryPluginVersion,
          expectedHostsAfterCrash,
          home,
          `${ctx} idempotent autoResync state`
        )
        if (op === 'remove' && crashAt === 2) {
          assertHostFilesAbsent('codex', home, `${ctx} idempotent autoResync removed host`)
        }

        const saved = saveRouting({ home, routing: R2 })
        assert.equal(saved.ok, true, `${ctx} post-recovery saveRouting`)
        assertNoTempFiles(storeDir)
        assertSplitConfigSchema(readJsonOrNull(configPath), R2, `${ctx} post-saveRouting config`)
        assertSyncedStateMatchesDisk(
          readJsonOrNull(statePath),
          expectedPostRecoveryPluginVersion,
          expectedHostsAfterCrash,
          home,
          `${ctx} post-saveRouting state`
        )
        if (op === 'remove' && crashAt === 2) {
          assertHostFilesAbsent('codex', home, `${ctx} post-saveRouting removed host`)
        }
      }
    }
  }

  return checks
}

function checkCorruptionAndSymlinkGuards(root) {
  const allOps = (home) => [
    ['status', () => statusReport({ home })],
    ['saveRouting', () => saveRouting({ home, routing: R2 })],
    ['sync', () => syncHosts({ home, hosts: ['codex'] })],
    ['remove', () => removeHosts({ home, hosts: ['codex'] })],
    ['autoResync', () => autoResyncIfNeeded({ home })],
  ]

  const malformedStates = [
    ['bad_json', '{not json'],
    ['empty', ''],
    ['array', '[]'],
    ['null', 'null'],
    ['string', '"text"'],
    ['wrong_version', JSON.stringify({ version: 2, pluginVersion: PLUGIN_VERSION, installed: {} })],
    ['bad_plugin_version', JSON.stringify({ version: 1, pluginVersion: 7, installed: {} })],
    ['missing_installed', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION })],
    ['installed_null', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: null })],
    ['installed_array', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: [] })],
    ['host_null', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: null } })],
    ['host_missing_files', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: {} } })],
    ['host_files_array', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: [] } } })],
    ['host_bad_skillsDir', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { skillsDir: 123, files: {} } } })],
    ['digest_number', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': 123 } } } })],
    ['digest_63_hex', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': 'a'.repeat(63) } } } })],
    ['digest_65_hex', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': 'a'.repeat(65) } } } })],
    ['digest_upper_hex', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': 'A'.repeat(64) } } } })],
    ['digest_non_hex', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': 'g'.repeat(64) } } } })],
  ]

  let checks = 0
  for (const [label, rawState] of malformedStates) {
    const home = join(root, `bad-state-${label}`)
    const installed = seedTinyInstalled(home, ['codex'])
    const storeDir = join(home, '.config', 'pstack-orca')
    const configPath = join(storeDir, EXPECTED_CONFIG_FILE)
    const statePath = join(storeDir, EXPECTED_INSTALL_STATE_FILE)
    writeJson(configPath, { version: 1, pluginVersion: PLUGIN_VERSION, routing: R1, installed })
    writeFileSync(statePath, rawState, 'utf8')
    const cfgBefore = readFileSync(configPath, 'utf8')
    const stBefore = readFileSync(statePath, 'utf8')

    const sentinelPath = Object.keys(installed.codex.files)[0]
    const sentinelBefore = Buffer.from('sentinel-codex\n')
    const sentinelDigest = sha256(sentinelBefore)
    assert.equal(installed.codex.files[sentinelPath], sentinelDigest, `malformed-state(${label}) sentinel fixture`)
    for (const [opName, runOp] of allOps(home)) {
      checks += 1
      const res = runOp()
      assert.equal(res.ok, false, `malformed-state(${label}, ${opName})`)
      assert.equal(res.code, 'invalid_config', `malformed-state(${label}, ${opName}): ${res.code}`)
      assertNoTempFiles(storeDir)
      assertSentinelUnchanged(sentinelPath, sentinelBefore, sentinelDigest, `malformed-state(${label}, ${opName})`)
      assert.equal(readFileSync(configPath, 'utf8'), cfgBefore, `malformed-state(${label}, ${opName}) mutated config`)
      assert.equal(readFileSync(statePath, 'utf8'), stBefore, `malformed-state(${label}, ${opName}) mutated state`)
    }
  }

  const malformedConfigs = [
    ['bad_json', '{not json', true],
    ['empty', '', true],
    ['array', '[]', true],
    ['null', 'null', true],
    ['string', '"text"', true],
    ['directory', null, true],
    ['legacy_installed_array', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, routing: {}, installed: [] }), false],
    ['legacy_bad_digest', JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, routing: {}, installed: { codex: { files: { '/a': 'a'.repeat(63) } } } }), false],
    ['legacy_bad_pluginVersion', JSON.stringify({ version: 1, pluginVersion: 99, routing: {}, installed: {} }), false],
  ]

  for (const [label, rawConfig, seedState] of malformedConfigs) {
    const home = join(root, `bad-cfg-${label}`)
    mkdirSync(join(home, '.config', 'pstack-orca'), { recursive: true })
    const configPath = join(home, '.config', 'pstack-orca', EXPECTED_CONFIG_FILE)
    const statePath = join(home, '.config', 'pstack-orca', EXPECTED_INSTALL_STATE_FILE)
    if (rawConfig === null) mkdirSync(configPath)
    else writeFileSync(configPath, rawConfig, 'utf8')
    if (seedState) writeJson(statePath, { version: 1, pluginVersion: PLUGIN_VERSION, installed: {} })
    const stBefore = seedState ? readFileSync(statePath, 'utf8') : null

    for (const [opName, runOp] of allOps(home)) {
      checks += 1
      const res = runOp()
      assert.equal(res.ok, false, `malformed-cfg(${label}, ${opName})`)
      assert.equal(res.code, 'invalid_config', `malformed-cfg(${label}, ${opName}): ${res.code}`)
      assertNoTempFiles(join(home, '.config', 'pstack-orca'))
      if (rawConfig !== null) assert.equal(readFileSync(configPath, 'utf8'), rawConfig, `malformed-cfg(${label}, ${opName}) mutated config`)
      assert.equal(existsSync(statePath) ? readFileSync(statePath, 'utf8') : null, stBefore, `malformed-cfg(${label}, ${opName}) mutated state`)
    }
  }

  const outside = join(root, 'outside-target')
  mkdirSync(outside, { recursive: true })
  const symlinkTargets = [
    {
      fileName: EXPECTED_CONFIG_FILE,
      targetFile: join(outside, 'target-config.json'),
      payload: `${JSON.stringify({ version: 1, routing: {} }, null, 2)}\n`,
    },
    {
      fileName: EXPECTED_INSTALL_STATE_FILE,
      targetFile: join(outside, 'target-install-state.json'),
      payload: `${JSON.stringify({
        version: 1,
        pluginVersion: PLUGIN_VERSION,
        installed: {
          codex: {
            skillsDir: '/outside/.agents/skills',
            agentsDir: '/outside/.codex/agents',
            files: { '/outside/.agents/skills/sentinel/SKILL.md': 'a'.repeat(64) },
          },
        },
      }, null, 2)}\n`,
    },
  ]

  for (const { fileName, targetFile, payload } of symlinkTargets) {
    writeFileSync(targetFile, payload, 'utf8')
    const home = join(root, `symlink-file-${fileName}`)
    const storeDir = join(home, '.config', 'pstack-orca')
    mkdirSync(storeDir, { recursive: true })
    linkFileOrJunction(targetFile, outside, join(storeDir, fileName))
    for (const [opName, runOp] of allOps(home)) {
      checks += 1
      const res = runOp()
      assert.equal(res.ok, false, `symlink-file(${fileName}, ${opName})`)
      assert.equal(res.code, 'invalid_config', `symlink-file(${fileName}, ${opName}): ${res.code}`)
      assert.equal(readFileSync(targetFile, 'utf8'), payload)
    }
  }

  const dirHome = join(root, 'symlink-store-dir')
  const externalStore = join(root, 'external-store')
  mkdirSync(join(dirHome, '.config'), { recursive: true })
  mkdirSync(externalStore, { recursive: true })
  const dirInstalled = seedTinyInstalled(dirHome, ['codex'])
  const sentinelPath = Object.keys(dirInstalled.codex.files)[0]
  const sentinelBefore = Buffer.from('sentinel-codex\n')
  const sentinelDigest = sha256(sentinelBefore)
  assert.equal(dirInstalled.codex.files[sentinelPath], sentinelDigest, 'symlink-dir sentinel fixture')
  writeJson(join(externalStore, EXPECTED_CONFIG_FILE), { version: 1, pluginVersion: PLUGIN_VERSION, routing: R1, installed: dirInstalled })
  const extCfgBefore = readFileSync(join(externalStore, EXPECTED_CONFIG_FILE), 'utf8')
  linkDir(externalStore, join(dirHome, '.config', 'pstack-orca'))

  for (const [opName, runOp] of [
    ['saveRouting', () => saveRouting({ home: dirHome, routing: R2 })],
    ['sync', () => syncHosts({ home: dirHome, hosts: ['claude'] })],
    ['remove', () => removeHosts({ home: dirHome, hosts: ['codex'] })],
    ['autoResync', () => autoResyncIfNeeded({ home: dirHome })],
  ]) {
    checks += 1
    const res = runOp()
    assert.equal(res.ok, false, `symlink-dir(${opName})`)
    assert.equal(res.code, 'io_error', `symlink-dir(${opName}): ${res.code}`)
    assertNoTempFiles(externalStore)
    assert.equal(existsSync(join(dirHome, '.claude')), false, `symlink-dir(${opName}) wrote skills`)
    assertSentinelUnchanged(sentinelPath, sentinelBefore, sentinelDigest, `symlink-dir(${opName})`)
    assert.equal(existsSync(join(externalStore, EXPECTED_INSTALL_STATE_FILE)), false, `symlink-dir(${opName}) wrote state`)
    assert.equal(readFileSync(join(externalStore, EXPECTED_CONFIG_FILE), 'utf8'), extCfgBefore)
  }

  const dotConfigHome = join(root, 'symlink-dotconfig')
  const dotConfigTarget = join(root, 'dotconfig-target')
  mkdirSync(dotConfigHome, { recursive: true })
  mkdirSync(dotConfigTarget, { recursive: true })
  linkDir(dotConfigTarget, join(dotConfigHome, '.config'))
  for (const fileName of [EXPECTED_CONFIG_FILE, EXPECTED_INSTALL_STATE_FILE]) {
    checks += 1
    assert.throws(() => openConfigFile(fileName, { home: dotConfigHome }).write({ version: 1 }), /through symlink/)
    assert.throws(() => openConfigFile(fileName, { home: dotConfigHome }).assertWritable(), /through symlink/)
  }
  assert.deepEqual(readdirSync(dotConfigTarget), [])

  const xdgEnvKeys = ['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME']
  const savedEnv = Object.fromEntries(xdgEnvKeys.map((k) => [k, process.env[k]]))
  try {
    const xdgHome = join(root, 'xdg-home')
    const xdgReal = join(root, 'xdg-real')
    const xdgLink = join(root, 'xdg-link')
    const xdgNested = join(root, 'xdg-nested')
    const explicitHome = join(root, 'explicit-home')
    for (const d of [xdgHome, xdgReal, xdgNested, explicitHome]) mkdirSync(d, { recursive: true })
    linkDir(xdgReal, xdgLink)
    linkDir(outside, join(xdgNested, 'pstack-orca'))

    process.env.HOME = xdgHome
    process.env.USERPROFILE = xdgHome
    process.env.XDG_CONFIG_HOME = xdgLink
    checks += 1
    openConfigFile(EXPECTED_CONFIG_FILE).write({ version: 1, routing: R1 })
    assert.deepEqual(readJsonOrNull(join(xdgReal, 'pstack-orca', EXPECTED_CONFIG_FILE)), { version: 1, routing: R1 })
    assert.equal(existsSync(join(xdgHome, '.config', 'pstack-orca', EXPECTED_CONFIG_FILE)), false)
    assert.deepEqual(openConfigFile(EXPECTED_CONFIG_FILE).read(), { ok: true, value: { version: 1, routing: R1 } })

    checks += 1
    assert.equal(saveRouting({ home: explicitHome, routing: R2 }).ok, true)
    assertNoTempFiles(join(explicitHome, '.config', 'pstack-orca'))
    assert.deepEqual(readJsonOrNull(join(explicitHome, '.config', 'pstack-orca', EXPECTED_CONFIG_FILE)), { version: 1, routing: R2 })
    assert.equal(existsSync(join(explicitHome, '.config', 'pstack-orca', EXPECTED_INSTALL_STATE_FILE)), false)
    assert.deepEqual(readJsonOrNull(join(xdgReal, 'pstack-orca', EXPECTED_CONFIG_FILE)), { version: 1, routing: R1 })
    assert.deepEqual(openConfigFile(EXPECTED_CONFIG_FILE).read().value.routing, R1)

    process.env.XDG_CONFIG_HOME = xdgNested
    for (const fileName of [EXPECTED_CONFIG_FILE, EXPECTED_INSTALL_STATE_FILE]) {
      checks += 1
      assert.throws(() => openConfigFile(fileName).write({}), /through symlink/)
      assert.throws(() => openConfigFile(fileName).assertWritable(), /through symlink/)
    }
  } finally {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }

  return checks
}

function checkRoutingValidationMatrix() {
  let checks = 0

  for (const role of EXPECTED_SINGLE_ROLES) {
    const variants = [
      [{ agent: 'codex' }, { agent: 'codex' }],
      [{ agent: 'codex', model: undefined, effort: undefined }, { agent: 'codex' }],
      [[{ agent: 'codex', model: 'gpt-5.4', effort: undefined }], { agent: 'codex', model: 'gpt-5.4' }],
      [
        [{ agent: 'codex', model: 'gpt-5.4', effort: 'high' }, { agent: 'claude' }],
        [{ agent: 'codex', model: 'gpt-5.4', effort: 'high' }, { agent: 'claude' }],
      ],
    ]
    for (const [inputVal, expected] of variants) {
      checks += 1
      const res = validateRouting({ [role]: inputVal })
      assert.equal(res.ok, true, `single(${role})`)
      assert.deepEqual(res.routing, { [role]: expected }, `single(${role})`)
      assert.deepEqual(validateRouting(res.routing), res, `single-idempotent(${role})`)
    }
  }

  const reviewerValid = [
    [[{ agent: 'codex' }], [{ agent: 'codex' }], [[{ agent: 'codex' }]]],
    [[[{ agent: 'codex', model: undefined }]], [{ agent: 'codex' }], [[{ agent: 'codex' }]]],
    [
      [{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus', effort: 'high' }]],
      [{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus', effort: 'high' }]],
      [[{ agent: 'codex' }], [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus', effort: 'high' }]],
    ],
  ]
  for (const [inputVal, expected, expectedSlots] of reviewerValid) {
    checks += 1
    const res = validateRouting({ reviewers: inputVal })
    assert.equal(res.ok, true)
    assert.deepEqual(res.routing, { reviewers: expected })
    assert.deepEqual(validateRouting(res.routing), res)
    assert.deepEqual(reviewerSlots(res.routing.reviewers), expectedSlots)
  }

  for (const worker of ['current', 'codex']) {
    for (const reviewers of [[], ['claude'], ['claude', 'claude', 'omp']]) {
      for (const judge of ['auto', 'antigravity']) {
        checks += 1
        const res = validateRouting({ worker, reviewers, judge })
        assert.equal(res.ok, true)
        const expected = {}
        if (worker !== 'current') {
          for (const r of EXPECTED_SINGLE_ROLES) expected[r] = { agent: worker }
        }
        if (reviewers.length > 0) {
          expected.reviewers = [...new Set(reviewers)].map((agent) => ({ agent }))
        }
        if (judge !== 'auto') expected.judge = [{ agent: judge }]
        assert.deepEqual(res.routing, expected)
        assert.deepEqual(validateRouting(res.routing), res)
        assert.equal(typeof formatRoutingSummary(res.routing), 'string')
      }
    }
  }

  const emptyKeyPayloads = [
    '{"":1}',
    '{"":1,"code":{"agent":"codex"}}',
    '{"":1,"worker":"codex"}',
    '{"":1,"__proto__":{}}',
    '{"":1,"constructor":{}}',
    '{"code":{"":1,"agent":"codex"}}',
    '{"code":{"":1,"__proto__":{},"agent":"codex"}}',
    '{"code":[{"agent":"codex"},{"":1,"agent":"claude"}]}',
    '{"reviewers":[{"":1,"agent":"codex"}]}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":1,"agent":"claude"}]]}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":1,"constructor":{},"agent":"claude"}]]}',
    '{"judge":[{"":1,"agent":"codex"}]}',
    '{"judge":[{"":1,"__proto__":{},"agent":"codex"}]}',
  ]
  for (const raw of emptyKeyPayloads) {
    checks += 1
    const res = validateRouting(JSON.parse(raw))
    assert.equal(res.ok, false, `empty-key(${raw})`)
    assert.equal(res.code, 'invalid_config', `empty-key(${raw})`)
  }

  const protoBase = deepFreeze({
    worker: 'codex',
    agent: 'codex',
    model: 'gpt-5.4',
    effort: 'high',
    reviewers: ['claude'],
    judge: 'codex',
  })
  const protoTop = Object.create(protoBase)
  checks += 1
  assert.deepEqual(validateRouting(protoTop), { ok: true, routing: {} })

  const protoSeat = Object.create(protoBase)
  for (const candidate of [
    ...EXPECTED_SINGLE_ROLES.flatMap((role) => [
      { [role]: protoSeat },
      { [role]: [{ agent: 'claude' }, protoSeat] },
    ]),
    { reviewers: [protoSeat] },
    { reviewers: [[{ agent: 'claude' }, protoSeat]] },
    { judge: [protoSeat] },
  ]) {
    checks += 1
    const res = validateRouting(candidate)
    assert.equal(res.ok, false, 'prototype-inherited seat must fail')
    assert.equal(res.code, 'invalid_config')
  }

  const protoOwnAgent = Object.assign(Object.create(deepFreeze({ model: 'gpt-5.4', effort: 'high' })), { agent: 'codex' })
  for (const role of EXPECTED_SINGLE_ROLES) {
    checks += 1
    assert.deepEqual(validateRouting({ [role]: protoOwnAgent }), { ok: true, routing: { [role]: { agent: 'codex' } } })
  }

  const protoLegacy = Object.assign(Object.create(deepFreeze({ reviewers: ['claude'], judge: 'antigravity' })), { worker: 'current' })
  checks += 1
  assert.deepEqual(validateRouting(protoLegacy), { ok: true, routing: {} })

  const nonCoercibles = [
    { toString: 0 },
    { valueOf: 0, toString: null },
    Object.create(null),
    Symbol('bad'),
  ]
  for (const bad of nonCoercibles) {
    const cases = [
      { code: { agent: bad } },
      { code: { agent: 'codex', model: bad } },
      { code: { agent: 'codex', model: 'gpt-5.4', effort: bad } },
      { code: [{ agent: 'claude' }, { agent: bad }] },
      { reviewers: [{ agent: bad }] },
      { reviewers: [[{ agent: 'antigravity' }, { agent: bad }]] },
      { reviewers: [[{ agent: 'antigravity' }, { agent: 'claude', model: bad }]] },
      { reviewers: [[{ agent: 'antigravity' }, { agent: 'claude', model: 'opus', effort: bad }]] },
      { judge: [{ agent: bad }] },
      { worker: bad, reviewers: [], judge: 'auto' },
      { worker: 'current', reviewers: [bad], judge: 'auto' },
      { worker: 'current', reviewers: [], judge: bad },
    ]
    for (const candidate of cases) {
      checks += 1
      const res = validateRouting(candidate)
      assert.equal(res.ok, false)
      assert.equal(res.code, 'invalid_config')
      assert.equal(typeof res.message, 'string')
      assert.ok(res.message.length > 0)
    }
  }

  const invalidStructures = [
    null,
    [],
    'codex',
    { code: [] },
    { code: { agent: 'codex', effort: 'high' } },
    { code: { agent: 'codex', model: '' } },
    { code: { agent: 'codex', model: 'has space' } },
    { code: { agent: 'codex', model: 'x'.repeat(201) } },
    { code: { agent: 'Bad_ID' } },
    { code: { agent: '-codex' } },
    { code: { agent: 'codex-' } },
    { code: { agent: 'co--dex' } },
    { code: [[{ agent: 'codex' }]] },
    { reviewers: [] },
    { reviewers: [[]] },
    { reviewers: [[[{ agent: 'codex' }]]] },
    { reviewers: { agent: 'codex' } },
    { judge: [] },
    { judge: { agent: 'codex' } },
    { judge: [[{ agent: 'codex' }]] },
    { worker: 'current', code: { agent: 'codex' } },
    { worker: 'current', reviewers: 'claude' },
    { unknown: { agent: 'codex' } },
  ]
  for (const invalid of invalidStructures) {
    checks += 1
    const res = validateRouting(invalid)
    assert.equal(res.ok, false)
    assert.equal(res.code, 'invalid_config')
  }

  checks += 1
  assert.equal(CONFIG_FILE, EXPECTED_CONFIG_FILE)
  assert.equal(INSTALL_STATE_FILE, EXPECTED_INSTALL_STATE_FILE)
  assert.deepEqual(FIRST_CLASS_HOSTS, EXPECTED_FIRST_CLASS_HOSTS)
  assert.deepEqual(SINGLE_ROLES, EXPECTED_SINGLE_ROLES)
  assert.deepEqual(LIST_ROLES, EXPECTED_LIST_ROLES)
  assert.equal(validateRouting({ code: { agent: 'codex', model: 'x'.repeat(200) } }).ok, true)

  return checks
}

function subsets(items) {
  const out = []
  for (let mask = 0; mask < 1 << items.length; mask += 1) {
    out.push(items.filter((_, idx) => (mask & (1 << idx)) !== 0))
  }
  return out
}

function oracleReviewerPanel({ expectedSlots, installedAgents, blockedAgents, leadAgent }) {
  const installedSet = new Set(installedAgents)
  const blockedSet = new Set(blockedAgents)
  const autoSeats = EXPECTED_FIRST_CLASS_HOSTS
    .filter((agent) => agent !== leadAgent && installedSet.has(agent) && !blockedSet.has(agent))
    .map((agent) => ({ agent }))
  const autoQueried = EXPECTED_FIRST_CLASS_HOSTS
    .filter((agent) => agent !== leadAgent && installedSet.has(agent))
    .map((agent) => ({ agent }))

  if (expectedSlots.length === 0) {
    return {
      ok: autoSeats.length > 0,
      mode: 'auto',
      reason: autoSeats.length > 0 ? undefined : 'no_available_reviewers',
      seats: autoSeats,
      slots: [],
      fallbacks: [],
      skippedSlots: [],
      queried: autoQueried,
    }
  }

  const seats = []
  const slots = []
  const fallbacks = []
  const skippedSlots = []
  const queried = []

  for (let i = 0; i < expectedSlots.length; i += 1) {
    const chain = expectedSlots[i]
    let firstIdx = -1
    for (let j = 0; j < chain.length; j += 1) {
      const seat = chain[j]
      if (installedSet.has(seat.agent)) queried.push(seat)
      if (installedSet.has(seat.agent) && !blockedSet.has(seat.agent)) {
        firstIdx = j
        break
      }
    }
    if (firstIdx !== -1) {
      seats.push(chain[firstIdx])
      slots.push({ slot: i, selected: chain[firstIdx], skippedCount: firstIdx })
      if (firstIdx > 0) fallbacks.push(i)
    } else {
      slots.push({ slot: i, selected: null, skippedCount: chain.length })
      skippedSlots.push(i)
    }
  }

  if (seats.length > 0) {
    return { ok: true, mode: 'configured', reason: undefined, seats, slots, fallbacks, skippedSlots, queried }
  }
  return {
    ok: autoSeats.length > 0,
    mode: 'auto-fallback',
    reason: autoSeats.length > 0 ? undefined : 'no_available_reviewers',
    seats: autoSeats,
    slots,
    fallbacks,
    skippedSlots,
    queried: [...queried, ...autoQueried],
  }
}

function checkReviewerPanelStateMachine() {
  const topologies = deepFreeze([
    { name: 'auto', config: undefined, expectedSlots: [] },
    {
      name: 'flat2',
      config: [{ agent: 'codex' }, { agent: 'antigravity' }],
      expectedSlots: [[{ agent: 'codex' }], [{ agent: 'antigravity' }]],
    },
    {
      name: 'mixed',
      config: [{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: 'claude' }]],
      expectedSlots: [[{ agent: 'codex' }], [{ agent: 'antigravity' }, { agent: 'claude' }]],
    },
    {
      name: 'dual-chain',
      config: [
        [{ agent: 'codex', model: 'gpt-5.4' }, { agent: 'codex', model: 'gpt-5.5' }],
        [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus' }, { agent: 'codex' }],
      ],
      expectedSlots: [
        [{ agent: 'codex', model: 'gpt-5.4' }, { agent: 'codex', model: 'gpt-5.5' }],
        [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus' }, { agent: 'codex' }],
      ],
    },
  ])

  const allSubsets = deepFreeze(subsets(EXPECTED_FIRST_CLASS_HOSTS))
  const leads = deepFreeze([...EXPECTED_FIRST_CLASS_HOSTS, undefined])
  let checks = 0

  for (const topo of topologies) {
    assert.deepEqual(reviewerSlots(topo.config), topo.expectedSlots, `reviewerSlots(${topo.name})`)
    for (const installedAgents of allSubsets) {
      for (const blockedAgents of allSubsets) {
        const blockedSet = new Set(blockedAgents)
        for (const leadAgent of leads) {
          checks += 1
          const ctx = `reviewer-panel(${topo.name}, installed=[${installedAgents}], blocked=[${blockedAgents}], lead=${leadAgent ?? 'none'})`
          const expected = oracleReviewerPanel({
            expectedSlots: topo.expectedSlots,
            installedAgents,
            blockedAgents,
            leadAgent,
          })
          const queried = []
          const unavailable = (seat) => {
            queried.push(structuredClone(seat))
            return blockedSet.has(seat.agent) ? 'quota_exhausted' : null
          }
          const res = selectReviewerPanel({
            reviewersConfig: topo.config,
            installedAgents,
            unavailable,
            leadAgent,
          })

          assert.equal(res.ok, expected.ok, ctx)
          assert.equal(res.mode, expected.mode, ctx)
          assert.equal(res.reason, expected.reason, ctx)
          assert.deepEqual(res.seats, expected.seats, `${ctx} seats`)
          assert.equal(res.slots.length, expected.slots.length, ctx)
          for (let i = 0; i < expected.slots.length; i += 1) {
            assert.equal(res.slots[i].slot, expected.slots[i].slot, ctx)
            assert.deepEqual(res.slots[i].selected, expected.slots[i].selected, `${ctx} slot ${i} selected`)
            assert.equal(res.slots[i].skipped.length, expected.slots[i].skippedCount, `${ctx} slot ${i} skipped count`)
          }
          assert.deepEqual(res.fallbacks.map((f) => f.slot), expected.fallbacks, ctx)
          assert.deepEqual(res.skippedSlots.map((s) => s.slot), expected.skippedSlots, ctx)
          assert.deepEqual(queried, expected.queried, `${ctx} queried prefix`)
        }
      }
    }
  }

  const containerConfig = deepFreeze([{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: 'claude' }, { agent: 'codex' }]])
  const containerExpectedSlots = deepFreeze([[{ agent: 'codex' }], [{ agent: 'antigravity' }, { agent: 'claude' }, { agent: 'codex' }]])
  for (const blockedAgents of allSubsets) {
    const expected = oracleReviewerPanel({
      expectedSlots: containerExpectedSlots,
      installedAgents: EXPECTED_FIRST_CLASS_HOSTS,
      blockedAgents,
      leadAgent: 'claude',
    })
    const containers = [
      ['function', (seat) => (blockedAgents.includes(seat.agent) ? 'unavailable' : null)],
      ['Set', new Set(blockedAgents)],
      ['Map', new Map(blockedAgents.map((a) => [a, 'unavailable']))],
      ['Array', [...blockedAgents]],
      ['Object', Object.fromEntries(blockedAgents.map((a) => [a, 'unavailable']))],
    ]
    for (const [kind, container] of containers) {
      checks += 1
      const ctx = `reviewer-container(${kind}, blocked=[${blockedAgents}])`
      const current = selectReviewerPanel({
        reviewersConfig: containerConfig,
        installedAgents: EXPECTED_FIRST_CLASS_HOSTS,
        unavailable: container,
        leadAgent: 'claude',
      })
      assert.equal(current.ok, expected.ok, ctx)
      assert.equal(current.mode, expected.mode, ctx)
      assert.equal(current.reason, expected.reason, ctx)
      assert.deepEqual(current.seats, expected.seats, ctx)
      assert.deepEqual(current.fallbacks.map((f) => f.slot), expected.fallbacks, ctx)
      assert.deepEqual(current.skippedSlots.map((s) => s.slot), expected.skippedSlots, ctx)
    }
  }

  const sameCliChain = deepFreeze([[{ agent: 'codex', model: 'gpt-5.4' }, { agent: 'codex', model: 'gpt-5.5' }]])
  checks += 1
  const modelFallback = selectReviewerPanel({
    reviewersConfig: sameCliChain,
    installedAgents: ['codex'],
    unavailable: (seat) => (seat.model === 'gpt-5.4' ? 'model_unavailable' : null),
  })
  assert.equal(modelFallback.ok, true)
  assert.deepEqual(modelFallback.seats, [{ agent: 'codex', model: 'gpt-5.5' }])
  assert.equal(modelFallback.fallbacks.length, 1)

  for (const name of ['constructor', 'toString', 'valueOf', 'hasOwnProperty']) {
    checks += 1
    const unblocked = selectReviewerPanel({
      reviewersConfig: [[{ agent: name }, { agent: 'claude' }]],
      installedAgents: [name, 'claude'],
      unavailable: {},
    })
    assert.equal(unblocked.ok, true)
    assert.deepEqual(unblocked.seats, [{ agent: name }])
    assert.deepEqual(unblocked.fallbacks, [])

    checks += 1
    const ownBlocked = selectReviewerPanel({
      reviewersConfig: [[{ agent: name }, { agent: 'claude' }]],
      installedAgents: [name, 'claude'],
      unavailable: { [name]: 'quota_exhausted' },
    })
    assert.equal(ownBlocked.ok, true)
    assert.deepEqual(ownBlocked.seats, [{ agent: 'claude' }])
    assert.equal(ownBlocked.fallbacks.length, 1)
  }

  for (const badSeat of [null, {}, { agent: { toString: 0 } }]) {
    checks += 1
    const recovered = selectReviewerPanel({
      reviewersConfig: [[badSeat, { agent: 'claude' }]],
      installedAgents: ['claude'],
    })
    assert.equal(recovered.ok, true)
    assert.deepEqual(recovered.seats, [{ agent: 'claude' }])
    assert.equal(recovered.fallbacks[0].skipped[0].reason, 'invalid_seat')
  }

  return checks
}

const ORACLE_MODEL_VENDORS = deepFreeze(Object.assign(Object.create(null), {
  'claude-opus-5-5': 'anthropic',
  opus: 'anthropic',
  'gpt-5.6-luna': 'openai',
  'gemini-4-neon': 'google',
  'deepseek-r2': 'deepseek',
}))

function oracleModelVendor(modelId) {
  return typeof modelId === 'string' ? (ORACLE_MODEL_VENDORS[modelId.trim().toLowerCase()] ?? null) : null
}

function oracleCatalogVendor(catalog) {
  const models = Array.isArray(catalog?.models) ? catalog.models : []
  if (models.length === 0) return { ok: false, reason: 'empty_catalog', vendor: null }
  const vendors = models.map((m) => oracleModelVendor(m?.resolvedModel || m?.id))
  const unique = new Set(vendors)
  if (unique.size === 1 && !unique.has(null)) {
    return { ok: true, mode: 'single-vendor', vendor: vendors[0] }
  }
  if (catalog?.listingNamesConfiguredModel !== true) {
    return { ok: false, reason: 'unconfigured_listing', vendor: null }
  }
  const defaults = models.filter((m) => m?.isDefault === true)
  if (defaults.length === 0) return { ok: false, reason: 'no_default_model', vendor: null }
  if (defaults.length > 1) return { ok: false, reason: 'ambiguous_default_model', vendor: null }
  const vendor = oracleModelVendor(defaults[0]?.resolvedModel || defaults[0]?.id)
  return vendor
    ? { ok: true, mode: 'multi-vendor-default', vendor }
    : { ok: false, reason: 'unknown_vendor', vendor: null }
}

function oracleCrossVendorJudge({ leadVendor, judgeConfig, installedAgents, catalogs }) {
  if (typeof leadVendor !== 'string' || !leadVendor) {
    return { ok: false, reason: 'unknown_lead_vendor' }
  }
  const own = (obj, k) => (obj && typeof obj === 'object' && Object.hasOwn(obj, k) ? obj[k] : undefined)
  if (typeof judgeConfig === 'string' && judgeConfig !== 'auto') {
    const resolved = oracleCatalogVendor(own(catalogs, judgeConfig))
    if (!resolved.ok) return { ok: false, reason: resolved.reason }
    if (resolved.vendor === leadVendor) return { ok: false, reason: 'same_vendor' }
    return { ok: true, judge: judgeConfig, vendor: resolved.vendor, mode: resolved.mode }
  }

  const checkedDefault = new Set()
  if (Array.isArray(judgeConfig) && judgeConfig.length > 0) {
    for (const seat of judgeConfig) {
      const agent = own(seat, 'agent')
      if (typeof agent !== 'string') continue
      const model = own(seat, 'model')
      if (model !== undefined && typeof model !== 'string') continue
      if (model) {
        const cat = own(catalogs, agent)
        const entry = Array.isArray(cat?.models) ? cat.models.find((m) => m?.id === model) : undefined
        const vendor = oracleModelVendor(entry?.resolvedModel || model)
        if (!vendor || vendor === leadVendor) continue
        const effort = own(seat, 'effort')
        return {
          ok: true,
          judge: agent,
          model,
          ...(typeof effort === 'string' && effort ? { effort } : {}),
          vendor,
          mode: 'explicit-model',
        }
      }
      checkedDefault.add(agent)
      const resolved = oracleCatalogVendor(own(catalogs, agent))
      if (!resolved.ok || resolved.vendor === leadVendor) continue
      return { ok: true, judge: agent, vendor: resolved.vendor, mode: resolved.mode }
    }
  }

  const ordered = [
    ...EXPECTED_FIRST_CLASS_HOSTS.filter((id) => installedAgents.includes(id)),
    ...installedAgents.filter((id) => !EXPECTED_FIRST_CLASS_HOSTS.includes(id)),
  ]
  for (const agent of ordered) {
    if (typeof agent !== 'string' || checkedDefault.has(agent)) continue
    const resolved = oracleCatalogVendor(own(catalogs, agent))
    if (!resolved.ok || resolved.vendor === leadVendor) continue
    return { ok: true, judge: agent, vendor: resolved.vendor, mode: resolved.mode }
  }
  return { ok: false, reason: 'no_cross_vendor_judge' }
}

function checkCrossVendorJudgeStateMachine() {
  let checks = 0

  for (const emptyCat of [null, undefined, { models: [] }]) {
    checks += 1
    assert.deepEqual(resolveCatalogVendor(emptyCat), { ok: false, reason: 'empty_catalog', vendor: null })
  }

  const vendorSamples = [
    ['anthropic', 'claude-opus-5-5', 'opus'],
    ['openai', 'gpt-5.6-luna', 'o3-mini'],
    ['google', 'gemini-4-neon', 'google/custom'],
    ['xai', 'grok-4', 'x-ai/custom'],
    ['deepseek', 'deepseek-r2', 'deepseek/custom'],
  ]
  for (const [vendor, id1, id2] of vendorSamples) {
    assert.equal(inferModelVendor(id1), vendor)
    assert.equal(inferModelVendor(id2), vendor)
    for (const listingNamesConfiguredModel of [false, true]) {
      for (const defaults of [[false, false], [true, false], [true, true]]) {
        checks += 1
        const res = resolveCatalogVendor({
          listingNamesConfiguredModel,
          models: [
            { id: id1, isDefault: defaults[0] },
            { id: id2, isDefault: defaults[1] },
          ],
        })
        assert.deepEqual(res, { ok: true, mode: 'single-vendor', vendor })
      }
    }
  }

  for (const listingNamesConfiguredModel of [false, true]) {
    for (const defaultCount of [0, 1, 2]) {
      for (const knownDefault of [true, false]) {
        checks += 1
        const models = [
          { id: knownDefault ? 'gemini-4-neon' : 'mystery-local', isDefault: defaultCount >= 1 },
          { id: 'claude-opus-5-5', isDefault: defaultCount >= 2 },
        ]
        const res = resolveCatalogVendor({ listingNamesConfiguredModel, models })
        if (!listingNamesConfiguredModel) {
          assert.deepEqual(res, { ok: false, reason: 'unconfigured_listing', vendor: null })
        } else if (defaultCount === 0) {
          assert.deepEqual(res, { ok: false, reason: 'no_default_model', vendor: null })
        } else if (defaultCount === 2) {
          assert.deepEqual(res, { ok: false, reason: 'ambiguous_default_model', vendor: null })
        } else if (!knownDefault) {
          assert.deepEqual(res, { ok: false, reason: 'unknown_vendor', vendor: null })
        } else {
          assert.deepEqual(res, { ok: true, mode: 'multi-vendor-default', vendor: 'google' })
        }
      }
    }
  }

  const claudeCat = deepFreeze({
    agent: 'claude',
    listingNamesConfiguredModel: false,
    models: [
      { id: 'claude-opus-5-5', resolvedModel: 'claude-opus-5-5', isDefault: false },
      { id: 'opus', resolvedModel: 'claude-opus-5-5', isDefault: false },
    ],
  })
  const codexCat = deepFreeze({
    agent: 'codex',
    listingNamesConfiguredModel: true,
    models: [{ id: 'gpt-5.6-luna', isDefault: true }],
  })
  const ompCat = deepFreeze({
    agent: 'omp',
    listingNamesConfiguredModel: true,
    models: [{ id: 'deepseek-r2', isDefault: true }],
  })
  const agyVariants = deepFreeze({
    google_default: {
      agent: 'antigravity',
      listingNamesConfiguredModel: true,
      models: [
        { id: 'gemini-4-neon', isDefault: true },
        { id: 'claude-opus-5-5', isDefault: false },
        { id: 'alias-gem', resolvedModel: 'gemini-4-neon', isDefault: false },
      ],
    },
    anthropic_default: {
      agent: 'antigravity',
      listingNamesConfiguredModel: true,
      models: [
        { id: 'claude-opus-5-5', isDefault: true },
        { id: 'gemini-4-neon', isDefault: false },
        { id: 'alias-gem', resolvedModel: 'gemini-4-neon', isDefault: false },
      ],
    },
    unconfigured: {
      agent: 'antigravity',
      listingNamesConfiguredModel: false,
      models: [
        { id: 'gemini-4-neon', isDefault: true },
        { id: 'claude-opus-5-5', isDefault: false },
        { id: 'alias-gem', resolvedModel: 'gemini-4-neon', isDefault: false },
      ],
    },
    ambiguous: {
      agent: 'antigravity',
      listingNamesConfiguredModel: true,
      models: [
        { id: 'gemini-4-neon', isDefault: true },
        { id: 'claude-opus-5-5', isDefault: true },
      ],
    },
    empty: { agent: 'antigravity', listingNamesConfiguredModel: true, models: [] },
  })

  const judgeConfigs = deepFreeze([
    undefined,
    'auto',
    [],
    [
      { agent: 'antigravity', model: 'claude-opus-5-5' },
      { agent: 'antigravity', model: 'alias-gem', effort: 'xhigh' },
    ],
    [{ agent: 'antigravity', model: 'mystery-local' }, { agent: 'codex' }],
    [{ agent: 'claude' }, { agent: 'antigravity', model: 'claude-opus-5-5' }],
    'antigravity',
  ])

  const installedSubsets = deepFreeze(subsets(['claude', 'codex', 'antigravity', 'omp']))
  for (const leadVendor of ['anthropic', 'openai', 'google']) {
    for (const installedAgents of installedSubsets) {
      for (const [agyMode, agyCat] of Object.entries(agyVariants)) {
        const catalogs = deepFreeze({ claude: claudeCat, codex: codexCat, antigravity: agyCat, omp: ompCat })
        for (let cfgIdx = 0; cfgIdx < judgeConfigs.length; cfgIdx += 1) {
          const judgeConfig = judgeConfigs[cfgIdx]
          checks += 1
          const ctx = `cross-vendor-judge(lead=${leadVendor}, installed=[${installedAgents}], agy=${agyMode}, cfg#${cfgIdx})`
          const expected = oracleCrossVendorJudge({ leadVendor, judgeConfig, installedAgents, catalogs })
          const actual = selectCrossVendorJudge({
            leadVendor,
            judgeConfig,
            installedAgents,
            catalogs,
          })
          if (actual.ok) {
            assert.notEqual(actual.vendor, leadVendor, `${ctx} selected same-vendor judge ${actual.judge} (${actual.vendor})`)
            assert.ok(actual.vendor, ctx)
          }
          assert.equal(actual.ok, expected.ok, ctx)
          if (actual.ok) assert.deepEqual(actual, expected, ctx)
          else assert.equal(actual.reason, expected.reason, ctx)
        }
      }
    }
  }

  for (const badLead of [null, undefined, '']) {
    for (const judgeConfig of [undefined, 'auto', [{ agent: 'codex' }]]) {
      checks += 1
      const res = selectCrossVendorJudge({
        leadVendor: badLead,
        judgeConfig,
        installedAgents: ['codex'],
        catalogs: { codex: codexCat },
      })
      assert.equal(res.ok, false)
      assert.equal(res.reason, 'unknown_lead_vendor')
    }
  }

  for (const name of ['constructor', 'toString', 'valueOf', 'hasOwnProperty']) {
    checks += 1
    const miss = selectCrossVendorJudge({
      leadVendor: 'anthropic',
      judgeConfig: [{ agent: name }, { agent: 'codex' }],
      installedAgents: [name, 'codex'],
      catalogs: { codex: codexCat },
    })
    assert.equal(miss.ok, true)
    assert.equal(miss.judge, 'codex')
    assert.equal(miss.vendor, 'openai')

    checks += 1
    const hit = selectCrossVendorJudge({
      leadVendor: 'anthropic',
      judgeConfig: [{ agent: name }],
      installedAgents: [name],
      catalogs: { [name]: { agent: name, listingNamesConfiguredModel: true, models: [{ id: 'gpt-5.6-luna', isDefault: true }] } },
    })
    assert.equal(hit.ok, true)
    assert.equal(hit.judge, name)
    assert.equal(hit.vendor, 'openai')
  }

  for (const badSeat of [null, { agent: { toString: 0 } }, { agent: 'codex', model: { toString: 0 } }]) {
    checks += 1
    const res = selectCrossVendorJudge({
      leadVendor: 'anthropic',
      judgeConfig: [badSeat, { agent: 'codex' }],
      installedAgents: ['codex'],
      catalogs: { codex: codexCat },
    })
    assert.equal(res.ok, true)
    assert.equal(res.judge, 'codex')
    assert.equal(res.vendor, 'openai')
  }

  return checks
}

const counts = withTempRoot('pstack-verify-cfg-route-', (root) => {
  const routingValidation = checkRoutingValidationMatrix()
  const reviewerPanel = checkReviewerPanelStateMachine()
  const crossVendorJudge = checkCrossVendorJudgeStateMachine()
  const corruptionAndSymlink = checkCorruptionAndSymlinkGuards(root)
  const freshSyncs = checkFreshEmptyHomeSyncs(root)
  const twoHostNormal = checkTwoHostNormalSaveAndRemove(root)
  const sharedHome = join(root, 'shared-synced')
  const sharedTwoInstalled = materializeExpectedHome(sharedHome, ['codex', 'claude'])
  const sharedOneInstalled = { codex: sharedTwoInstalled.codex }
  const dualFileMatrix = checkDualFileStateMatrix(root, sharedHome, sharedOneInstalled) + freshSyncs + twoHostNormal
  const crashRecovery = checkCrashRecoveryGraph(root, sharedHome, sharedTwoInstalled, sharedOneInstalled)
  return {
    dualFileMatrix,
    crashRecovery,
    corruptionAndSymlink,
    routingValidation,
    reviewerPanel,
    crossVendorJudge,
  }
})

assert.deepEqual(counts, {
  dualFileMatrix: 94,
  crashRecovery: 22,
  corruptionAndSymlink: 160,
  routingValidation: 126,
  reviewerPanel: 1076,
  crossVendorJudge: 1745,
})

const total = Object.values(counts).reduce((sum, n) => sum + n, 0)
assert.equal(total, 3223)
console.log(
  `PASS ${total} config-store and routing state-machine checks ` +
  `(dual-file=${counts.dualFileMatrix}, crash=${counts.crashRecovery}, guards=${counts.corruptionAndSymlink}, ` +
  `validation=${counts.routingValidation}, reviewers=${counts.reviewerPanel}, judge=${counts.crossVendorJudge})`
)
