#!/usr/bin/env node
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_ROUTING, FIRST_CLASS_HOSTS, formatRoutingSummary, validateRouting } from './routing.mjs'

export { FIRST_CLASS_HOSTS }
export const LISTED_SKILLS = ['poteto-mode', 'interrogate', 'poteto-help']
export const LEGACY_MARKERS = ['.parkth1026-pstack-orca.json', '.pstack-orca.json']
const ROLE_NAMES = ['poteto-agent', 'comment-sicko']
const KNOWN_AGENT_NAMES = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' }
const LEGACY_SCAN_ROOTS = ['.agents', '.codex', '.claude', '.gemini/antigravity-cli', '.gemini/config', '.omp/agent', '.zcode']
const MAX_DESCRIPTION = 1024
const CASE_INSENSITIVE = process.platform === 'win32' || process.platform === 'darwin'

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TREE_DIR = join(REPO_ROOT, 'tree')
const PLUGIN_VERSION = JSON.parse(readFileSync(join(REPO_ROOT, 'orca-plugin.json'), 'utf8')).version

const toPosix = (p) => p.replaceAll('\\', '/')
const foldPath = (p, ci = CASE_INSENSITIVE) => (ci ? toPosix(resolve(p)).toLowerCase() : toPosix(resolve(p)))
const sha256 = (data) => createHash('sha256').update(data).digest('hex')

export function resolveHome(explicitHome) {
  if (explicitHome) return resolve(explicitHome)
  if (process.platform === 'win32') return resolve(process.env.USERPROFILE || process.env.HOME || homedir())
  return resolve(process.env.HOME || process.env.USERPROFILE || homedir())
}

export function resolveConfigPath(home, explicitHome) {
  if (!explicitHome && process.env.XDG_CONFIG_HOME) {
    return join(resolve(process.env.XDG_CONFIG_HOME), 'pstack-orca', 'config.json')
  }
  return join(resolveHome(home), '.config', 'pstack-orca', 'config.json')
}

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

function lstatOrNull(path) {
  try {
    return lstatSync(path)
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null
    throw err
  }
}

export function hasSymlinkSegment(targetPath, stopRoot) {
  const target = resolve(targetPath)
  const root = resolve(stopRoot)
  const rootStat = lstatOrNull(root)
  if (rootStat?.isSymbolicLink()) return true
  const rel = relative(root, target)
  if (rel.startsWith('..') || isAbsolute(rel)) return true
  let cur = root
  if (!rel) return false
  for (const part of rel.split(sep).filter(Boolean)) {
    cur = join(cur, part)
    const st = lstatOrNull(cur)
    if (!st) break
    if (st.isSymbolicLink()) return true
  }
  return false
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

export function writeFileAtomic(filePath, content, stopRoot = dirname(filePath)) {
  const target = resolve(filePath)
  if (hasSymlinkSegment(target, stopRoot)) {
    throw new Error(`Refusing to write through symlink: ${target}`)
  }
  const parent = dirname(target)
  mkdirSync(parent, { recursive: true })
  if (hasSymlinkSegment(target, stopRoot)) {
    throw new Error(`Refusing to write through symlink: ${target}`)
  }
  const tmp = join(parent, `.pstack-tmp-${process.pid}-${randomBytes(4).toString('hex')}`)
  try {
    writeFileSync(tmp, content)
    renameSync(tmp, target)
  } catch (err) {
    try { unlinkSync(tmp) } catch {}
    throw err
  }
}

function emptyConfig() {
  return {
    version: 1,
    pluginVersion: PLUGIN_VERSION,
    routing: { ...DEFAULT_ROUTING },
    installed: {},
    hasBrokenRouting: false,
    rawBrokenRouting: undefined,
    routingError: undefined,
  }
}

function readConfig(configPath) {
  const st = lstatOrNull(configPath)
  if (!st) return { ok: true, config: null }
  if (!st.isFile()) {
    return { ok: false, code: 'invalid_config', message: `Config path is not a regular file: ${toPosix(configPath)}` }
  }
  let parsed
  try {
    parsed = JSON.parse(readFileSync(configPath, 'utf8'))
  } catch (err) {
    return { ok: false, code: 'invalid_config', message: `Malformed config.json: ${err.message}` }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, code: 'invalid_config', message: 'config.json root must be a JSON object' }
  }
  const hasRouting = Object.prototype.hasOwnProperty.call(parsed, 'routing') && parsed.routing !== undefined
  const checked = hasRouting ? validateRouting(parsed.routing) : { ok: true, routing: { ...DEFAULT_ROUTING } }
  return {
    ok: true,
    config: {
      version: 1,
      pluginVersion: typeof parsed.pluginVersion === 'string' ? parsed.pluginVersion : PLUGIN_VERSION,
      routing: checked.ok ? checked.routing : { ...DEFAULT_ROUTING },
      installed: parsed.installed && typeof parsed.installed === 'object' && !Array.isArray(parsed.installed) ? parsed.installed : {},
      hasBrokenRouting: !checked.ok,
      rawBrokenRouting: checked.ok ? undefined : parsed.routing,
      routingError: checked.ok ? undefined : checked.message,
    },
  }
}

function writeConfig(configPath, home, config) {
  const payload = {
    version: 1,
    pluginVersion: config.pluginVersion,
    routing: config.hasBrokenRouting ? config.rawBrokenRouting : config.routing,
    installed: config.installed,
  }
  writeFileAtomic(configPath, JSON.stringify(payload, null, 2) + '\n', home)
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

function detectLegacy(home) {
  const paths = []
  for (const dirName of ['.parkth1026-pstack-orca', '.pstack-orca']) {
    const candidate = join(home, dirName)
    if (lstatOrNull(candidate)) paths.push(toPosix(candidate))
  }
  for (const relRoot of LEGACY_SCAN_ROOTS) {
    const rootDir = join(home, relRoot)
    const skillsDir = join(rootDir, 'skills')
    if (hasSymlinkSegment(skillsDir, home)) continue
    const skillsStat = lstatOrNull(skillsDir)
    if (!skillsStat || !skillsStat.isDirectory()) continue
    for (const name of readdirSync(skillsDir)) {
      const skillDir = join(skillsDir, name)
      const st = lstatOrNull(skillDir)
      if (!st || !st.isDirectory() || st.isSymbolicLink()) continue
      for (const marker of LEGACY_MARKERS) {
        const markerPath = join(skillDir, marker)
        if (lstatOrNull(markerPath)) paths.push(toPosix(markerPath))
      }
    }
  }
  return { detected: paths.length > 0, paths }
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
  const manualSkills = collectManualSkills()
  const files = []

  for (const src of walkTreeFiles(srcSkills)) {
    const rel = toPosix(relative(srcSkills, src))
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

function buildKnownManifest(installed) {
  const known = new Map()
  for (const entry of Object.values(installed || {})) {
    for (const [p, hash] of Object.entries(entry?.files || {})) {
      known.set(foldPath(p), hash)
    }
  }
  return known
}

export function statusReport({ home: explicitHome, agents, availableAgents } = {}) {
  try {
    const home = resolveHome(explicitHome)
    const configPath = resolveConfigPath(home, explicitHome)
    const loaded = readConfig(configPath)
    if (!loaded.ok) return loaded
    const config = loaded.config
    const legacy = detectLegacy(home)
    const installed = config?.installed || {}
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
      routing: config ? config.routing : { ...DEFAULT_ROUTING },
      ...(config?.routingError ? { routingError: config.routingError } : {}),
      legacy,
    }
  } catch (err) {
    return { ok: false, code: 'io_error', message: err.message }
  }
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
    const configPath = resolveConfigPath(home, explicitHome)
    const loaded = readConfig(configPath)
    if (!loaded.ok) return loaded
    const config = loaded.config || emptyConfig()
    const known = buildKnownManifest(config.installed)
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
      const prevFiles = config.installed[hostId]?.files || {}
      const nextFiles = {}

      for (const { dest, stopRoot, content } of files) {
        const destKey = toPosix(dest)
        const folded = foldPath(dest)
        if (hasSymlinkSegment(dest, stopRoot)) {
          recordSkip(destKey, 'symlink_refused')
          continue
        }
        const alias = findExistingCaseAlias(dest, { stopRoot })
        if (alias) {
          const existingStat = lstatOrNull(alias)
          if (!existingStat || existingStat.isSymbolicLink() || !existingStat.isFile()) {
            recordSkip(destKey, 'existing_unmanaged_file')
            continue
          }
          const recordedHash = known.get(folded)
          const diskHash = sha256(readFileSync(alias))
          const desiredHash = sha256(content)
          if (!recordedHash) {
            if (toPosix(alias) === destKey && diskHash === desiredHash) {
              nextFiles[destKey] = desiredHash
              known.set(folded, desiredHash)
              continue
            }
            recordSkip(destKey, 'existing_unmanaged_file')
            continue
          }
          if (diskHash !== recordedHash) {
            recordSkip(destKey, 'user_modified_file')
            if (prevFiles[destKey]) nextFiles[destKey] = prevFiles[destKey]
            continue
          }
          if (diskHash !== desiredHash) {
            writeFileAtomic(dest, content, stopRoot)
            writtenSet.add(folded)
          }
          nextFiles[destKey] = desiredHash
          known.set(folded, desiredHash)
          continue
        }
        const desiredHash = sha256(content)
        writeFileAtomic(dest, content, stopRoot)
        writtenSet.add(folded)
        nextFiles[destKey] = desiredHash
        known.set(folded, desiredHash)
      }

      config.installed[hostId] = {
        skillsDir: toPosix(skillsDir),
        agentsDir: toPosix(agentsDir),
        files: nextFiles,
      }
    }

    config.version = 1
    config.pluginVersion = PLUGIN_VERSION
    writeConfig(configPath, home, config)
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

export function removeHosts({ home: explicitHome, hosts } = {}) {
  const checked = validateHostsArg(hosts)
  if (!checked.ok) return checked
  try {
    const home = resolveHome(explicitHome)
    const configPath = resolveConfigPath(home, explicitHome)
    const loaded = readConfig(configPath)
    if (!loaded.ok) return loaded
    const config = loaded.config
    if (!config) {
      return { ok: false, code: 'not_installed', message: `Host is not installed: ${checked.hosts[0]}` }
    }
    for (const hostId of checked.hosts) {
      if (!config.installed[hostId]) {
        return { ok: false, code: 'not_installed', message: `Host is not installed: ${hostId}` }
      }
    }

    const removing = new Set(checked.hosts)
    const remainingRefs = new Set()
    for (const [hostId, entry] of Object.entries(config.installed)) {
      if (removing.has(hostId)) continue
      for (const p of Object.keys(entry?.files || {})) remainingRefs.add(foldPath(p))
    }

    let deletedFiles = 0
    const keptShared = new Set()
    const keptModified = []
    const handled = new Set()

    for (const hostId of checked.hosts) {
      const entry = config.installed[hostId]
      const { skillsDir, agentsDir } = hostPaths(hostId, home)
      for (const [fileKey, expectedHash] of Object.entries(entry.files || {})) {
        const folded = foldPath(fileKey)
        if (handled.has(folded)) continue
        handled.add(folded)
        if (remainingRefs.has(folded)) {
          keptShared.add(folded)
          continue
        }
        const absPath = resolve(fileKey)
        const stopRoot = foldPath(absPath).startsWith(foldPath(agentsDir) + '/') ? agentsDir : skillsDir
        if (hasSymlinkSegment(absPath, stopRoot)) {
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
      delete config.installed[hostId]
    }

    writeConfig(configPath, home, config)
    return {
      ok: true,
      removed: checked.hosts,
      deletedFiles,
      keptSharedFiles: keptShared.size,
      keptModified,
    }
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
    const home = resolveHome(explicitHome)
    const configPath = resolveConfigPath(home, explicitHome)
    const loaded = readConfig(configPath)
    if (!loaded.ok) return loaded
    const config = loaded.config || emptyConfig()
    config.routing = checked.routing
    config.hasBrokenRouting = false
    config.rawBrokenRouting = undefined
    config.routingError = undefined
    writeConfig(configPath, home, config)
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
      if (LEGACY_MARKERS.some((m) => abs.endsWith(`${sep}${m}`))) {
        targets.add(dirname(abs))
      } else {
        targets.add(abs)
      }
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
    const configPath = resolveConfigPath(home, explicitHome)
    const loaded = readConfig(configPath)
    if (!loaded.ok) return loaded
    const config = loaded.config
    if (!config) return { ok: true, synced: false, reason: 'not_installed' }
    const hosts = Object.keys(config.installed).filter((h) => FIRST_CLASS_HOSTS.includes(h))
    if (hosts.length === 0) return { ok: true, synced: false, reason: 'no_hosts' }
    if (detectLegacy(home).detected) return { ok: true, synced: false, reason: 'legacy_detected' }

    let drifted = config.pluginVersion !== PLUGIN_VERSION
    if (!drifted) {
      for (const hostId of hosts) {
        const entry = config.installed[hostId]
        const { files } = buildDesiredFiles(hostId, home)
        for (const { dest, content } of files) {
          const key = toPosix(dest)
          const recorded = entry.files?.[key]
          if (recorded && recorded !== sha256(content)) {
            drifted = true
            break
          }
        }
        if (drifted) break
      }
    }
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
