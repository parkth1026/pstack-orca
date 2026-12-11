// Places host-native agent role definitions (poteto-agent, comment-sicko) for detected hosts.
// Antigravity is intentionally skipped to avoid 4x custom-agent quota billing (antigravity-cli#1890).
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TREE = join(dirname(fileURLToPath(import.meta.url)), 'tree')
const AGENT_MARKER = '.pstack-orca-agents.json'
const AGENT_NAMES = ['poteto-agent', 'comment-sicko']

const forward = (p) => p.split('\\').join('/')

function isFolder(p) {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

function entryKind(p) {
  try {
    const st = lstatSync(p)
    return st.isSymbolicLink() ? 'link' : st.isDirectory() ? 'dir' : 'file'
  } catch {
    return 'none'
  }
}

function parseFrontmatter(raw) {
  const text = raw.replace(/\r\n/g, '\n')
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!match) return { fields: {}, body: text.trim() }
  const fields = {}
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!kv) continue
    const key = kv[1]
    const val = kv[2].trim().replace(/^["']|["']$/g, '')
    fields[key] = val
  }
  return { fields, body: match[2].trim() }
}

function readMarker(dir) {
  const p = join(dir, AGENT_MARKER)
  if (entryKind(p) !== 'file') return null
  try {
    const data = JSON.parse(readFileSync(p, 'utf8'))
    return data && typeof data === 'object' && Array.isArray(data.files) ? data : null
  } catch {
    return null
  }
}

function buildRoleBody(name, body, pstackRoot) {
  const root = forward(pstackRoot)
  if (name === 'poteto-agent') {
    return [
      `Read \`${root}/docs/harness/orca.md\` and \`${root}/skills/poteto-mode/SKILL.md\` in full before acting.`,
      '',
      body
    ].join('\n')
  }
  return [
    `Read \`${root}/docs/harness/orca.md\` for Orca environment mappings before acting.`,
    '',
    body
  ].join('\n')
}

function yamlString(str) {
  return JSON.stringify(String(str ?? ''))
}

function tomlMultiline(str) {
  return `"""\n${String(str).replace(/"""/g, '\\"\\"\\"')}\n"""`
}

function renderForHost(hostId, name, fields, body, pstackRoot) {
  const desc = fields.description || `pstack ${name} role`
  const roleBody = buildRoleBody(name, body, pstackRoot)
  if (hostId === 'claude') {
    return {
      file: `${name}.md`,
      content: [
        '---',
        `name: ${name}`,
        `description: ${yamlString(desc)}`,
        '---',
        '',
        roleBody,
        ''
      ].join('\n')
    }
  }
  if (hostId === 'codex') {
    return {
      file: `pstack-${name}.toml`,
      content: [
        `name = ${JSON.stringify(`pstack-${name}`)}`,
        `description = ${JSON.stringify(desc)}`,
        `developer_instructions = ${tomlMultiline(roleBody)}`,
        ''
      ].join('\n')
    }
  }
  if (hostId === 'omp') {
    const lines = [
      '---',
      `name: ${name}`,
      `description: ${yamlString(desc)}`
    ]
    if (name === 'poteto-agent') {
      lines.push('autoloadSkills:', '  - poteto-mode')
    }
    lines.push('---', '', roleBody, '')
    return { file: `${name}.md`, content: lines.join('\n') }
  }
  if (hostId === 'zcode') {
    return {
      file: `${name}.md`,
      content: [
        '---',
        `name: ${yamlString(name)}`,
        `description: ${yamlString(desc)}`,
        'injectAgentsMd: true',
        '---',
        '',
        roleBody,
        ''
      ].join('\n')
    }
  }
  return null
}

export function roleTargets(home = homedir()) {
  return [
    { agent: 'claude', agentHome: join(home, '.claude'), dir: join(home, '.claude', 'agents') },
    { agent: 'codex', agentHome: join(home, '.codex'), dir: join(home, '.codex', 'agents') },
    { agent: 'omp', agentHome: join(home, '.omp', 'agent'), dir: join(home, '.omp', 'agent', 'agents') },
    { agent: 'zcode', agentHome: join(home, '.zcode'), dir: join(home, '.zcode', 'agents') }
    // antigravity intentionally omitted: custom agents trigger 4x quota billing (antigravity-cli#1890)
  ]
}

export function installAgentRoles({ home = homedir(), pstackRoot, tree = TREE, dryRun = false, only } = {}) {
  home = resolve(home)
  const targetRoot = pstackRoot ? resolve(pstackRoot) : join(home, '.pstack-orca')
  const version = readFileSync(join(tree, 'VERSION'), 'utf8').trim()
  const sources = AGENT_NAMES.map((name) => {
    const p = join(tree, 'agents', `${name}.md`)
    if (!existsSync(p)) return null
    const parsed = parseFrontmatter(readFileSync(p, 'utf8'))
    return { name, ...parsed }
  }).filter(Boolean)

  const results = []
  for (const { agent, agentHome, dir } of roleTargets(home)) {
    if (only && !only.includes(agent)) continue
    if (!isFolder(agentHome)) {
      results.push({ agent, dir, status: 'not-installed', placed: 0, skipped: [] })
      continue
    }
    const existingMarker = readMarker(dir)
    const ownedFiles = new Set(existingMarker?.files ?? [])
    const written = []
    const skipped = []

    for (const src of sources) {
      const rendered = renderForHost(agent, src.name, src.fields, src.body, targetRoot)
      if (!rendered) continue
      const outPath = join(dir, rendered.file)
      const kind = entryKind(outPath)
      if (kind !== 'none' && !ownedFiles.has(rendered.file)) {
        skipped.push(rendered.file)
        continue
      }
      written.push(rendered.file)
      if (!dryRun) {
        mkdirSync(dir, { recursive: true })
        writeFileSync(outPath, rendered.content, 'utf8')
      }
    }

    if (!dryRun && written.length > 0) {
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, AGENT_MARKER), `${JSON.stringify({ version, files: written })}\n`, 'utf8')
    }
    results.push({ agent, dir, status: 'ok', placed: written.length, skipped })
  }
  return results
}

export function uninstallAgentRoles({ home = homedir(), dryRun = false, only } = {}) {
  home = resolve(home)
  const results = []
  for (const { agent, dir } of roleTargets(home)) {
    if (only && !only.includes(agent)) continue
    const marker = readMarker(dir)
    if (!marker) {
      results.push({ agent, dir, removed: 0 })
      continue
    }
    let removed = 0
    for (const file of marker.files) {
      const p = join(dir, file)
      if (entryKind(p) === 'file') {
        removed += 1
        if (!dryRun) rmSync(p, { force: true })
      }
    }
    if (!dryRun) {
      rmSync(join(dir, AGENT_MARKER), { force: true })
      try {
        rmdirSync(dir)
      } catch {
        // non-empty directory is kept
      }
    }
    results.push({ agent, dir, removed })
  }
  return results
}
