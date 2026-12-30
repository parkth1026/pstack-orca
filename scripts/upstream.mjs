import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isUtf8 } from 'node:buffer'
import { TEAM_KIT_SKILLS } from '../bundle-sources.mjs'

export const INPUT_HASHES = JSON.parse(readFileSync(new URL('./upstream-hashes.json', import.meta.url)))
export const EXPECTED_AGENTS = ['comment-sicko.md', 'poteto-agent.md']
const roots = ['pstack/skills', 'pstack/agents', 'pstack/docs/guide', ...TEAM_KIT_SKILLS.map(name => 'cursor-team-kit/skills/' + name)]
const omitted = new Set(['pstack/docs/guide/images', 'pstack/skills/statechart/scripts/test'])
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
export const sha256Normalized = text => sha256(text.replace(/\r\n/g, '\n'))

export function readNormalizedBytes(file) {
  const bytes = readFileSync(file)
  return bytes.includes(0) || !isUtf8(bytes) ? bytes : Buffer.from(bytes.toString().replace(/\r\n/g, '\n'))
}

export function readPinnedVersion(treeDir = fileURLToPath(new URL('../tree', import.meta.url))) {
  const versionPath = join(treeDir, 'VERSION')
  if (!existsSync(versionPath)) return null
  const lines = readFileSync(versionPath, 'utf8').replace(/\r\n/g, '\n').trim().split('\n')
  return {
    version: lines[0]?.match(/^pstack\s+(\S+)$/)?.[1] ?? null,
    commit: lines[1]?.match(/^cursor\/plugins\s+([0-9a-f]+)$/i)?.[1] ?? null,
  }
}

const quote = path => /^[\w./:-]+$/.test(path) ? path : "'" + path.replaceAll("'", "'\\''") + "'"

export function readInputs(source, expected = INPUT_HASHES, oldCommit = readPinnedVersion()?.commit) {
  const files = new Map()
  const hashes = {}
  function readUpstream(relPath) {
    const bytes = readNormalizedBytes(join(source, relPath))
    files.set(relPath, bytes)
    hashes[relPath] = sha256(bytes)
  }
  function walk(dir) {
    for (const entry of readdirSync(join(source, dir), { withFileTypes: true })) {
      const path = dir + '/' + entry.name
      if (entry.name === '.DS_Store' || entry.name === 'node_modules' || omitted.has(path)) continue
      if (entry.isDirectory()) walk(path)
      else readUpstream(path)
    }
  }
  for (const dir of roots) if (existsSync(join(source, dir))) walk(dir)
  for (const path of ['pstack/plugin.json', 'pstack/README.md', 'pstack/LICENSE', 'cursor-team-kit/LICENSE']) {
    if (existsSync(join(source, path))) readUpstream(path)
  }

  const commit = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const changes = [...new Set([...files.keys(), ...Object.keys(expected)])].sort().filter(path => hashes[path] !== expected[path])
  const problems = changes.map(path => {
    const state = !files.has(path) ? 'removed' : !expected[path] ? 'added' : 'modified'
    const hint = path === 'pstack/skills/setup-pstack/SKILL.md' ? ' Review the panel upstream preset.' : ''
    const diff = `git -C ${quote(resolve(source).replaceAll('\\', '/'))} diff ${oldCommit || commit}..HEAD -- ${quote(path)}`
    return `Upstream anchor drifted: ${path} (${state}, expected ${expected[path] ?? 'none'}, actual ${hashes[path] ?? 'none'}).${hint} Inspect with: ${diff}`
  })
  const agents = [...files.keys()].filter(path => path.startsWith('pstack/agents/')).map(path => path.slice('pstack/agents/'.length))
  for (const name of agents) if (!EXPECTED_AGENTS.includes(name)) problems.push('Unexpected upstream agent in pstack/agents/: ' + name)
  for (const name of EXPECTED_AGENTS) if (!agents.includes(name)) problems.push('Missing expected upstream agent in pstack/agents/: ' + name)

  let version
  try {
    version = JSON.parse(files.get('pstack/plugin.json')).version
  } catch {
    problems.push('Missing or invalid pstack/plugin.json')
  }
  return { files, hashes, changes, problems, agents, commit, version }
}
