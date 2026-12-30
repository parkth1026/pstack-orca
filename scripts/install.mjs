#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readdirSync, readFileSync, rmdirSync, rmSync, unlinkSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LOCAL_SKILLS, TEAM_KIT_SKILLS } from '../bundle-sources.mjs'
import { CONFIG_FILE, INSTALL_STATE_FILE, openConfigFile } from './config-store.mjs'
import { DEFAULT_ROUTING, FIRST_CLASS_HOSTS, formatRoutingSummary, validateRouting } from './routing.mjs'
import { CASE_INSENSITIVE, foldPath, lstatOrNull, pathConflict, resolveHome, writeFileAtomic } from './user-files.mjs'

export { FIRST_CLASS_HOSTS }
export const LISTED_SKILLS = ['poteto-mode', 'interrogate', 'poteto-help', 'pstack-autopilot']
export const LEGACY_MARKERS = ['.parkth1026-pstack-orca.json', '.pstack-orca.json']
const ROLE_NAMES = ['poteto-agent', 'comment-sicko']
const KNOWN_AGENT_NAMES = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' }
const LEGACY_SCAN_ROOTS = [
  '.agents', '.codex', '.claude', '.gemini/antigravity-cli', '.gemini/config', '.omp/agent', '.zcode',
  '.continue', '.trae-cn', '.augment', '.codebuddy', '.kiro', '.openclaude',
]
const LEGACY_GATEWAY_DIR = 'pstack-orca'
const LEGACY_GATEWAY_TEMPLATES = [
  {
    prefix: [
      '---',
      'name: pstack-orca',
      'description: "In Orca, use the community pstack port when explicitly asked for pstack-orca. Accept an agent ID, a skill name and a goal."',
      'disable-model-invocation: true',
      '---',
      '',
      'Use this entry only in Orca. Determine your actual Orca agent ID. Stop if unknown or different from the requested ID.',
      'Use poteto-help when no skill was named, setup-pstack for setup, or poteto-mode for a coding goal.',
      'Use only lowercase agent and skill IDs with letters, digits and hyphens. Never put a goal into the command.',
    ],
    lineRe: /^Run node "(?:\/|[A-Za-z]:\/)[^"\r\n]+\/runtime\/check\.mjs" <actual-host> <skill-name> from the task directory\.$/,
    suffix: [
      'Stop on failure, a different host, a different gateway path or a different release.',
      "Read the returned adapter and then the returned path in full. Follow them for the user's goal.",
      'Check each nested skill and role separately. Never substitute a same-name skill or role from another installation.',
    ],
  },
  {
    prefix: [
      '---',
      'name: pstack-orca',
      'description: "Use the community pstack port when explicitly asked for pstack-orca."',
      'disable-model-invocation: true',
      '---',
      '',
      'Replace <skill-name> with the requested lowercase skill name using only letters, digits and hyphens. Use poteto-help for help, setup-pstack for setup or poteto-mode for a coding goal. Never include the goal in the command.',
    ],
    lineRe: /^From the task directory run `node "(?:\/|[A-Za-z]:\/)[^"$`\\\r\n]+\/entry\.mjs" <skill-name>` alone\. Stop on failure, mismatched entry or host, or authority other than execution\.$/,
    suffix: [
      'Read the returned adapter first, then the private instructions at the returned path in full. Do not reload an already imported source. Resolve links from that file.',
      'Check each nested skill and role separately with the same command and its own name (role:<name> for roles). Stop on a release change. Keep role checks separate from model selection. Never substitute another installation.',
    ],
  },
]
const MAX_DESCRIPTION = 1024

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TREE_DIR = join(REPO_ROOT, 'tree')
const PLUGIN_VERSION = JSON.parse(readFileSync(join(REPO_ROOT, 'orca-plugin.json'), 'utf8')).version

const toPosix = (p) => p.replaceAll('\\', '/')
const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const SHA256_HEX_RE = /^[0-9a-f]{64}$/

export function hostPaths(hostId, home) {
  const root = resolveHome(home)
  if (hostId === 'codex') {
    return { skillsDir: join(root, '.agents', 'skills'), agentsDir: join(root, '.codex', 'agents') }
  }
  if (hostId === 'antigravity') {
    return { skillsDir: join(root, '.agents', 'skills'), agentsDir: join(root, '.gemini', 'config', 'agents') }
  }
  if (hostId === 'claude') {
    return { skillsDir: join(root, '.claude', 'skills'), agentsDir: join(root, '.claude', 'agents'), grokNotice: true }
  }
  throw new Error(`Unknown first-class host: ${hostId}`)
}

export function sameEntry(pathA, pathB, { caseInsensitive = CASE_INSENSITIVE } = {}) {
  const a = lstatOrNull(pathA)
  const b = lstatOrNull(pathB)
  if (a && b) {
    const sa = lstatSync(pathA, { bigint: true })
    const sb = lstatSync(pathB, { bigint: true })
    if (sa.ino !== 0n && sb.ino !== 0n) {
      return sa.dev === sb.dev && sa.ino === sb.ino
    }
  }
  return foldPath(pathA, caseInsensitive) === foldPath(pathB, caseInsensitive)
}

export function findExistingCaseAlias(filePath, { stopRoot, caseInsensitive = CASE_INSENSITIVE } = {}) {
  if (!caseInsensitive) return lstatOrNull(filePath) ? filePath : null
  const target = resolve(filePath)
  const root = stopRoot ? resolve(stopRoot) : dirname(target)
  const rel = relative(root, target)
  if (rel.startsWith('..') || isAbsolute(rel)) return lstatOrNull(target) ? target : null
  let cur = root
  for (const part of rel.split(sep).filter(Boolean)) {
    const st = lstatOrNull(cur)
    if (!st || !st.isDirectory()) return null
    const match = readdirSync(cur).find((name) => name.toLowerCase() === part.toLowerCase())
    if (!match) return null
    cur = join(cur, match)
  }
  return cur
}

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function validateInstalledMap(installed, fileName) {
  const invalid = (message) => ({ ok: false, code: 'invalid_config', message: `Malformed ${fileName}: ${message}` })
  if (!isPlainObject(installed)) return invalid('installed must be a JSON object')
  for (const [hostId, entry] of Object.entries(installed)) {
    if (!isPlainObject(entry)) return invalid(`installed.${hostId} must be a JSON object`)
    if (entry.skillsDir !== undefined && typeof entry.skillsDir !== 'string') {
      return invalid(`installed.${hostId}.skillsDir must be a string`)
    }
    if (entry.agentsDir !== undefined && typeof entry.agentsDir !== 'string') {
      return invalid(`installed.${hostId}.agentsDir must be a string`)
    }
    if (!isPlainObject(entry.files)) return invalid(`installed.${hostId}.files must be a JSON object`)
    for (const [filePath, digest] of Object.entries(entry.files)) {
      if (typeof digest !== 'string' || !SHA256_HEX_RE.test(digest)) {
        return invalid(`installed.${hostId}.files["${filePath}"] must be a 64-character lowercase hex SHA-256 digest`)
      }
    }
  }
  return { ok: true, installed }
}

function validateInstallState(rawState) {
  const invalid = (message) => ({ ok: false, code: 'invalid_config', message: `Malformed ${INSTALL_STATE_FILE}: ${message}` })
  if (rawState.version !== undefined && rawState.version !== 1) return invalid('version must be 1')
  if (rawState.pluginVersion !== undefined && typeof rawState.pluginVersion !== 'string') {
    return invalid('pluginVersion must be a string')
  }
  if (!Object.hasOwn(rawState, 'installed')) return invalid('missing installed object')
  const checked = validateInstalledMap(rawState.installed, INSTALL_STATE_FILE)
  if (!checked.ok) return checked
  return {
    ok: true,
    pluginVersion: typeof rawState.pluginVersion === 'string' ? rawState.pluginVersion : PLUGIN_VERSION,
    installed: checked.installed,
  }
}

function hasLegacyStateKeys(raw) {
  return Boolean(raw && (Object.hasOwn(raw, 'installed') || Object.hasOwn(raw, 'pluginVersion')))
}

function emptyStore() {
  return {
    routing: { ...DEFAULT_ROUTING },
    pluginVersion: PLUGIN_VERSION,
    installed: {},
  }
}

function openStoreFiles(explicitHome) {
  return {
    configFile: openConfigFile(CONFIG_FILE, { home: explicitHome }),
    stateFile: openConfigFile(INSTALL_STATE_FILE, { home: explicitHome }),
  }
}

function readStore(configFile, stateFile) {
  const loadedConfig = configFile.read()
  if (!loadedConfig.ok) return loadedConfig
  const loadedState = stateFile.read()
  if (!loadedState.ok) return loadedState

  const rawConfig = loadedConfig.value
  const rawState = loadedState.value
  if (!rawConfig && !rawState) {
    return {
      ok: true,
      store: null,
      hasConfig: false,
      hasState: false,
      hasLegacyState: false,
      migratedLegacyRouting: false,
    }
  }

  let routing = rawConfig && rawConfig.routing !== undefined ? rawConfig.routing : { ...DEFAULT_ROUTING }
  let migratedLegacyRouting = false
  if (routing?.worker !== undefined) {
    const checked = validateRouting(routing)
    if (checked.ok) {
      routing = checked.routing
      migratedLegacyRouting = true
    }
  }

  const hasLegacyState = hasLegacyStateKeys(rawConfig)
  let pluginVersion = PLUGIN_VERSION
  let installed = {}
  if (rawState) {
    const checkedState = validateInstallState(rawState)
    if (!checkedState.ok) return checkedState
    pluginVersion = checkedState.pluginVersion
    installed = checkedState.installed
  } else if (hasLegacyState) {
    if (rawConfig.pluginVersion !== undefined && typeof rawConfig.pluginVersion !== 'string') {
      return { ok: false, code: 'invalid_config', message: `Malformed ${CONFIG_FILE}: pluginVersion must be a string` }
    }
    if (Object.hasOwn(rawConfig, 'installed')) {
      const checkedInstalled = validateInstalledMap(rawConfig.installed, CONFIG_FILE)
      if (!checkedInstalled.ok) return checkedInstalled
      installed = checkedInstalled.installed
    }
    pluginVersion = typeof rawConfig.pluginVersion === 'string' ? rawConfig.pluginVersion : PLUGIN_VERSION
  }

  return {
    ok: true,
    hasConfig: Boolean(rawConfig),
    hasState: Boolean(rawState),
    hasLegacyState,
    migratedLegacyRouting,
    store: {
      routing,
      pluginVersion,
      installed,
    },
  }
}

function assertStoreWritable({ stateFile, configFile, writeState, writeConfig }) {
  if (writeState) stateFile.assertWritable()
  if (writeConfig) configFile.assertWritable()
}

function persistStore({ stateFile, configFile, state, routing }) {
  if (state !== undefined) {
    stateFile.write({
      version: 1,
      pluginVersion: state.pluginVersion,
      installed: state.installed,
    })
  }
  if (routing !== undefined) {
    configFile.write({
      version: 1,
      routing,
    })
  }
}

function normalizeAgentEntry(entry) {
  if (typeof entry === 'string') {
    const id = entry.trim()
    return id ? { id, name: KNOWN_AGENT_NAMES[id] || id } : null
  }
  if (entry && typeof entry === 'object' && typeof entry.id === 'string' && entry.id.trim()) {
    const id = entry.id.trim()
    const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : (KNOWN_AGENT_NAMES[id] || id)
    return { id, name }
  }
  return null
}

function normalizeAgents(agents, availableAgents) {
  const source = Array.isArray(agents)
    ? agents
    : Array.isArray(availableAgents)
      ? availableAgents
      : FIRST_CLASS_HOSTS
  const seen = new Set()
  const out = []
  for (const item of source) {
    const norm = normalizeAgentEntry(item)
    if (!norm || seen.has(norm.id)) continue
    seen.add(norm.id)
    out.push(norm)
  }
  return out
}

function walkTreeFiles(dir) {
  if (!existsSync(dir)) return []
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkTreeFiles(full))
    else if (entry.isFile()) out.push(full)
  }
  return out
}

function matchesGatewayTemplate(lines, { prefix, lineRe, suffix }) {
  if (lines.length !== prefix.length + 1 + suffix.length) return false
  for (let i = 0; i < prefix.length; i += 1) {
    if (lines[i] !== prefix[i]) return false
  }
  if (!lineRe.test(lines[prefix.length])) return false
  const tailStart = prefix.length + 1
  for (let i = 0; i < suffix.length; i += 1) {
    if (lines[tailStart + i] !== suffix[i]) return false
  }
  return true
}

function isLegacyGatewayTemplate(raw) {
  const lines = raw.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')
  return LEGACY_GATEWAY_TEMPLATES.some((template) => matchesGatewayTemplate(lines, template))
}

function isLegacyGatewayFile(filePath, home) {
  if (pathConflict(filePath, home)) return false
  const st = lstatOrNull(filePath)
  if (!st?.isFile()) return false
  try {
    return isLegacyGatewayTemplate(readFileSync(filePath, 'utf8'))
  } catch {
    return false
  }
}

function detectLegacy(home, { includeAdvisories = false } = {}) {
  const paths = []
  const advisoryPaths = []
  for (const dirName of ['.parkth1026-pstack-orca', '.pstack-orca']) {
    const candidate = join(home, dirName)
    if (lstatOrNull(candidate)) paths.push(toPosix(candidate))
  }
  for (const relRoot of LEGACY_SCAN_ROOTS) {
    const rootDir = join(home, relRoot)
    const skillsDir = join(rootDir, 'skills')
    if (pathConflict(skillsDir, home)) continue
    const skillsStat = lstatOrNull(skillsDir)
    if (!skillsStat || !skillsStat.isDirectory()) continue
    for (const name of readdirSync(skillsDir)) {
      const skillDir = join(skillsDir, name)
      const st = lstatOrNull(skillDir)
      if (!st || !st.isDirectory() || st.isSymbolicLink()) continue
      let matchedMarker = false
      for (const marker of LEGACY_MARKERS) {
        const markerPath = join(skillDir, marker)
        if (lstatOrNull(markerPath)) {
          paths.push(toPosix(markerPath))
          matchedMarker = true
        }
      }
      if (includeAdvisories && !matchedMarker && name.toLowerCase() === LEGACY_GATEWAY_DIR) {
        const gatewayPath = join(skillDir, 'SKILL.md')
        if (isLegacyGatewayFile(gatewayPath, home)) advisoryPaths.push(toPosix(gatewayPath))
      }
    }
  }
  return { detected: paths.length > 0, paths, advisoryPaths }
}

function parseFrontmatter(raw) {
  const match = raw.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!match) throw new Error('Frontmatter missing')
  return { fm: match[1], body: match[2] }
}

function parseRoleFields(raw) {
  const { fm, body } = parseFrontmatter(raw)
  const fields = {}
  for (const line of fm.split('\n')) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!kv) continue
    fields[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '')
  }
  return { fields, body: body.trim() }
}

function collectManualSkills() {
  const skillsDir = join(TREE_DIR, 'skills')
  const names = []
  for (const name of readdirSync(skillsDir).sort()) {
    if (LISTED_SKILLS.includes(name)) continue
    const skillPath = join(skillsDir, name, 'SKILL.md')
    if (!existsSync(skillPath)) continue
    const { fm } = parseFrontmatter(readFileSync(skillPath, 'utf8'))
    if (/^disable-model-invocation:\s*true\s*$/m.test(fm)) names.push(name)
  }
  return names
}

function formatCatalogSuffix(base, manualNames) {
  const displayNames = []
  let hasPrinciple = false
  for (const name of manualNames) {
    if (name.startsWith('principle-')) hasPrinciple = true
    else displayNames.push(name)
  }
  if (hasPrinciple) displayNames.push('principle-*')
  if (displayNames.length === 0) return ''
  const lead = ' Also locates manual pstack skills when the user names one: '
  const full = `${lead}${displayNames.map((n) => `/${n}`).join(', ')}.`
  if (base.length + full.length <= MAX_DESCRIPTION) return full
  const kept = []
  for (let i = 0; i < displayNames.length; i += 1) {
    const rest = displayNames.length - i - 1
    const tail = rest > 0 ? `, and ${rest} more.` : '.'
    const candidate = `${lead}${[...kept, `/${displayNames[i]}`].join(', ')}${tail}`
    if (base.length + candidate.length > MAX_DESCRIPTION) break
    kept.push(`/${displayNames[i]}`)
  }
  const omitted = displayNames.length - kept.length
  if (kept.length === 0) return ''
  return omitted > 0 ? `${lead}${kept.join(', ')}, and ${omitted} more.` : `${lead}${kept.join(', ')}.`
}

function rewritePotetoHelpDescription(text, manualNames) {
  const { fm, body } = parseFrontmatter(text)
  const lines = fm.split('\n').filter((line) => !/^disable-model-invocation:\s*true\s*$/.test(line))
  const descIdx = lines.findIndex((line) => /^description:\s*/.test(line))
  if (descIdx !== -1) {
    const base = lines[descIdx].replace(/^description:\s*/, '').trim().replace(/^["']|["']$/g, '')
    const suffix = formatCatalogSuffix(base, manualNames)
    lines[descIdx] = `description: ${JSON.stringify(base + suffix)}`
  }
  return `---\n${lines.join('\n')}\n---\n${body}`
}

function rewriteListedFrontmatter(text) {
  const { fm, body } = parseFrontmatter(text)
  const lines = fm.split('\n').filter((line) => !/^disable-model-invocation:\s*true\s*$/.test(line))
  return `---\n${lines.join('\n')}\n---\n${body}`
}

function sanitizeRoleBody(body, skillsDir) {
  const target = `${toPosix(skillsDir)}/poteto-mode/SKILL.md`
  return body
    .replaceAll('../poteto-mode/SKILL.md', target)
    .replace(/~\/\.cursor\/plugins\/[^\s`')"]*/g, target)
}

function renderRole(hostId, roleName, skillsDir) {
  const raw = readFileSync(join(TREE_DIR, 'agents', `${roleName}.md`), 'utf8')
  const { fields, body } = parseRoleFields(raw)
  const desc = fields.description || `pstack ${roleName} role`
  const cleanBody = sanitizeRoleBody(body, skillsDir)
  if (hostId === 'claude') {
    return {
      file: `${roleName}.md`,
      content: ['---', `name: ${roleName}`, `description: ${JSON.stringify(desc)}`, '---', '', cleanBody, ''].join('\n'),
    }
  }
  if (hostId === 'codex') {
    return {
      file: `${roleName}.toml`,
      content: [
        `name = ${JSON.stringify(roleName)}`,
        `description = ${JSON.stringify(desc)}`,
        `developer_instructions = ${JSON.stringify(cleanBody)}`,
        '',
      ].join('\n'),
    }
  }
  return {
    file: `${roleName}.md`,
    content: [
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
    ].join('\n'),
  }
}

function buildDesiredFiles(hostId, home) {
  const { skillsDir, agentsDir } = hostPaths(hostId, home)
  const srcSkills = join(TREE_DIR, 'skills')
  for (const name of [...LOCAL_SKILLS, ...TEAM_KIT_SKILLS]) {
    if (!existsSync(join(srcSkills, name, 'SKILL.md'))) throw new Error('Missing bundled skill: ' + name)
  }
  const manualSkills = collectManualSkills()
  const files = []

  for (const src of walkTreeFiles(srcSkills)) {
    const rel = toPosix(relative(srcSkills, src))
      .replace(/^(poteto-mode\/scripts\/watch-pr\/(?:cli|github|policy))\.spec\.ts$/, '$1.test.ts')
    const skillName = rel.split('/')[0]
    let bytes = readFileSync(src)
    if (rel === 'poteto-help/SKILL.md') {
      bytes = Buffer.from(rewritePotetoHelpDescription(bytes.toString('utf8'), manualSkills))
    } else if (LISTED_SKILLS.includes(skillName) && rel === `${skillName}/SKILL.md`) {
      bytes = Buffer.from(rewriteListedFrontmatter(bytes.toString('utf8')))
    } else if (rel === 'poteto-mode/poteto-agent.md') {
      const { fields, body } = parseRoleFields(bytes.toString('utf8'))
      const cleanBody = sanitizeRoleBody(body, skillsDir)
      bytes = Buffer.from(
        ['---', `name: ${fields.name || 'poteto-agent'}`, `description: ${JSON.stringify(fields.description || '')}`, '---', '', cleanBody, ''].join('\n')
      )
    }
    files.push({ dest: join(skillsDir, rel), stopRoot: skillsDir, content: bytes })
  }

  if (hostId === 'codex') {
    const policy = Buffer.from('policy:\n  allow_implicit_invocation: false\n')
    for (const skill of manualSkills) {
      files.push({ dest: join(skillsDir, skill, 'agents', 'openai.yaml'), stopRoot: skillsDir, content: policy })
    }
  }

  for (const roleName of ROLE_NAMES) {
    const rendered = renderRole(hostId, roleName, skillsDir)
    files.push({ dest: join(agentsDir, rendered.file), stopRoot: agentsDir, content: Buffer.from(rendered.content) })
  }

  return { skillsDir, agentsDir, files }
}

function validateHostsArg(hosts) {
  if (!Array.isArray(hosts) || hosts.length === 0) {
    return { ok: false, code: 'invalid_hosts', message: `hosts must be a non-empty subset of: ${FIRST_CLASS_HOSTS.join(', ')}` }
  }
  const unique = []
  for (const h of hosts) {
    if (!FIRST_CLASS_HOSTS.includes(h)) {
      return { ok: false, code: 'invalid_hosts', message: `hosts must be a non-empty subset of: ${FIRST_CLASS_HOSTS.join(', ')}` }
    }
    if (!unique.includes(h)) unique.push(h)
  }
  return { ok: true, hosts: unique }
}

function indexFiles(files, index = new Map()) {
  for (const [path, hash] of Object.entries(files || {})) index.set(foldPath(path), hash)
  return index
}

function buildKnownManifest(installed) {
  const known = new Map()
  for (const entry of Object.values(installed)) indexFiles(entry?.files, known)
  return known
}

export function statusReport({ home: explicitHome, agents, availableAgents } = {}) {
  try {
    const home = resolveHome(explicitHome)
    const { configFile, stateFile } = openStoreFiles(explicitHome)
    const loaded = readStore(configFile, stateFile)
    if (!loaded.ok) return loaded
    const store = loaded.store
    const legacy = detectLegacy(home, { includeAdvisories: true })
    const checked = validateRouting(store ? store.routing : DEFAULT_ROUTING)
    const installed = store?.installed || {}
    const firstClassHosts = FIRST_CLASS_HOSTS.map((id) => {
      const paths = hostPaths(id, home)
      const entry = installed[id]
      return {
        id,
        installed: Boolean(entry),
        skillsDir: toPosix(paths.skillsDir),
        agentsDir: toPosix(paths.agentsDir),
        fileCount: entry?.files ? Object.keys(entry.files).length : 0,
        ...(paths.grokNotice ? { grokNotice: true } : {}),
      }
    })
    return {
      ok: true,
      version: PLUGIN_VERSION,
      agents: normalizeAgents(agents, availableAgents),
      firstClassHosts,
      routing: checked.ok ? checked.routing : { ...DEFAULT_ROUTING },
      ...(checked.ok ? {} : { routingError: checked.message }),
      legacy,
    }
  } catch (err) {
    return { ok: false, code: 'io_error', message: err.message }
  }
}

function inspectDestination(home, { dest, stopRoot }, recordedHash, desiredHash) {
  const reason = pathConflict(dest, home)
  if (reason) return { reason }
  const alias = findExistingCaseAlias(dest, { stopRoot })
  if (!alias) return {}
  if (!lstatOrNull(alias)?.isFile()) return { reason: 'existing_unmanaged_file' }
  const diskHash = sha256(readFileSync(alias))
  if (diskHash === desiredHash && toPosix(alias) === toPosix(dest)) return { diskHash }
  if (!recordedHash) return { reason: 'existing_unmanaged_file' }
  if (diskHash !== recordedHash) return { reason: 'user_modified_file' }
  return { diskHash }
}

export function syncHosts({ home: explicitHome, hosts } = {}) {
  const checked = validateHostsArg(hosts)
  if (!checked.ok) return checked
  try {
    const home = resolveHome(explicitHome)
    const legacy = detectLegacy(home)
    if (legacy.detected) {
      return {
        ok: false,
        code: 'legacy_detected',
        message: 'Detected legacy pstack-orca installation. Clean up legacy files before installing v1.',
        paths: legacy.paths,
      }
    }
    const { configFile, stateFile } = openStoreFiles(explicitHome)
    const loaded = readStore(configFile, stateFile)
    if (!loaded.ok) return loaded
    const store = loaded.store || emptyStore()
    const writeConfig = !loaded.hasConfig || loaded.hasLegacyState || loaded.migratedLegacyRouting
    assertStoreWritable({ stateFile, configFile, writeState: true, writeConfig })
    const known = buildKnownManifest(store.installed)
    const refreshed = new Map()
    const retired = {}
    const writtenSet = new Set()
    const skipped = []
    const skippedSeen = new Set()
    const recordSkip = (p, reason) => {
      const key = `${foldPath(p)}::${reason}`
      if (skippedSeen.has(key)) return
      skippedSeen.add(key)
      skipped.push({ path: toPosix(p), reason })
    }

    for (const hostId of checked.hosts) {
      const { skillsDir, agentsDir, files } = buildDesiredFiles(hostId, home)
      const prevFiles = store.installed[hostId]?.files || {}
      const previous = indexFiles(prevFiles)
      const desired = new Set()
      const nextFiles = {}

      for (const file of files) {
        const { dest, content } = file
        const destKey = toPosix(dest)
        const folded = foldPath(dest)
        desired.add(folded)
        const desiredHash = sha256(content)
        const { reason, diskHash } = inspectDestination(home, file, known.get(folded), desiredHash)
        if (reason) {
          recordSkip(destKey, reason)
          const previousHash = previous.get(folded)
          if (reason === 'user_modified_file' && previousHash) nextFiles[destKey] = previousHash
          continue
        }
        if (diskHash !== desiredHash) {
          writeFileAtomic(dest, content, home)
          writtenSet.add(folded)
        }
        nextFiles[destKey] = desiredHash
        known.set(folded, desiredHash)
        refreshed.set(folded, desiredHash)
      }

      retired[hostId] = Object.fromEntries(Object.entries(prevFiles).filter(([path]) => !desired.has(foldPath(path))))
      store.installed[hostId] = {
        skillsDir: toPosix(skillsDir),
        agentsDir: toPosix(agentsDir),
        files: nextFiles,
      }
    }

    for (const entry of Object.values(store.installed)) {
      for (const path of Object.keys(entry?.files || {})) {
        const hash = refreshed.get(foldPath(path))
        if (hash) entry.files[path] = hash
      }
    }
    removeUnreferencedFiles(retired, store.installed, home)
    store.pluginVersion = PLUGIN_VERSION
    persistStore({ stateFile, configFile, state: store, routing: writeConfig ? store.routing : undefined })
    return { ok: true, synced: checked.hosts, writtenFiles: writtenSet.size, skipped }
  } catch (err) {
    return { ok: false, code: 'io_error', message: err.message }
  }
}

function pruneEmptyParents(filePath, stopDirs) {
  const stopSet = new Set(stopDirs.map((d) => foldPath(d)))
  let cur = dirname(resolve(filePath))
  while (!stopSet.has(foldPath(cur))) {
    const st = lstatOrNull(cur)
    if (!st || !st.isDirectory() || st.isSymbolicLink()) break
    if (readdirSync(cur).length > 0) break
    rmdirSync(cur)
    const parent = dirname(cur)
    if (parent === cur) break
    cur = parent
  }
}

function removeUnreferencedFiles(removing, installed, home) {
  const remainingRefs = buildKnownManifest(installed)
  let deletedFiles = 0
  let keptSharedFiles = 0
  const keptModified = []
  const handled = new Set()

  for (const [hostId, files] of Object.entries(removing)) {
    const { skillsDir, agentsDir } = hostPaths(hostId, home)
    const roots = [skillsDir, agentsDir].map((dir) => foldPath(dir) + '/')
    for (const [fileKey, expectedHash] of Object.entries(files)) {
      const folded = foldPath(fileKey)
      if (handled.has(folded)) continue
      handled.add(folded)
      if (remainingRefs.has(folded)) {
        keptSharedFiles += 1
        continue
      }
      const absPath = resolve(fileKey)
      if (!roots.some((root) => folded.startsWith(root)) || pathConflict(absPath, home)) {
        keptModified.push(toPosix(absPath))
        continue
      }
      const st = lstatOrNull(absPath)
      if (!st || !st.isFile() || st.isSymbolicLink()) continue
      const diskHash = sha256(readFileSync(absPath))
      if (diskHash !== expectedHash) {
        keptModified.push(toPosix(absPath))
        continue
      }
      unlinkSync(absPath)
      deletedFiles += 1
      pruneEmptyParents(absPath, [skillsDir, agentsDir])
    }
  }
  return { deletedFiles, keptSharedFiles, keptModified }
}

export function removeHosts({ home: explicitHome, hosts } = {}) {
  const checked = validateHostsArg(hosts)
  if (!checked.ok) return checked
  try {
    const home = resolveHome(explicitHome)
    const { configFile, stateFile } = openStoreFiles(explicitHome)
    const loaded = readStore(configFile, stateFile)
    if (!loaded.ok) return loaded
    const store = loaded.store
    if (!store) {
      return { ok: false, code: 'not_installed', message: `Host is not installed: ${checked.hosts[0]}` }
    }
    for (const hostId of checked.hosts) {
      if (!store.installed[hostId]) {
        return { ok: false, code: 'not_installed', message: `Host is not installed: ${hostId}` }
      }
    }

    const writeConfig = loaded.hasLegacyState || loaded.migratedLegacyRouting
    assertStoreWritable({ stateFile, configFile, writeState: true, writeConfig })

    const removing = {}
    for (const hostId of checked.hosts) {
      removing[hostId] = store.installed[hostId].files || {}
      delete store.installed[hostId]
    }
    const result = removeUnreferencedFiles(removing, store.installed, home)
    persistStore({ stateFile, configFile, state: store, routing: writeConfig ? store.routing : undefined })
    return { ok: true, removed: checked.hosts, ...result }
  } catch (err) {
    return { ok: false, code: 'io_error', message: err.message }
  }
}

export function saveRouting({ home: explicitHome, routing, worker, reviewers, judge } = {}) {
  if (routing !== undefined && (worker !== undefined || reviewers !== undefined || judge !== undefined)) {
    return {
      ok: false,
      code: 'invalid_config',
      message: 'Cannot mix routing object with legacy worker/reviewers/judge arguments.',
    }
  }
  const candidate = routing !== undefined ? routing : { worker, reviewers, judge }
  const checked = validateRouting(candidate)
  if (!checked.ok) return checked
  try {
    const { configFile, stateFile } = openStoreFiles(explicitHome)
    const loaded = readStore(configFile, stateFile)
    if (!loaded.ok) return loaded
    const store = loaded.store || emptyStore()
    const writeState = loaded.hasLegacyState && !loaded.hasState
    assertStoreWritable({ stateFile, configFile, writeState, writeConfig: true })
    persistStore({ stateFile, configFile, state: writeState ? store : undefined, routing: checked.routing })
    return { ok: true, routing: checked.routing }
  } catch (err) {
    return { ok: false, code: 'io_error', message: err.message }
  }
}

export function cleanupLegacy({ home: explicitHome, confirm } = {}) {
  if (confirm !== true) {
    return {
      ok: false,
      code: 'confirmation_required',
      message: 'Pass { confirm: true } to clean up legacy pstack-orca files.',
    }
  }
  try {
    const home = resolveHome(explicitHome)
    const legacy = detectLegacy(home)
    const targets = new Set()
    for (const p of legacy.paths) {
      const abs = resolve(p)
      targets.add(LEGACY_MARKERS.some((m) => abs.endsWith(`${sep}${m}`)) ? dirname(abs) : abs)
    }
    const removedPaths = []
    const skipped = []
    for (const target of targets) {
      const st = lstatOrNull(target)
      if (!st) continue
      if (st.isSymbolicLink()) {
        skipped.push({ path: toPosix(target), reason: 'symlink_refused' })
        continue
      }
      rmSync(target, { recursive: true, force: true })
      removedPaths.push(toPosix(target))
    }
    return { ok: true, removedPaths, skipped }
  } catch (err) {
    return { ok: false, code: 'io_error', message: err.message }
  }
}

export function autoResyncIfNeeded({ home: explicitHome } = {}) {
  try {
    const home = resolveHome(explicitHome)
    const { configFile, stateFile } = openStoreFiles(explicitHome)
    const loaded = readStore(configFile, stateFile)
    if (!loaded.ok) return loaded
    const store = loaded.store
    if (!store) return { ok: true, synced: false, reason: 'not_installed' }
    const hosts = Object.keys(store.installed).filter((h) => FIRST_CLASS_HOSTS.includes(h))
    if (hosts.length === 0) {
      if (loaded.hasLegacyState) {
        const writeState = !loaded.hasState
        assertStoreWritable({ stateFile, configFile, writeState, writeConfig: true })
        persistStore({ stateFile, configFile, state: writeState ? store : undefined, routing: store.routing })
        return { ok: true, synced: false, reason: 'no_hosts', migratedConfig: true }
      }
      return { ok: true, synced: false, reason: 'no_hosts' }
    }
    if (detectLegacy(home).detected) return { ok: true, synced: false, reason: 'legacy_detected' }

    const known = buildKnownManifest(store.installed)
    const drifted = loaded.hasLegacyState || loaded.migratedLegacyRouting || store.pluginVersion !== PLUGIN_VERSION || hosts.some((hostId) => {
      const recorded = indexFiles(store.installed[hostId].files)
      return buildDesiredFiles(hostId, home).files.some((file) => {
        const desiredHash = sha256(file.content)
        const folded = foldPath(file.dest)
        if (recorded.get(folded) === desiredHash) return false
        return !inspectDestination(home, file, known.get(folded), desiredHash).reason
      })
    })
    if (!drifted) return { ok: true, synced: false, reason: 'up_to_date' }
    const result = syncHosts({ home: explicitHome, hosts })
    return { ...result, autoResynced: true }
  } catch (err) {
    return { ok: false, code: 'io_error', message: err.message }
  }
}

function parseFlag(args, name) {
  const eq = args.find((a) => a.startsWith(`${name}=`))
  if (eq) return eq.slice(name.length + 1)
  const idx = args.indexOf(name)
  if (idx !== -1 && args[idx + 1] !== undefined && !args[idx + 1].startsWith('--')) return args[idx + 1]
  return undefined
}

function parseSaveRoutingArgs(args) {
  const has = (name) => args.some((a) => a === name || a.startsWith(`${name}=`))
  const legacy = ['--worker', '--reviewers', '--judge'].filter(has)
  const modes = [has('--routing-file'), has('--reset'), legacy.length > 0].filter(Boolean).length
  const fail = (message) => ({ ok: false, code: 'invalid_config', message })
  if (modes > 1) return fail('Use only one of --routing-file, --reset, or --worker/--reviewers/--judge')
  if (has('--reset')) return { ok: true, routing: {} }
  if (has('--routing-file')) {
    const file = parseFlag(args, '--routing-file')
    if (!file) return fail('--routing-file requires a path')
    let text
    try {
      text = readFileSync(file, 'utf8')
    } catch (err) {
      return { ok: false, code: 'io_error', message: err.message }
    }
    try {
      return { ok: true, routing: JSON.parse(text.replace(/^\uFEFF/, '')) }
    } catch (err) {
      return fail(`Invalid JSON in ${file}: ${err.message}`)
    }
  }
  if (legacy.length === 0) {
    return fail('Pass --routing-file <path>, --reset, or legacy --worker/--reviewers/--judge flags')
  }
  const worker = parseFlag(args, '--worker')
  const rawReviewers = parseFlag(args, '--reviewers')
  const reviewers = rawReviewers === undefined ? [] : rawReviewers.split(',').map((s) => s.trim()).filter(Boolean)
  const judge = parseFlag(args, '--judge')
  return { ok: true, routing: { worker, reviewers, judge } }
}

function printHuman(cmd, res) {
  if (!res.ok) {
    console.error(`ERROR [${res.code}]: ${res.message}`)
    if (Array.isArray(res.paths)) {
      for (const p of res.paths) console.error(`  - ${p}`)
    }
    return
  }
  if (cmd === 'status') {
    const installed = res.firstClassHosts.filter((h) => h.installed).map((h) => h.id)
    const summary = formatRoutingSummary(res.routing)
    const suffix = res.routingError ? ` (ignored invalid routing: ${res.routingError})` : ''
    console.log(`Installed: ${installed.length ? installed.join(', ') : 'none'}`)
    console.log(`Routing:   ${summary}${suffix}`)
    console.log(`Legacy:    ${res.legacy.detected ? res.legacy.paths.join(', ') : 'none'}`)
    if (res.legacy.advisoryPaths?.length) {
      console.log(`Advisory:  unmarked legacy pstack-orca gateway file(s) require manual review and removal (never auto-deleted): ${res.legacy.advisoryPaths.join(', ')}`)
    }
  } else if (cmd === 'sync') {
    console.log(`Synced hosts: ${res.synced.join(', ')} (${res.writtenFiles} written, ${res.skipped.length} skipped)`)
  } else if (cmd === 'remove') {
    console.log(`Removed host: ${res.removed.join(', ')} (${res.deletedFiles} deleted, ${res.keptSharedFiles} shared kept, ${res.keptModified.length} modified kept)`)
  } else if (cmd === 'save-routing') {
    console.log(`Saved routing: ${formatRoutingSummary(res.routing)}`)
  } else if (cmd === 'cleanup-legacy') {
    console.log(`Cleaned legacy pstack-orca files (${res.removedPaths.length} targets removed, ${res.skipped.length} skipped).`)
  }
}

function runCli(argv) {
  const cmd = argv[0]
  const json = argv.includes('--json')
  const home = parseFlag(argv, '--home')
  let res
  if (cmd === 'status') {
    res = statusReport({ home })
  } else if (cmd === 'sync') {
    const raw = parseFlag(argv, '--hosts')
    const hosts = raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : []
    res = syncHosts({ home, hosts })
  } else if (cmd === 'remove') {
    const raw = parseFlag(argv, '--hosts')
    const hosts = raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : []
    res = removeHosts({ home, hosts })
  } else if (cmd === 'save-routing') {
    const parsed = parseSaveRoutingArgs(argv)
    res = parsed.ok ? saveRouting({ home, routing: parsed.routing }) : parsed
  } else if (cmd === 'cleanup-legacy') {
    res = cleanupLegacy({ home, confirm: argv.includes('--confirm') })
  } else {
    res = { ok: false, code: 'invalid_config', message: 'Usage: install.mjs <status|sync|remove|save-routing|cleanup-legacy> [options]' }
  }
  if (json) console.log(JSON.stringify(res, null, 2))
  else printHuman(cmd, res)
  process.exitCode = res.ok ? 0 : 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli(process.argv.slice(2))
}
