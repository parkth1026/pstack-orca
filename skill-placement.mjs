// Places pstack on this machine: one full copy in the pstack home, and one stub per skill in each agent's skills folder.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installAgentRoles, uninstallAgentRoles } from './agent-placement.mjs'

const TREE = join(dirname(fileURLToPath(import.meta.url)), 'tree')
const MARKER = '.pstack-orca.json'
const MODELS_FILE = 'pstack-models.md'
const CODEX_POLICY = 'agents/openai.yaml'
// Rename isolation to avoid colliding with parking-agents-manual skills (tdd, teach, unslop).
const SKILL_ALIASES = { tdd: 'pstack-tdd', teach: 'pstack-teach', unslop: 'pstack-unslop' }
const REVERSE_ALIASES = Object.fromEntries(Object.entries(SKILL_ALIASES).map(([k, v]) => [v, k]))
export const placedSkillName = (skill) => SKILL_ALIASES[skill] ?? skill
export const sourceSkillName = (placed) => REVERSE_ALIASES[placed] ?? placed
// Why: pstack keeps every skill but setup-pstack typed-only so 59 skill descriptions stay out of every session
// (cursor/plugins#506). Listing these three in every agent's stubs lets poteto-mode and interrogate load directly from
// the user's words, and lets poteto-help route any other manual pstack skill by name without bloating the skill list.
// tree/ keeps pstack's original frontmatter unchanged.
const LISTED = ['poteto-mode', 'interrogate', 'poteto-help']
const CATALOG_SKILL = 'poteto-help'
const MAX_DESCRIPTION = 1024

// Verified 5-host skill roots: Claude reads ~/.claude/skills only; Codex, Antigravity, OMP and ZCode all read ~/.agents/skills.
export function agentRoots(home = homedir()) {
  return [
    { agent: 'claude', agentHome: join(home, '.claude'), skills: join(home, '.claude', 'skills'), listed: LISTED },
    { agent: 'codex', agentHome: join(home, '.codex'), skills: join(home, '.agents', 'skills'), listed: LISTED, codexPolicy: true },
    { agent: 'antigravity', agentHome: join(home, '.gemini'), skills: join(home, '.agents', 'skills'), listed: LISTED, codexPolicy: true },
    { agent: 'omp', agentHome: join(home, '.omp', 'agent'), skills: join(home, '.agents', 'skills'), listed: LISTED, codexPolicy: true },
    { agent: 'zcode', agentHome: join(home, '.zcode'), skills: join(home, '.agents', 'skills'), listed: LISTED, codexPolicy: true }
  ]
}

function chosenRoots(home, only) {
  return agentRoots(home).filter(({ agent }) => !only || only.includes(agent))
}

export function pstackHome(home = homedir()) {
  return join(resolve(home), '.pstack-orca')
}

const forward = (path) => path.split('\\').join('/')

// Why lstat: a link, even a dangling one, is the user's own entry and must not be followed or replaced.
function entryKind(path) {
  try {
    const stat = lstatSync(path)
    return stat.isSymbolicLink() ? 'link' : stat.isDirectory() ? 'dir' : 'file'
  } catch {
    return 'none'
  }
}

function isFile(path) {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function isFolder(path) {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

// Whether two paths reach one entry. Two spellings of a name do, where the file system ignores case.
function sameEntry(path, other) {
  try {
    const [one, two] = [lstatSync(path, { bigint: true }), lstatSync(other, { bigint: true })]
    return one.ino === two.ino && one.dev === two.dev
  } catch {
    return false
  }
}

// The marker a folder holds: undefined when it has none, null when the file is there and is not one install writes.
// Install writes a plain object with `version` and `skill`, and before the marker recorded the name, `version` alone.
function readMarker(dir) {
  const kind = entryKind(join(dir, MARKER))
  if (kind === 'none') return undefined
  try {
    const marker = kind === 'file' ? JSON.parse(readFileSync(join(dir, MARKER), 'utf8')) : null
    if (marker === null || typeof marker !== 'object' || Array.isArray(marker)) return null
    return typeof ('skill' in marker ? marker.skill : marker.version) === 'string' ? marker : null
  } catch {
    return null
  }
}

// The skills of the installed copy: the names a marker with no `skill` can stand for.
function copySkills(target) {
  return isFolder(join(target, 'skills')) ? readdirSync(join(target, 'skills')).map(placedSkillName) : []
}

// The one ownership test: the marker of a folder that is the installer's, or null for an entry that is the user's.
// The folder is the installer's when it is a real directory, not a link, whose marker names that folder's skill.
// `installed` is the list of skills in the installed copy. Install adds the skills it is about to place.
// Why exported: the doctor counts as a stub exactly what install and uninstall would touch.
export function stubMarker(dir, installed = []) {
  const marker = entryKind(dir) === 'dir' ? readMarker(dir) : null
  if (!marker) return null
  const name = basename(dir)
  const alike = (other) => other.toLowerCase() === name.toLowerCase()
  // Why a marker with no `skill` counts under the name of an installed skill alone: installs before the marker
  // recorded the name wrote the version alone, and those stubs must stay updatable and removable until the next
  // install names them. Under any other name the folder is a copy the user made of such a stub.
  const skill = 'skill' in marker ? marker.skill : installed.includes(name) ? name : installed.find(alike)
  if (skill === undefined || !alike(skill)) return null
  // Why the same entry, and not the same name without case: where the file system ignores case, a folder keeps the
  // spelling it was first given while install reaches it, and marks it, by the tree's spelling. Where it does not,
  // `TDD` whose marker says `tdd` is a copy the user made, which install never writes to and so must not own.
  return skill === name || sameEntry(dir, join(dirname(dir), skill)) ? marker : null
}

// A folder that holds a marker file install did not write. It stays the user's; the doctor alone reports it.
export function unreadableMarker(dir) {
  return entryKind(dir) === 'dir' && readMarker(dir) === null
}

function hasStubs(root, installed, counts = () => true) {
  return isFolder(root) && readdirSync(root).some((name) => counts(name) && stubMarker(join(root, name), installed))
}

function removeIfEmpty(dir) {
  try {
    if (entryKind(dir) === 'dir' && readdirSync(dir).length === 0) rmdirSync(dir)
  } catch {
    // Someone else is using the folder; leaving it is harmless.
  }
}

// Removes what install wrote in a stub folder and says whether the folder itself went.
// Why file by file: a note the user added inside a stub folder is theirs, so the folder stays if it is not empty.
function removeStub(dir) {
  for (const file of ['SKILL.md', MARKER, CODEX_POLICY]) rmSync(join(dir, file), { force: true })
  removeIfEmpty(join(dir, dirname(CODEX_POLICY)))
  removeIfEmpty(dir)
  return entryKind(dir) === 'none'
}

// Whether removeStub would leave the folder: it holds an entry install did not write. A dry run asks this.
function holdsOthers(dir) {
  const [folder, file] = CODEX_POLICY.split('/')
  return readdirSync(dir).some((name) => {
    if (name === 'SKILL.md' || name === MARKER) return false
    return name !== folder || entryKind(join(dir, name)) !== 'dir' || readdirSync(join(dir, name)).some((inner) => inner !== file)
  })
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
    else names.push(placedSkillName(name))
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

function stub(skill, frontmatter, target, { isListed, catalogNames = [], placedName = placedSkillName(skill) }) {
  if (placedName !== skill) frontmatter = frontmatter.replace(/^name:[ \t]*.*$/m, `name: ${placedName}`)
  if (isListed) frontmatter = frontmatter.replace(/^disable-model-invocation:.*\n/m, '')
  if (isListed && skill === CATALOG_SKILL) frontmatter = appendCatalogToDescription(frontmatter, catalogNames)
  const root = forward(target)
  const body =
    isListed && skill === CATALOG_SKILL
      ? `1. Read \`${root}/docs/harness/orca.md\` once per session.
2. If the user asked for another pstack skill by name (such as \`/pstack-unslop\` or \`/correct\`), read \`${root}/skills/<name>/SKILL.md\` in full and follow it instead.
3. Otherwise read \`${root}/skills/${skill}/SKILL.md\` in full and follow it. Relative links in that file resolve from its own folder.`
      : `1. Read \`${root}/docs/harness/orca.md\` once per session.
2. Read \`${root}/skills/${skill}/SKILL.md\` in full and follow it. Relative links in that file resolve from its own folder.`
  return `${frontmatter}

# ${placedName}

This is a stub. pstack is installed at \`${root}\`.

${body}
`
}

// Every file a stub folder holds besides the marker, by relative path. Null means install removes that file.
// Why exported: the doctor compares a stub with what install would write, so both must build it here.
export function stubFiles(skill, target, { listed = [], codexPolicy = false } = {}, tree = TREE) {
  const source = readFileSync(join(tree, 'skills', skill, 'SKILL.md'), 'utf8')
  const frontmatter = source.match(/^---\r?\n[\s\S]*?\r?\n---/)?.[0]?.replace(/\r\n/g, '\n')
  if (!frontmatter) throw new Error(`skills/${skill}/SKILL.md has no frontmatter`)
  const isListed = listed.includes(skill)
  // Why: Codex ignores `disable-model-invocation`; its own policy file keeps a manual skill manual.
  // Listed skills omit that policy too so Codex and agents scanning ~/.agents/skills/ see them consistently.
  // Why the frontmatter alone: a skill may quote that line in its body.
  const manual = codexPolicy && !isListed && /^disable-model-invocation:\s*true\s*$/m.test(frontmatter)
  const catalogNames = isListed && skill === CATALOG_SKILL ? manualSkillNames(tree, listed) : []
  return {
    'SKILL.md': stub(skill, frontmatter, target, { isListed, catalogNames }),
    [CODEX_POLICY]: manual ? 'policy:\n  allow_implicit_invocation: false\n' : null
  }
}

// `only` names agents. Install gives first stubs to those alone; uninstall and status handle those alone.
export function install({ home = homedir(), tree = TREE, dryRun = false, only } = {}) {
  home = resolve(home)
  const target = pstackHome(home)
  const version = readFileSync(join(tree, 'VERSION'), 'utf8').trim()
  const skills = readdirSync(join(tree, 'skills'))
  // Why without case: where the file system ignores case, a stub folder reads back with the spelling it was first
  // given. Compared exactly, a skill the tree now spells another way would make the folder install has just
  // written look like a stub of a dropped skill.
  const shipped = new Set(skills.map((name) => placedSkillName(name).toLowerCase()))
  const current = (name) => shipped.has(name.toLowerCase())
  // The names a marker with no `skill` can stand for here.
  // Why read before the copy is replaced: a dropped skill is in the copy being replaced, not in the new one.
  // Why the tree's skills too: with the pstack home deleted by hand there is no copy to read, and a folder at a path
  // install writes to, holding such a marker, is a stub of that skill all the same.
  const known = [...copySkills(target).map(placedSkillName), ...skills.map(placedSkillName)]
  if (!dryRun) {
    mkdirSync(target, { recursive: true })
    // Why entry by entry: the user's model choices live beside these and must survive a copy that fails halfway.
    for (const name of readdirSync(tree)) {
      rmSync(join(target, name), { recursive: true, force: true })
      cpSync(join(tree, name), join(target, name), { recursive: true })
    }
  }
  const agents = []
  const handledRoots = new Map()
  const rootKey = (p) => (process.platform === 'win32' ? p.toLowerCase() : p)
  for (const { agent, agentHome, skills: root, ...shape } of agentRoots(home)) {
    // A stub of a skill the tree no longer has. Why no other condition: a removal that failed is retried here.
    const dropped = (isFolder(root) ? readdirSync(root) : []).filter((name) => !current(name) && stubMarker(join(root, name), known))
    // Why: every agent reads the copy replaced above, so one that has stubs is rewritten even when `only` leaves it out.
    // Why current skills alone count: an agent left with nothing but stubs of dropped skills is cleaned, not given pstack.
    const place = !only || only.includes(agent) || hasStubs(root, known, current)
    if (!place && !dropped.length) continue
    if (!isFolder(agentHome)) {
      agents.push({ agent, root, status: 'not-installed', placed: 0, added: 0, skipped: [], orphans: [] })
      continue
    }
    const rKey = rootKey(root)
    if (handledRoots.has(rKey)) {
      agents.push({ agent, root, status: 'shared', sharedWith: handledRoots.get(rKey), placed: 0, added: 0, skipped: [], orphans: [] })
      continue
    }
    if (entryKind(root) !== 'none' && !isFolder(root)) {
      agents.push({ agent, root, status: 'blocked', placed: 0, added: 0, skipped: [], orphans: [] })
      continue
    }
    handledRoots.set(rKey, agent)
    const skipped = []
    let placed = 0
    let added = 0
    for (const skill of place ? skills : []) {
      const placedName = placedSkillName(skill)
      const dir = join(root, placedName)
      const kind = entryKind(dir)
      // Why: anything already there that is not our stub of this skill is the user's own; never overwrite it.
      if (kind !== 'none' && !stubMarker(dir, known)) {
        skipped.push(placedName)
        continue
      }
      placed += 1
      if (kind === 'none') added += 1
      if (dryRun) continue
      mkdirSync(dir, { recursive: true })
      for (const [file, text] of Object.entries(stubFiles(skill, target, shape, tree))) {
        const path = join(dir, file)
        if (text === null) {
          rmSync(path, { force: true })
          removeIfEmpty(dirname(path))
        } else {
          mkdirSync(dirname(path), { recursive: true })
          writeFileSync(path, text)
        }
      }
      const markerObj = placedName === skill ? { version, skill: placedName } : { version, skill: placedName, sourceSkill: skill }
      writeFileSync(join(dir, MARKER), `${JSON.stringify(markerObj)}\n`)
    }
    // Why removed: the copy no longer has these skills, so a stub left for one sends the agent to a file that is gone.
    const orphans = dropped.map((skill) => {
      const dir = join(root, skill)
      // Why caught: a folder that cannot be removed must not stop the install for the agents after this one.
      try {
        const gone = dryRun ? !holdsOthers(dir) : removeStub(dir)
        return { skill, outcome: gone ? 'removed' : 'kept-folder' }
      } catch (error) {
        return { skill, outcome: 'failed', error: error.message }
      }
    })
    agents.push({ agent, root, status: 'ok', placed, added, skipped, orphans })
  }
  const roles = installAgentRoles({ home, pstackRoot: target, tree, dryRun, only })
  return { home: target, version, dryRun, only, agents, roles }
}

// What the plugin runs when its worker starts: a reinstall when this tree is not the one installed, or null.
// Why only with a VERSION in the pstack home: one that was never installed, or was uninstalled, must stay that way.
// Why the stubs and adapter too: an install that stopped halfway leaves stubs at the old version, and a plugin release
// that updates adapter/orca.md without bumping upstream tree/VERSION still needs to update existing installs.
// Why `only: []`: no agent gets first stubs that nobody asked for; install still rewrites every agent that has stubs.
export function autoUpdate({ home = homedir(), tree = TREE } = {}) {
  home = resolve(home)
  const target = pstackHome(home)
  const versionFile = join(target, 'VERSION')
  if (entryKind(versionFile) !== 'file') return null
  const version = readFileSync(join(tree, 'VERSION'), 'utf8').trim()
  const installed = copySkills(target)
  const behind = ({ skills: root }) =>
    isFolder(root) &&
    readdirSync(root).some((name) => {
      const marker = stubMarker(join(root, name), installed)
      return marker !== null && marker.version !== version
    })
  const adapterRel = join('docs', 'harness', 'orca.md')
  const norm = (text) => text.replace(/\r\n/g, '\n')
  const shippedAdapter = isFile(join(tree, adapterRel)) ? norm(readFileSync(join(tree, adapterRel), 'utf8')) : null
  const installedAdapter = isFile(join(target, adapterRel)) ? norm(readFileSync(join(target, adapterRel), 'utf8')) : null
  const adapterBehind = shippedAdapter !== null && installedAdapter !== shippedAdapter
  if (readFileSync(versionFile, 'utf8').trim() === version && !adapterBehind && !agentRoots(home).some(behind)) return null
  return install({ home, tree, only: [] })
}

export function uninstall({ home = homedir(), tree = TREE, dryRun = false, only } = {}) {
  home = resolve(home)
  const target = pstackHome(home)
  const installed = copySkills(target)
  const agents = []
  for (const { agent, agentHome, skills: root } of chosenRoots(home, only)) {
    let removed = 0
    for (const name of isFolder(root) ? readdirSync(root) : []) {
      const dir = join(root, name)
      if (!stubMarker(dir, installed)) continue
      removed += 1
      if (dryRun) continue
      removeStub(dir)
    }
    if (!dryRun) {
      removeIfEmpty(root)
      if (dirname(root) !== agentHome) removeIfEmpty(dirname(root))
    }
    agents.push({ agent, root, removed })
  }
  // Why: the stubs of the agents left out still read the pstack home.
  const keptHome = entryKind(target) === 'dir' && agentRoots(home).some(({ agent, skills }) => only && !only.includes(agent) && hasStubs(skills, installed))
  const keptModels = entryKind(join(target, MODELS_FILE)) !== 'none'
  if (!dryRun && !keptHome && entryKind(target) === 'dir') {
    for (const name of readdirSync(tree)) rmSync(join(target, name), { recursive: true, force: true })
    removeIfEmpty(target)
  }
  const roles = uninstallAgentRoles({ home, dryRun, only })
  return { home: target, dryRun, keptHome, keptModels, agents, roles }
}

export function status({ home = homedir(), only } = {}) {
  home = resolve(home)
  const target = pstackHome(home)
  const versionFile = join(target, 'VERSION')
  const installed = copySkills(target)
  return {
    home: target,
    version: entryKind(versionFile) === 'file' ? readFileSync(versionFile, 'utf8').trim() : null,
    agents: chosenRoots(home, only).map(({ agent, skills: root }) => ({
      agent,
      root,
      placed: (isFolder(root) ? readdirSync(root) : []).filter((name) => stubMarker(join(root, name), installed)).length
    }))
  }
}

export function summarize(result) {
  const lines = [`pstack home: ${result.home}${result.version ? ` (${result.version.split('\n')[0]})` : ''}`]
  if (result.dryRun) lines.unshift('Dry run: nothing was written.')
  // Why: only install tells a first stub from a rewritten one; status has no split.
  const split = ({ placed, added }) => {
    const parts = [added > 0 && `${added} new`, placed > added && `${placed - added} updated`].filter(Boolean)
    return parts.length ? ` (${parts.join(', ')})` : ''
  }
  const removed = result.dryRun ? 'would be removed' : 'removed'
  for (const entry of result.agents) {
    if (entry.status === 'not-installed') lines.push(`${entry.agent}: agent not found, nothing placed`)
    else if (entry.status === 'shared') lines.push(`${entry.agent}: shares ${entry.root} (placed via ${entry.sharedWith})`)
    else if (entry.status === 'blocked') lines.push(`${entry.agent}: ${entry.root} is not a folder, nothing placed`)
    else if ('removed' in entry) lines.push(`${entry.agent}: ${entry.removed} skills ${removed}`)
    else {
      const orphans = (outcome) => (entry.orphans ?? []).filter((orphan) => orphan.outcome === outcome).map(({ skill }) => skill)
      const parts = [
        // Why said: `only` left this agent out, so the reader needs the reason it changed.
        entry.placed > 0 && result.only && !result.only.includes(entry.agent) && 'updated because it already had stubs',
        orphans('removed').length > 0 && `${orphans('removed').length} ${removed}`,
        ...orphans('kept-folder').map((skill) => `${result.dryRun ? 'would keep' : 'kept'} ${skill} folder, which holds your own files`),
        ...orphans('failed').map((skill) => `kept ${skill}, could not remove it`),
        entry.skipped?.length > 0 && `kept your own ${entry.skipped.join(', ')}`
      ]
      lines.push([`${entry.agent}: ${entry.placed} skills${split(entry)}`, ...parts.filter(Boolean)].join(', '))
    }
  }
  for (const role of result.roles ?? []) {
    if (role.status === 'not-installed') continue
    if ('removed' in role) {
      if (role.removed > 0) lines.push(`${role.agent} roles: ${role.removed} ${removed}`)
    } else {
      const skip = role.skipped?.length ? `, kept your own ${role.skipped.join(', ')}` : ''
      lines.push(`${role.agent} roles: ${role.placed} placed (${role.dir})${skip}`)
    }
  }
  if (result.keptHome) lines.push('kept the pstack home, which the other agents still read')
  if (result.keptModels) lines.push(`kept your model choices: ${join(result.home, MODELS_FILE)}`)
  return lines.join('\n')
}
