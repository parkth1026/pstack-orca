#!/usr/bin/env node
import { createHash } from 'node:crypto'
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

const AGENT_PATHS = {
  claude: ['.claude'],
  codex: ['.codex'],
  antigravity: ['.gemini/antigravity-cli', '.gemini/config/.migrated'],
  omp: ['.omp/agent'],
  zcode: ['.zcode'],
}
const ALL_AGENTS = Object.keys(AGENT_PATHS)
const USAGE = `Usage:
  node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create [--agents claude,codex,antigravity,omp,zcode] [--empty] [--prefix pstack-verify-]
  node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home <dir> [--out <file>]
  node .agents/skills/verify-pstack-orca/scripts/scratch.mjs cleanup --home <dir>`

function fail(message) {
  console.error(`${message}\n${USAGE}`)
  process.exit(1)
}

const [command, ...rest] = process.argv.slice(2)
if (!['create', 'snapshot', 'cleanup'].includes(command)) fail(`Unknown command: ${command ?? '(none)'}`)

const options = {}
for (let index = 0; index < rest.length; index += 1) {
  const flag = rest[index]
  if (flag === '--empty') options.empty = true
  else if (flag === '--home' || flag === '--agents' || flag === '--prefix' || flag === '--out') {
    const value = rest[(index += 1)]
    if (!value || value.startsWith('--')) fail(`${flag} needs a value`)
    options[flag.slice(2)] = value
  } else fail(`Unknown option: ${flag}`)
}

function scratchDir(home) {
  const base = resolve(tmpdir())
  const target = resolve(home)
  if (dirname(target) !== base || !/^pstack-(?:verify|cutover)-[A-Za-z0-9._-]+$/.test(basename(target)))
    fail(`Refusing to touch a path that is not a scratch home under ${base}: ${target}`)
  return target
}

function listEntries(home) {
  const entries = []
  const walk = (dir, prefix) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name)
      const rel = prefix ? `${prefix}/${name}` : name
      const stat = lstatSync(path)
      if (stat.isSymbolicLink()) {
        entries.push({ path: rel, kind: 'link' })
      } else if (stat.isDirectory()) {
        entries.push({ path: rel, kind: 'dir' })
        walk(path, rel)
      } else if (stat.isFile()) {
        const data = readFileSync(path)
        entries.push({
          path: rel,
          kind: 'file',
          size: data.length,
          sha256: createHash('sha256').update(data).digest('hex'),
        })
      } else {
        entries.push({ path: rel, kind: 'other' })
      }
    }
  }
  walk(home, '')
  return entries
}

try {
  if (command === 'create') {
    const prefix = options.prefix ?? 'pstack-verify-'
    if (!/^pstack-[a-z0-9-]+-$/.test(prefix))
      fail(`Invalid prefix: ${prefix}. Use a lowercase name starting with pstack- and ending with -.`)
    const agents = options.agents ? options.agents.split(',').map((name) => name.trim()) : ALL_AGENTS
    for (const agent of agents) if (!ALL_AGENTS.includes(agent)) fail(`Unknown agent: ${agent}. Choose from: ${ALL_AGENTS.join(', ')}`)
    const home = mkdtempSync(join(tmpdir(), prefix))
    if (!options.empty) {
      for (const agent of new Set(agents)) {
        for (const rel of AGENT_PATHS[agent]) {
          const path = join(home, rel)
          if (rel.endsWith('.migrated')) {
            mkdirSync(dirname(path), { recursive: true })
            writeFileSync(path, '')
          } else mkdirSync(path, { recursive: true })
        }
      }
    }
    console.log(JSON.stringify({ home, agents: options.empty ? [] : [...new Set(agents)], empty: Boolean(options.empty) }))
  } else if (command === 'snapshot') {
    if (!options.home) fail('--home is required')
    const home = resolve(options.home)
    if (!lstatSync(home, { throwIfNoEntry: false })?.isDirectory()) fail(`Not a folder: ${home}`)
    const output = JSON.stringify({ home, entries: listEntries(home) }, null, 2) + '\n'
    if (options.out) {
      mkdirSync(dirname(resolve(options.out)), { recursive: true })
      writeFileSync(options.out, output)
    }
    process.stdout.write(output)
  } else {
    if (!options.home) fail('--home is required')
    const home = scratchDir(options.home)
    const stat = lstatSync(home, { throwIfNoEntry: false })
    if (!stat) console.log(JSON.stringify({ removed: null }))
    else if (stat.isSymbolicLink() || !stat.isDirectory()) fail(`Refusing to remove a non-folder scratch path: ${home}`)
    else {
      rmSync(home, { recursive: true, force: true })
      console.log(JSON.stringify({ removed: home }))
    }
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
