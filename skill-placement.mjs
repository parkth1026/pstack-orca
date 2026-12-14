import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { managedPath, hasNestedAgent } from './runtime/integrity.mjs'
import { executionMode } from './runtime/execution.mjs'
import { roleFiles } from './agent-placement.mjs'
import { claudeStartup, market, planClaudeSettings, startupHint } from './claude-settings.mjs'
import { TEAM_KIT_SKILLS } from './bundle-sources.mjs'
import {
  checkDir,
  commit,
  digest,
  emptyDir,
  isDigest,
  kind,
  planChange,
  prepare,
  publish,
  readOptional,
  verifyRelease,
} from './deployment.mjs'

const TREE = join(dirname(fileURLToPath(import.meta.url)), 'tree')
const OWNER = 'parkth1026/pstack-orca'
const HOSTS = '.hosts.json'
const MARKER = '.parkth1026-pstack-orca.json'
const pluginVersion = JSON.parse(readFileSync(new URL('orca-plugin.json', import.meta.url))).version
const renderer = digest(
  pluginVersion + ['skill-placement.mjs', 'agent-placement.mjs', 'claude-settings.mjs']
    .map((name) => digest(readFileSync(new URL(name, import.meta.url))))
    .join(''),
)
const PLUGIN = '.claude-plugin/plugin.json'
const MARKETPLACE = '.claude-plugin/marketplace.json'
const MODELS_FILE = 'config/pstack-models.md'
const CODEX_POLICY = 'agents/openai.yaml'
const LISTED = ['poteto-mode', 'interrogate', 'poteto-help']
const CATALOG_SKILL = 'poteto-help'
const MAX_DESCRIPTION = 1024
const forward = (p) => p.replaceAll('\\', '/')
const isFolder = (p) => kind(p) === 'dir'
const isFile = (p) => kind(p) === 'file'
const json = (obj) => JSON.stringify(obj) + '\n'
const hostNames = { codex: 'Codex', claude: 'Claude Code', antigravity: 'Antigravity CLI', omp: 'OMP', zcode: 'ZCode' }
export const recovery = 'Back up local files and diff them against a trusted copy. Keep personal entries or move them aside. Restore the original managed files from a matching backup only at vacant paths. Never overwrite local edits.'

export function pstackHome(home = homedir()) {
  return join(resolve(home), '.parkth1026-pstack-orca')
}

export function agentRoots(home = homedir()) {
  home = resolve(home)
  const cli = join(home, '.gemini', 'antigravity-cli')
  let agy = cli
  const link = join(cli, 'skills')
  const config = join(home, '.gemini', 'config')
  // AGY migrates its own directory. Only its documented in-profile destination is allowed.
  if (
    kind(link) === 'link' &&
    kind(join(config, '.migrated')) === 'file' &&
    kind(join(config, 'skills')) === 'dir' &&
    relative(realpathSync(link), realpathSync(join(config, 'skills'))) === ''
  )
    agy = config
  const codex =
    home === resolve(homedir()) && process.env.CODEX_HOME ? resolve(process.env.CODEX_HOME) : join(home, '.codex')
  const host = (agent, agentHome, root = agentHome) => ({
    agent,
    agentHome,
    root,
    skills: join(root, 'skills'),
    listed: LISTED,
    codexPolicy: agent === 'codex',
  })
  return [
    host('claude', join(home, '.claude'), join(pstackHome(home), 'claude-plugin')),
    host('codex', codex),
    host('antigravity', cli, agy),
    host('omp', join(home, '.omp', 'agent')),
    host('zcode', join(home, '.zcode')),
  ]
}

function checkRoot(home, { agent, agentHome, root, skills }) {
  checkDir(agentHome)
  checkDir(skills)
  if (agent === 'codex') {
    const reserved = [
      '.agents',
      '.claude',
      '.cursor',
      '.grok',
      '.gemini',
      '.omp',
      '.zcode',
      '.parkth1026-pstack-orca',
    ]
    const head = relative(home, root).split(sep)[0].toLowerCase()
    if (
      !head ||
      root
        .toLowerCase()
        .split(sep)
        .some((part) => reserved.includes(part)) ||
      root === dirname(root)
    )
      throw Error('Unsafe CODEX_HOME: ' + root)
  }
  if (agent === 'antigravity' && kind(join(home, '.gemini/config/.migrated')) !== 'file')
    throw Error('Initialize Antigravity CLI first. Migration status unknown. Run "agy agents" to check the profile.')
}

export function stubMarker(dir) {
  if (kind(dir) !== 'dir' || kind(join(dir, MARKER)) !== 'file') return null
  try {
    const value = JSON.parse(readFileSync(join(dir, MARKER), 'utf8'))
    return value?.owner === OWNER &&
      typeof value.version === 'string' &&
      isDigest(value.release) &&
      value.skill === dir.split(sep).at(-1)
      ? value
      : null
  } catch {
    return null
  }
}

export function unreadableMarker(dir) {
  return kind(dir) === 'dir' && kind(join(dir, MARKER)) !== 'none' && !stubMarker(dir)
}

function manualSkillNames(tree, listed) {
  const skillsDir = join(tree, 'skills')
  if (!isFolder(skillsDir)) return []
  const names = []
  let hasPrinciple = false
  for (const name of readdirSync(skillsDir).sort()) {
    if (listed.includes(name)) continue
    const file = join(skillsDir, name, 'SKILL.md')
    if (!isFile(file)) continue
    const fm = readFileSync(file, 'utf8').match(/^---\r?\n[\s\S]*?\r?\n---/)?.[0]
    if (!fm || !/^disable-model-invocation:\s*true\s*$/m.test(fm)) continue
    if (name.startsWith('principle-')) hasPrinciple = true
    else names.push(name)
  }
  if (hasPrinciple) names.push('principle-*')
  return names
}

function parseYamlDescription(raw) {
  const trimmed = raw.trim()
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed)
    } catch {
      return trimmed.slice(1, -1)
    }
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) return trimmed.slice(1, -1).replace(/''/g, "'")
  return trimmed
}

function formatCatalogSuffix(base, names) {
  if (!names.length) return ''
  const lead = ' Also locates manual pstack skills when the user names one: '
  const full = `${lead}${names.map((name) => `/${name}`).join(', ')}.`
  if (base.length + full.length <= MAX_DESCRIPTION) return full
  const kept = []
  for (let i = 0; i < names.length; i += 1) {
    const restAfter = names.length - i - 1
    const tail = restAfter > 0 ? `, and ${restAfter} more.` : '.'
    const candidate = `${lead}${[...kept, `/${names[i]}`].join(', ')}${tail}`
    if (base.length + candidate.length > MAX_DESCRIPTION) break
    kept.push(`/${names[i]}`)
  }
  const rest = names.length - kept.length
  if (!kept.length) return ''
  return rest > 0 ? `${lead}${kept.join(', ')}, and ${rest} more.` : `${lead}${kept.join(', ')}.`
}

function appendCatalogToDescription(frontmatter, names) {
  if (!names.length) return frontmatter
  const lines = frontmatter.split('\n')
  const start = lines.findIndex((line) => /^description:[ \t]*/.test(line))
  if (start === -1) return frontmatter
  const rawValue = lines[start].replace(/^description:[ \t]*/, '')
  let end = start + 1
  let base
  if (/^[>|][-+]?[ \t]*$/.test(rawValue)) {
    const parts = []
    while (end < lines.length && (/^[ \t]+/.test(lines[end]) || /^[ \t]*$/.test(lines[end]))) {
      const trimmed = lines[end].trim()
      if (trimmed) parts.push(trimmed)
      end += 1
    }
    base = parts.join(' ')
  } else {
    const parts = [rawValue.trim()]
    while (end < lines.length && /^[ \t]+\S/.test(lines[end])) {
      parts.push(lines[end].trim())
      end += 1
    }
    base = parts.length > 1 ? parts.filter(Boolean).join(' ') : parseYamlDescription(rawValue)
  }
  const suffix = formatCatalogSuffix(base, names)
  if (!suffix) return frontmatter
  lines.splice(start, end - start, `description: ${JSON.stringify(base + suffix)}`)
  return lines.join('\n')
}

function claudeInstructions(skill, root) {
  if (skill === CATALOG_SKILL)
    return `
4. Read help references under \`${root}/skills/poteto-help/references/\`. For recipes use the exact public link \`https://github.com/parkth1026/pstack-orca/blob/main/tree/skills/poteto-help/references/recipes.md\`.`
  if (skill === 'poteto-mode')
    return `

In claude-native mode, for a fix or feature, run \`node "${root}/runtime/check.mjs" claude role:poteto-agent\` alone before Agent. Wait for success. Start the brief with this exact line:
Read ${root}/skills/poteto-mode/worker.md before anything else.
Have the child run its role and parent checks separately. Stop before editing if either fails. Rerun the tests yourself. Compare each observed value with the test's expected value before reporting a failure. If the tool omits the numeric exit code, report that separately from the test result.`
  return ''
}

function stub(skill, frontmatter, target, { isListed, catalogNames = [], agent }) {
  if (isListed) frontmatter = frontmatter.replace(/^disable-model-invocation:.*\n/m, '')
  if (isListed && skill === CATALOG_SKILL) frontmatter = appendCatalogToDescription(frontmatter, catalogNames)
  const root = forward(target)
  const standalone = executionMode(agent, {})
  const review = ['poteto-mode', CATALOG_SKILL, 'no-comments'].includes(skill)
    ? `

In Orca only, give each worker the full absolute path for each input. Keep role checks separate from model selection. For the comment-sicko reviewer check the role with \`node "${root}/runtime/check.mjs" ${agent} role:comment-sicko\`. Select the model from \`judgment and prose\` with \`node "${root}/runtime/models.mjs" route ${agent} --role "judgment and prose" <configured choice>\`. The worker checks its own host. For poteto-agent select the model label for the requested task. Neither agent name is a model label.`
    : ''
  const adapter = standalone.endsWith('-native')
    ? `Read the verified adapter returned by the check. For ${standalone} use \`${root}/docs/harness/${agent}.md\` only. Native tasks need no setup.`
    : 'Read `' + root + '/docs/harness/orca.md` once per session.'
  const body =
    isListed && skill === CATALOG_SKILL
      ? `1. ${adapter}
2. If the user asked for another pstack skill by name, verify its unprefixed name with \`node "${root}/runtime/check.mjs" ${agent} <name>\`. Stop on failure or mismatch. Read \`${root}/skills/<name>/SKILL.md\` in full and follow it instead.
3. Otherwise read \`${root}/skills/${skill}/SKILL.md\` in full and follow it. Relative links in that file resolve from its own folder.`
      : `1. ${adapter}
2. Read \`${root}/skills/${skill}/SKILL.md\` in full and follow it. Relative links in that file resolve from its own folder.`
  return `${frontmatter}

# ${skill}

Expected host: ${agent}. Stop if your actual host differs or is unknown. From the task directory run \`node "${root}/runtime/check.mjs" ${agent} ${skill}\`. Stop on failure. Use this release only.${agent === 'claude' ? ' Invoke private commands and roles with the pstack-orca: prefix.' : ''}\nThis is a stub. pstack is installed at \`${root}\`.

${body}${review}${agent === 'claude' ? claudeInstructions(skill, root) : ''}
`
}

// Every file a stub folder holds besides the marker, by relative path. Null means install removes that file.
// Why exported: the doctor compares a stub with what install would write, so both must build it here.
export function stubFiles(skill, target, { listed = [], codexPolicy = false, agent } = {}, tree = TREE) {
  const source = readFileSync(join(tree, 'skills', skill, 'SKILL.md'), 'utf8')
  const frontmatter = source.match(/^---\r?\n[\s\S]*?\r?\n---/)?.[0]?.replace(/\r\n/g, '\n')
  if (!frontmatter) throw new Error(`skills/${skill}/SKILL.md has no frontmatter`)
  const isListed = listed.includes(skill)
  // Why: Codex ignores `disable-model-invocation`; its own policy file keeps a manual skill manual.
  // Why the frontmatter alone: a skill may quote that line in its body.
  const manual = codexPolicy && !isListed && /^disable-model-invocation:\s*true\s*$/m.test(frontmatter)
  const catalogNames = isListed && skill === CATALOG_SKILL ? manualSkillNames(tree, listed) : []
  return {
    'SKILL.md': stub(skill, frontmatter, target, { isListed, catalogNames, agent }),
    [CODEX_POLICY]: manual ? 'policy:\n  allow_implicit_invocation: false\n' : null,
  }
}

const skillFile = /^skills\/([a-z0-9][a-z0-9-]*)\/(SKILL\.md|\.parkth1026-pstack-orca\.json|agents\/openai\.yaml)$/
const roleFile = /^agents\/(poteto-agent|comment-sicko)\.(md|toml)$/

export function registry(home) {
  const base = pstackHome(home)
  if (checkDir(base) === 'none') return { hosts: [], entries: {} }
  const path = join(base, HOSTS)
  const bytes = readOptional(path)
  if (!bytes) {
    if (readdirSync(base).length) throw Error('Unmanaged bundle: ' + base)
    return { hosts: [], entries: {} }
  }
  const state = JSON.parse(bytes)
  const roots = agentRoots(home)
  if (
    state?.owner !== OWNER ||
    state.schema !== 2 ||
    !Array.isArray(state.hosts) ||
    !isDigest(state.release) ||
    typeof state.version !== 'string' ||
    new Set(state.hosts).size !== state.hosts.length
  )
    throw Error('Invalid host registry: ' + path)
  for (const id of state.hosts) {
    const host = roots.find((x) => x.agent === id)
    const entry = state.entries?.[id]
    if (
      !host ||
      entry?.root !== host.root ||
      !entry.files ||
      typeof entry.files !== 'object' ||
      Array.isArray(entry.files)
    )
      throw Error('Missing or changed host root: ' + id)
    for (const [key, hash] of Object.entries(entry.files)) {
      if (!isDigest(hash) || !(skillFile.test(key) || roleFile.test(key) || (id === 'claude' && [PLUGIN, MARKETPLACE].includes(key))))
        throw Error('Invalid host inventory: ' + key)
    }
    if (entry.startup !== undefined && (id !== 'claude' || !Array.isArray(entry.startup) ||
        !entry.startup.every(k => typeof k === 'string')))
      throw Error('Invalid Claude startup registration: ' + path)
  }
  return { ...state, checksum: digest(bytes) }
}

export function sharedConflicts(home, names) {
  const hits = []
  for (const root of ['.claude/skills', '.agents/skills']) {
    const path = join(home, root)
    if (!existsSync(path)) continue
    for (const name of names) if (kind(join(path, name)) !== 'none') hits.push(join(path, name))
  }
  for (const role of ['poteto-agent', 'comment-sicko']) {
    const file = join(home, '.claude/agents', role + '.md')
    if (kind(file) !== 'none') hits.push(file)
  }
  return hits
}

function expectedFiles(host, release, tree, skills, prior) {
  const { agent, root } = host
  const files = new Map()
  const skipped = []
  const skippedRoles = []
  if (agent === 'claude') {
    if (
      !prior &&
      kind(root) !== 'none' &&
      readdirSync(root).some(
        (name) =>
          !['skills', 'agents'].includes(name) ||
          kind(join(root, name)) !== 'dir' ||
          readdirSync(join(root, name)).length,
      )
    )
      throw Error('Unmanaged Claude plugin: ' + root + '. ' + recovery)
    const author = { name: 'parkth1026' }
    const plugin = { name: 'pstack-orca', version: pluginVersion, description: 'Private pstack skills and agents for Claude Code' }
    files.set(PLUGIN, json({ ...plugin, author }))
    files.set(MARKETPLACE, json({
      name: market, owner: author, description: plugin.description,
      plugins: [{ ...plugin, source: './' }],
    }))
  }
  for (const skill of skills) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(skill)) throw Error('Invalid skill: ' + skill)
    const prefix = 'skills/' + skill + '/'
    const folder = join(root, prefix)
    if (!prior?.[prefix + MARKER] && kind(folder) !== 'none') {
      if (agent === 'claude') throw Error('Unmanaged Claude skill: ' + folder + '. ' + recovery)
      skipped.push(skill)
      continue
    }
    checkDir(folder)
    const rendered = stubFiles(skill, release.releaseRoot, host, tree)
    for (const [key, content] of Object.entries(rendered)) {
      if (content !== null) files.set(prefix + key, content)
      else if (!prior?.[prefix + key] && kind(join(folder, key)) !== 'none')
        throw Error('Unmanaged policy: ' + join(folder, key) + '. ' + recovery)
    }
    files.set(
      prefix + MARKER,
      json({ owner: OWNER, agent, version: release.version, release: release.release, skill }),
    )
  }
  const roles = roleFiles(agent, tree, release.releaseRoot)
  for (const [key, text] of Object.entries(roles)) {
    const file = managedPath(agent, root, key)
    checkDir(dirname(file))
    const shadow = agent === 'antigravity' && hasNestedAgent(file)
    if (shadow && prior?.[key]) throw Error('Ambiguous Antigravity role: ' + file + '. ' + recovery)
    if (shadow || (!prior?.[key] && kind(file) !== 'none')) {
      if (agent === 'claude') throw Error('Unmanaged Claude role: ' + file + '. ' + recovery)
      skippedRoles.push(key)
    } else files.set(key, text)
  }
  return { files, skipped, skippedRoles, roleCount: Object.keys(roles).length - skippedRoles.length }
}

function removeEmptyParents(changes, roots) {
  const dirs = new Set()
  for (const { path, after } of changes) {
    if (after) continue
    for (let d = dirname(path); !roots.has(d) && d !== dirname(d); d = dirname(d)) dirs.add(d)
  }
  for (const d of [...dirs].sort((a, b) => b.length - a.length)) {
    try {
      emptyDir(d)
    } catch {
      /* Nonessential cleanup cannot invalidate a completed deployment. */
    }
  }
}

function compareVersions(previous, target) {
  const installed = previous.hosts.length > 0
  const releaseMatch = installed ? previous.release === target.release : null
  const rendererMatch = installed ? previous.renderer === target.renderer : null
  return {
    installedRelease: installed ? previous.release : null,
    targetRelease: target.release ?? null,
    installedVersion: installed ? previous.version : null,
    targetVersion: target.version ?? null,
    installedPluginVersion: installed ? previous.pluginVersion ?? 'unknown' : null,
    targetPluginVersion: target.pluginVersion ?? null,
    releaseMatch,
    rendererMatch,
    upgradeAvailable: installed && (!releaseMatch || !rendererMatch),
  }
}

function verifyInstalledRelease(root, release) {
  try {
    verifyRelease(root, release)
  } catch (error) {
    throw Error(error.message + '. ' + recovery, { cause: error })
  }
}

function deploy({ home = homedir(), tree = TREE, dryRun = false, only, onImpact } = {}, remove = false) {
  home = resolve(home)
  const target = pstackHome(home)
  const all = agentRoots(home)
  const selected = all.filter((h) => !only || only.includes(h.agent))
  if (only?.some((name) => !all.some((h) => h.agent === name))) throw Error('Unknown agent')
  const previous = registry(home)
  const hosts = new Set(previous.hosts)
  const changes = []
  const agents = []
  const roles = []
  const entries = {}
  const hostChanges = new Map()
  if (!remove) {
    for (const host of selected) {
      if (kind(host.agentHome) !== 'none') hosts.add(host.agent)
      else if (only || hosts.has(host.agent))
        throw Error(`${hostNames[host.agent]} profile missing: ${host.agentHome}. Start ${hostNames[host.agent]} and sign in or check --home.`)
    }
    if (!hosts.size)
      throw Error('No supported host profiles found under ' + home + '. Start a supported host and sign in, then check --home and --agent.')
  }
  const release = remove
    ? { ...previous, releaseRoot: previous.release && join(target, 'releases', previous.release) }
    : prepare(tree, target)
  const skills = remove ? [] : readdirSync(join(tree, 'skills')).sort()
  if (!remove) {
    const conflicts = sharedConflicts(home, skills)
    if (conflicts.length)
      throw Error(
        'Shared or legacy entries need review (' +
          conflicts.length +
          '): ' +
          conflicts.slice(0, 3).join(', ') +
          '. Run node scripts/legacy-audit.mjs',
      )
  }
  const scope = all.filter(h => selected.includes(h) || previous.hosts.includes(h.agent))
  for (const host of remove ? selected : scope) {
    const { agent, root } = host
    const report = { agent, root: host.skills, placed: 0, added: 0, skipped: [], orphans: [] }
    if (!hosts.has(agent)) {
      agents.push(remove ? { agent, root: host.skills, removed: 0 } : { ...report, status: 'not-installed' })
      continue
    }
    checkRoot(home, host)
    if (!remove && kind(host.agentHome) !== 'dir')
      throw Error(`${hostNames[agent]} profile missing: ${host.agentHome}. Restore the registered profile or check --home.`)
    const prior = previous.hosts.includes(agent) ? previous.entries[agent].files : undefined
    const planned = remove ? { files: new Map() } : expectedFiles(host, release, tree, skills, prior)
    const changed = new Set()
    hostChanges.set(agent, changed)
    const plan = (key, text) => {
      const count = changes.length
      try {
        planChange(changes, managedPath(agent, root, key), text, prior?.[key])
      } catch (error) {
        throw Error(error.message + '. ' + recovery, { cause: error })
      }
      if (changes.length > count) changed.add(key)
    }
    const hashes = {}
    for (const [key, text] of planned.files) {
      plan(key, text)
      hashes[key] = digest(text)
      if (key.endsWith('/' + MARKER)) {
        report.placed++
        if (!prior?.[key]) report.added++
      }
    }
    let removed = 0,
      roleRemovals = 0
    for (const key of Object.keys(prior ?? {})) {
      if (planned.files.has(key)) continue
      plan(key, null)
      if (!changed.has(key)) continue
      if (roleFile.test(key)) roleRemovals++
      if (key.endsWith('/' + MARKER)) {
        removed++
        report.orphans.push({ skill: key.split('/')[1], outcome: 'removed' })
      }
    }
    if (remove) {
      hosts.delete(agent)
      agents.push({ agent, root: host.skills, removed })
      roles.push({ agent, dir: managedPath(agent, root, 'agents'), removed: roleRemovals })
    } else {
      if (!report.placed)
        throw Error('No skills can be installed under ' + host.skills + '. ' + recovery)
      const updated = new Set()
      for (const key of changed) {
        const skill = key.match(skillFile)?.[1]
        const marker = 'skills/' + skill + '/' + MARKER
        if (skill && prior?.[marker] && hashes[marker]) updated.add(skill)
      }
      report.updated = updated.size
      report.mode = executionMode(agent)
      report.conflicts = [
        ...planned.skipped.map(skill => join(host.skills, skill)),
        ...planned.skippedRoles.map(key => managedPath(agent, root, key)),
      ]
      entries[agent] = { root, files: hashes }
      agents.push({ ...report, status: 'ok', skipped: planned.skipped })
      roles.push({
        agent, dir: managedPath(agent, root, 'agents'), placed: planned.roleCount,
        changed: [...changed].filter(key => roleFile.test(key)).length, skipped: planned.skippedRoles,
      })
    }
  }
  if (remove) for (const id of hosts) entries[id] = previous.entries[id]
  const claude = selected.find(h => h.agent === 'claude')
  const owned = previous.entries.claude?.startup
  let claudeSettings
  if (claude && (remove ? previous.hosts.includes('claude') : hosts.has('claude'))) {
    const plan = planClaudeSettings(home, claude.root, remove ? 'uninstall' : 'install', owned)
    const { path, registered } = plan
    for (const change of plan.changes) {
      changes.push(change)
      hostChanges.get('claude').add(change.path)
    }
    if (!remove && plan.owned.length) entries.claude.startup = plan.owned
    const files = plan.changes.map(change => change.path)
    claudeSettings = { path, wasRegistered: plan.wasRegistered, registeredAfter: registered,
      files, action: files.length ? (remove ? 'remove' : 'add') : 'keep' }
  } else if (!remove && entries.claude && owned) entries.claude.startup = owned
  const result = {
    home: target,
    pluginVersion,
    releaseRoot: release.releaseRoot,
    version: release.version,
    agents,
    roles,
    dryRun,
    only,
    claudeSettings: claudeSettings && { ...claudeSettings, registered: dryRun ? claudeSettings.wasRegistered : claudeSettings.registeredAfter },
  }
  if (hosts.has('claude')) result.claudePlugin = join(target, 'claude-plugin')
  checkDir(join(target, 'config'))
  const config = join(target, MODELS_FILE)
  if (!['file', 'none'].includes(kind(config))) throw Error('Unsafe private config: ' + config)
  if (!remove && hosts.size) result.models = isFile(config) ? 'present' : 'missing'
  if (remove)
    Object.assign(result, {
      keptHome: hosts.size > 0,
      keptModels: kind(config) === 'file',
      retainedReleases: Boolean(previous.release),
    })
  const state = {
    schema: 2,
    owner: OWNER,
    renderer: remove ? previous.renderer : renderer,
    pluginVersion: remove ? previous.pluginVersion : pluginVersion,
    release: release.release,
    version: release.version,
    hosts: [...hosts],
    entries,
  }
  const count = changes.length
  if (previous.hosts.length || hosts.size) planChange(changes, join(target, HOSTS), json(state), previous.checksum)
  const publishRelease = !remove && checkDir(release.releaseRoot) !== 'dir'
  if (!remove && !publishRelease) verifyInstalledRelease(release.releaseRoot, release.release)
  result.impact = {
    ...compareVersions(previous, state),
    claudeSettings,
    registryChanged: changes.length > count,
    publishRelease,
    hosts: scope.map(host => {
      const { agent } = host
      const registered = previous.hosts.includes(agent)
      const requested = selected.includes(host)
      const filesChanged = hostChanges.get(agent)?.size ?? 0
      const affected = filesChanged > 0 || registered !== hosts.has(agent)
      let reason = 'managed files differ'
      if (remove && !requested) reason = 'outside removal scope'
      else if (remove) reason = registered ? 'remove registration' : 'not registered'
      else if (!registered) reason = affected ? 'new registration' : 'profile missing'
      else if (!affected) reason = 'identical files'
      else if (previous.release !== state.release) reason = 'shared release changed'
      else if (previous.renderer !== state.renderer) reason = 'renderer changed'
      return { agent, requested, registered, affected, filesChanged, reason }
    }),
  }
  if (dryRun) return result
  onImpact?.(result.impact)
  if (!changes.length && !publishRelease) return result
  mkdirSync(target, { recursive: true })
  const lock = join(target, '.install.lock')
  writeFileSync(lock, String(process.pid), { flag: 'wx' })
  try {
    const current = readOptional(join(target, HOSTS))
    if ((current ? digest(current) : undefined) !== previous.checksum)
      throw Error('Registry changed during installation')
    if (!remove) {
      mkdirSync(join(target, 'config'), { recursive: true })
      publish(release)
    }
    commit(changes)
    removeEmptyParents(changes, new Set(all.flatMap((h) => [h.agentHome, h.root, h.skills, managedPath(h.agent, h.root, 'agents')])))
  } finally {
    rmSync(lock)
  }
  return result
}

export function install(options) {
  return deploy(options)
}
export function uninstall(options) {
  return deploy(options, true)
}

export function autoUpdate({ home = homedir(), tree = TREE } = {}) {
  const state = registry(home)
  if (!state.hosts.length) return null
  const incoming = prepare(tree, pstackHome(home))
  if (state.renderer !== renderer || state.release !== incoming.release) return install({ home, tree, only: [] })
  verifyInstalledRelease(incoming.releaseRoot, state.release)
  return null
}

function fileIssue(entry, key, agent) {
  const path = managedPath(agent, entry.root, key)
  try {
    checkDir(dirname(path))
    if (agent === 'antigravity' && key.startsWith('agents/') && hasNestedAgent(path)) return 'ambiguous'
    if (kind(path) === 'none') return 'missing'
    if (!entry.files[key]) return 'unmanaged'
    return digest(readOptional(path)) === entry.files[key] ? null : 'modified'
  } catch {
    return 'unsafe or unreadable'
  }
}

function manifestIssue(agent, entry) {
  if (agent !== 'claude') return null
  return fileIssue(entry, PLUGIN) || (entry.files[MARKETPLACE] && fileIssue(entry, MARKETPLACE))
}

export function nativeRoleStatus(agent, entry, releaseRoot, manifest = manifestIssue(agent, entry)) {
  const files = roleFiles(agent, releaseRoot, releaseRoot)
  const keys = Object.keys(files).sort()
  if (!keys.length) return null
  const valid = []
  const issues = {}
  const paths = {}
  for (const key of keys) {
    const name = (agent === 'claude' ? 'pstack-orca:' : '') + key.slice('agents/'.length, key.lastIndexOf('.'))
    const issue = manifest ? 'plugin manifest ' + manifest : fileIssue(entry, key, agent)
    if (issue) issues[name] = issue
    else if (entry.files[key] !== digest(files[key])) issues[name] = 'outdated'
    else valid.push(name)
    if (issues[name]) paths[name] = managedPath(agent, entry.root, manifest ? PLUGIN : key)
  }
  return { valid, expected: keys.length, issues, paths }
}

export function nativeRoleCount(roles) {
  return roles ? roles.valid.length + '/' + roles.expected + ' native roles' : 'native roles N/A'
}

function hostStatus(host, entry, releaseRoot, skills, versions) {
  const { agent } = host
  const result = {
    agent, root: host.skills, registered: !!entry, placed: 0,
    installedVersion: entry ? versions.installedVersion : null,
    checkoutVersion: versions.targetVersion,
    installedPluginVersion: entry ? versions.installedPluginVersion : null,
    checkoutPluginVersion: versions.targetPluginVersion,
    upgradeAvailable: !!entry && versions.upgradeAvailable,
    mode: executionMode(agent),
    installed: 'no', loaded: 'unknown', executable: 'not checked', delegation: 'not checked',
    conflicts: [],
  }
  if (!entry) return result
  result.orca = agent === 'zcode' ? 'source only' : 'not checked'
  const manifest = manifestIssue(agent, entry)
  const issues = {}
  if (manifest) {
    issues.manifest = manifest
    result.conflicts.push(join(entry.root, PLUGIN))
  } else {
    for (const skill of skills) {
      const prefix = 'skills/' + skill + '/'
      for (const key of [prefix + MARKER, prefix + 'SKILL.md', prefix + CODEX_POLICY]) {
        const issue = fileIssue(entry, key, agent)
        if (key.endsWith(CODEX_POLICY) && !entry.files[key] && issue === 'missing') continue
        if (issue) {
          issues[skill] ??= issue
          result.conflicts.push(join(entry.root, key))
        }
      }
      if (!issues[skill]) result.placed++
    }
  }
  result.skillIssues = issues
  result.nativeRoles = nativeRoleStatus(agent, entry, releaseRoot, manifest)
  if (!manifest) result.conflicts.push(...Object.values(result.nativeRoles?.paths ?? {}))
  result.installed = result.conflicts.length ? 'partial' : 'yes'
  if (result.conflicts.length) result.recovery = recovery
  return result
}

export function status({ home = homedir(), only, tree = TREE } = {}) {
  const state = registry(home)
  const target = pstackHome(home)
  const releaseRoot = state.hosts.length ? join(target, 'releases', state.release) : null
  if (releaseRoot) verifyInstalledRelease(releaseRoot, state.release)
  const versions = compareVersions(state, { ...prepare(tree, target), renderer, pluginVersion })
  const skills = releaseRoot ? readdirSync(join(releaseRoot, 'skills')).sort() : []
  const extraSkills = TEAM_KIT_SKILLS.filter((name) => skills.includes(name))
  const claudePlugin = state.hosts.includes('claude') && (!only || only.includes('claude')) ? join(target, 'claude-plugin') : undefined
  const config = join(target, MODELS_FILE)
  if (releaseRoot) checkDir(dirname(config))
  return {
    home: target,
    pluginVersion,
    ...versions,
    checkoutVersion: versions.targetVersion,
    checkoutRelease: versions.targetRelease,
    models: releaseRoot ? ({ file: 'present', none: 'missing' }[kind(config)] ?? 'unsafe') : null,
    version: state.hosts.length ? state.version : null,
    releaseRoot,
    bundle: {
      skills: skills.length,
      pstackSkills: skills.length - extraSkills.length,
      extraSkills,
      roles: releaseRoot
        ? readdirSync(join(releaseRoot, 'agents'))
            .filter((f) => f.endsWith('.md'))
            .sort()
            .map((f) => f.slice(0, -3))
        : [],
    },
    claudePlugin,
    claudeSettings: claudePlugin && claudeStartup(home, claudePlugin),
    agents: agentRoots(home)
      .filter((h) => !only || only.includes(h.agent))
      .map((h) => hostStatus(h, state.hosts.includes(h.agent) && state.entries[h.agent], releaseRoot, skills, versions)),
  }
}

export function upgradeHint({ agents, home }) {
  const outdated = agents.filter(a => a.upgradeAvailable)
  if (!outdated.length) return null
  const flags = outdated.map(a => '--agent ' + a.agent).join(' ')
  const profile = dirname(home)
  const command = 'node scripts/place.mjs install ' + flags + (profile === homedir() ? '' : ` --home "${profile}"`)
  const lines = ['Upgrade available. Run these commands from the plugin directory to update all registered hosts.']
  if (outdated.some(a => a.conflicts.length))
    lines.push('Review conflicts in "pstack: Show installed skills and native roles" before applying changes.')
  lines.push('Preview: ' + command + ' --dry-run', 'Apply after reviewing the preview: ' + command)
  return lines.join('\n')
}

function statusLine(entry, bundle) {
  const version = (name, plugin) => name ? `plugin ${plugin}, upstream ${name.split('\n')[0]}` : 'none'
  const current = version(entry.installedVersion, entry.installedPluginVersion)
  const checkout = version(entry.checkoutVersion, entry.checkoutPluginVersion)
  const upgrade = entry.registered ? (entry.upgradeAvailable ? 'available' : 'current') : 'N/A'
  const state = `mode ${entry.mode}, installed ${entry.installed} (${current}), checkout ${checkout}, upgrade ${upgrade}, loaded ${entry.loaded}, executable ${entry.executable}, delegation ${entry.delegation}`
  if (!entry.registered) return entry.agent + ': not registered, ' + state
  const roles = entry.nativeRoles
  const count = nativeRoleCount(roles)
  const issues = Object.entries({ ...entry.skillIssues, ...roles?.issues })
  const details = issues.slice(0, 5).map(([name, reason]) => name + ' (' + reason + ')')
  if (issues.length > 5) details.push('+' + (issues.length - 5) + ' more')
  const routing = entry.mode.endsWith('-native') ? ', standalone ' + hostNames[entry.agent]
    : entry.agent === 'zcode' ? ', Orca source only' : ''
  return entry.agent + ': ' + entry.placed + '/' + bundle.skills + ' skills, ' + count +
    routing + ', ' + state + (details.length ? ' | ' + details.join(', ') : '')
}

function releaseLine(info) {
  const match = info.rendererMatch === null ? 'N/A' : info.rendererMatch ? 'yes' : 'no'
  return `Installed release ${info.installedRelease ?? 'none'}, target release ${info.targetRelease ?? 'none'}, renderer match ${match}`
}

export function summarizeImpact(impact) {
  const lines = ['Impact', releaseLine(impact)]
  if (impact.publishRelease) lines.push('Publish the private release.')
  if (impact.registryChanged) lines.push('Update the private registry.')
  if (impact.claudeSettings) {
    const { action, path, files } = impact.claudeSettings
    lines.push(`Claude Code: ${action} private directory registration (extraKnownMarketplaces, enabledPlugins) in ${files.join(', ') || path}`)
  }
  for (const host of impact.hosts) {
    const scope = host.registered ? 'already registered' : 'not registered'
    lines.push(`${host.agent}: ${host.affected ? 'affected' : 'unchanged'} (${scope}, ${host.reason}, ${host.filesChanged} file changes)`)
  }
  return lines.join('\n')
}

export function summarize(result, { includeImpact = true, inOrca = false } = {}) {
  const agents = inOrca ? result.agents.map(entry => ({ ...entry, mode: 'orca' })) : result.agents
  const lines = [`pstack home: ${result.home} (plugin ${result.pluginVersion}${result.version ? `, upstream ${result.version.split('\n')[0]}` : ''})`]
  if (result.bundle) {
    lines.push(releaseLine(result))
    const hint = upgradeHint(result)
    if (hint) lines.push(hint)
  }
  if (result.impact && includeImpact) lines.unshift(summarizeImpact(result.impact))
  if (result.bundle && result.releaseRoot) {
    const { pstackSkills, extraSkills, roles } = result.bundle
    const extra = extraSkills.length ? ' + ' + extraSkills.length + ' cursor-team-kit (' + extraSkills.join(', ') + ')' : ''
    lines.push(pstackSkills + ' pstack skills' + extra + ', ' + roles.length + ' role definitions (' + roles.join(', ') + ')')
    lines.push('Installed files only. Host invocation and model availability are not tested here.')
  }
  if (result.dryRun) lines.unshift('Dry run: nothing was written.')
  const split = ({ added, updated }) => {
    const parts = [added > 0 && `${added} new`, updated > 0 && `${updated} updated`].filter(Boolean)
    return parts.length ? ` (${parts.join(', ')})` : ''
  }
  const removed = result.dryRun ? 'would be removed' : 'removed'
  for (const entry of agents) {
    if (result.bundle) lines.push(statusLine(entry, result.bundle))
    else if (entry.status === 'not-installed') lines.push(`${entry.agent}: agent not found, nothing placed`)
    else if (entry.status === 'blocked')
      lines.push(`${entry.agent}: ${entry.root} is not a folder, nothing placed`)
    else if ('removed' in entry) lines.push(`${entry.agent}: ${entry.removed} skills ${removed}`)
    else {
      const orphans = (outcome) =>
        (entry.orphans ?? []).filter((orphan) => orphan.outcome === outcome).map(({ skill }) => skill)
      const parts = [
        orphans('removed').length > 0 && `${orphans('removed').length} ${removed}`,
        ...orphans('kept-folder').map(
          (skill) => `${result.dryRun ? 'would keep' : 'kept'} ${skill} folder, which holds your own files`,
        ),
        ...orphans('failed').map((skill) => `kept ${skill}, could not remove it`),
        entry.skipped?.length > 0 && `kept your own ${entry.skipped.join(', ')}`,
      ]
      lines.push([`${entry.agent}: ${entry.placed} skills${split(entry)}`, ...parts.filter(Boolean)].join(', '))
    }
    if (entry.conflicts?.length) lines.push('  Check ' + entry.conflicts.join('\n  Check '), recovery)
  }
  for (const role of result.roles ?? []) {
    if (role.status === 'not-installed') continue
    if ('removed' in role) {
      if (role.removed > 0) lines.push(`${role.agent} roles: ${role.removed} ${removed}`)
    } else {
      const skip = role.skipped?.length ? `, kept your own ${role.skipped.join(', ')}` : ''
      lines.push(`${role.agent} roles: ${role.placed} managed, ${role.changed} file changes (${role.dir})${skip}`)
    }
  }
  if (result.keptHome) lines.push('kept the pstack home, which the other agents still read')
  if (result.keptModels) lines.push(`kept your model choices: ${join(result.home, MODELS_FILE)}`)
  if (result.claudePlugin && result.claudeSettings && !result.dryRun &&
      !result.agents.find(a => a.agent === 'claude')?.conflicts?.length)
    lines.push(startupHint(result.claudeSettings))
  if (result.models && !result.dryRun) {
    const active = agents.filter(a => (a.registered || a.status === 'ok') && !a.conflicts.length &&
      (a.agent !== 'claude' || result.claudeSettings?.registered))
    const orca = active.filter(a => a.mode === 'orca')
    if (orca.length) {
      lines.push('In Orca open a new chat. Use help, check settings before delegation, then start a task.')
      for (const { agent } of orca) {
        const prefix = agent === 'claude' ? '/pstack-orca:' : agent === 'codex' ? '$' : '/'
        lines.push(`  ${hostNames[agent]}: ${prefix}poteto-help  ${prefix}setup-pstack  ${prefix}poteto-mode <goal and check>`)
      }
    }
    const native = {
      'codex-native': '$poteto-mode',
      'claude-native': '/pstack-orca:poteto-mode',
      'antigravity-native': '/poteto-mode',
    }
    for (const { agent, mode } of active) {
      const command = native[mode]
      if (command)
        lines.push(`Standalone ${hostNames[agent]}: open a new session outside Orca and type ${command} <goal and check>. No setup required.`)
    }
    const catalog = active.filter(a => a.mode === 'catalog')
    if (result.models === 'unsafe') lines.push('Unsafe model settings path. Check the private configuration directory.')
    else if (catalog.length) {
      const commands = ['/setup-pstack']
      if (active.some(a => a.agent === 'claude')) commands.push('/pstack-orca:setup-pstack (Claude Code in Orca only)')
      const hint = result.models === 'missing'
        ? 'Before delegation, review the recommended budget once with '
        : 'Model settings found. Verify or change them with '
      lines.push('Orca or catalog-based sessions only: ' + hint + commands.join(' or ') + '.')
    }
  }
  if (result.retainedReleases) lines.push('Retained private releases for rollback.')
  return lines.join('\n')
}
