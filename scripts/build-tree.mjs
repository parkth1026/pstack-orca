#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, relative, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TEAM_KIT_SKILLS } from '../bundle-sources.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = process.argv[2] && !process.argv[2].startsWith('--') ? resolvePath(process.argv[2]) : undefined
const CHECK = process.argv.includes('--check')

const hasTeamKit = SOURCE && TEAM_KIT_SKILLS.every((name) =>
  existsSync(join(SOURCE, 'cursor-team-kit', 'skills', name, 'SKILL.md'))
)
if (!SOURCE || !existsSync(join(SOURCE, 'pstack', 'skills')) || !hasTeamKit) {
  console.error('Usage: node scripts/build-tree.mjs <cursor-plugins-checkout> [--check]')
  process.exit(1)
}

const PSTACK = join(SOURCE, 'pstack')
const SKILLS = join(PSTACK, 'skills')
const GUIDE = join(PSTACK, 'docs', 'guide')
const AGENTS = join(PSTACK, 'agents')
const OUT = join(ROOT, 'tree')
const ADAPTER_SOURCE = join(ROOT, 'adapter', 'orca.md')
const GITHUB_PSTACK = 'https://github.com/cursor/plugins/blob/main/pstack'
const GITHUB_REPO = 'https://github.com/parkth1026/pstack-orca/blob/main'
const OMITTED_PREFIXES = ['docs/guide/images/', 'skills/statechart/scripts/test/']
const FORBIDDEN_RE = /\b(?:check\.mjs|entry check|models\.mjs|plan-worker|start-worker|inspect-worker)\b/
const LINK_RE = /\]\(([^)\s]+)\)/g
const ORCA_POINTER = 'In Orca, read [orca.md](../poteto-mode/orca.md) first; its tool, path, and dispatch mappings take precedence.'

const CURSOR_TERMS = [
  /`Task`|\bTask (tool|subagent|call)/,
  /AskQuestion/,
  /\btodo ?list\b/i,
  /generalPurpose/,
  /poteto-agent/,
  /comment-sicko/,
  /readonly: (true|false)|readonly\/Ask/,
  /environment: "(cloud|local)"/,
  /cloud_base_branch/,
  /run_in_background/,
  /`resume`/,
  /file_attachments/,
  /\bclaude-[a-z]+-\d/,
  /\bgpt-\d/,
  /\bgemini-\d/,
  /inherit-parent/,
  /pstack-models\.mdc/,
  /\.cursor\/skills/,
  /agent-transcripts/,
  /create-skill/,
  /\/deslop/,
  /control-ui/,
  /control-cli/,
  /`\/loop`/,
  /Bugbot|Cursor [Aa]utomation|cursor\.(sh|com)\/automations|[Cc]loud [Aa]gent|built-in PR tool/,
]

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name === '.DS_Store' || name === 'node_modules') return []
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

function toPosix(p) {
  return p.split('\\').join('/')
}

function sanitizePotetoAgent(text) {
  const match = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  if (!match) return text
  const fmLines = match[1]
    .split('\n')
    .filter((line) => !/^model:\s*/.test(line) && !/^is_background:\s*/.test(line))
  const body = match[2].replace(
    /With no path, before any other work, search `~\/\.cursor\/plugins\/`[\s\S]*?If more than one file matches, use the copy whose `\.cursor-plugin\/plugin\.json` has the highest `version`\./,
    'With no path, read `../poteto-mode/SKILL.md` beside this role file.'
  )
  return `---\n${fmLines.join('\n')}\n---\n${body}`
}

function buildSetupPstackSkill() {
  return [
    '---',
    'name: setup-pstack',
    'description: Configure pstack-orca CLI routing in ~/.config/pstack-orca/config.json. Use for /setup-pstack or changing worker, reviewer, or judge CLIs.',
    'disable-model-invocation: true',
    '---',
    '',
    '# Setup pstack',
    '',
    ORCA_POINTER,
    '',
    'pstack-orca delegates model and effort choices to Orca **Settings > Agents**. Configuration lives in `~/.config/pstack-orca/config.json` with three CLI routing fields: `worker`, `reviewers`, and `judge`.',
    '',
    '## Steps',
    '',
    '1. Open **pstack setup** in the Orca sidebar to sync hosts (`codex`, `antigravity`, `claude`) and edit routing, or edit `~/.config/pstack-orca/config.json` directly.',
    '2. Set `routing.worker` to `"current"` or a specific Orca agent ID.',
    '3. Set `routing.reviewers` to a list of Orca agent IDs, or `[]` to use the other installed first-class CLIs at runtime.',
    '4. Set `routing.judge` to `"auto"` (runs the two-step cross-vendor check in `orca.md`) or an explicit Orca agent ID.',
    '5. From a plugin checkout, you can also run `node scripts/install.mjs save-routing --worker current --reviewers claude,antigravity --judge auto`.',
    '6. Save the configuration. Do not pass `--model` or `--effort` unless overriding for a single turn.',
    '',
    '### 7. Offer a verification skill (optional)',
    '',
    'Check whether the project has a way to drive the real app for proof (a `verify-*` skill, or an existing harness). If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with /create-verification-skill." On yes, invoke `/create-verification-skill` (resolves wherever pstack is installed: workspace, user, or plugin). On no, move on without pushing.',
    '',
    '### 8. Offer a formal verification skill (optional)',
    '',
    'Check whether the project already has a formal verification skill (a project skill that runs a model checker, a proof, or another verifier against the code). If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with /create-formal-verification-skill." On yes, invoke `/create-formal-verification-skill` (resolves wherever pstack is installed: workspace, user, or plugin). On no, move on without pushing.',
    '',
  ].join('\n')
}

function rewriteGuideLinks(text) {
  return text.replace(LINK_RE, (full, href) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(href)) return full
    const qIdx = href.search(/[#?]/)
    const rawTarget = qIdx === -1 ? href : href.slice(0, qIdx)
    const suffix = qIdx === -1 ? '' : href.slice(qIdx)
    if (rawTarget.startsWith('./images/')) {
      return `](${GITHUB_PSTACK}/docs/guide/${rawTarget.slice(2)}${suffix})`
    }
    if (rawTarget.startsWith('../../automations/')) {
      return `](${GITHUB_PSTACK}/${rawTarget.slice(6)}${suffix})`
    }
    if (rawTarget === '../harness/claude-code.md') {
      return `](../../../poteto-mode/orca.md${suffix})`
    }
    if (rawTarget.startsWith('../../skills/')) {
      return `](../../../${rawTarget.slice('../../skills/'.length)}${suffix})`
    }
    if (rawTarget.startsWith('../../agents/')) {
      return `](../../../poteto-mode/${rawTarget.slice('../../agents/'.length)}${suffix})`
    }
    return full
  })
}

function rewritePotetoHelp(text) {
  let out = text.replace(/\r\n/g, '\n')
  out = out.replace(
    /https:\/\/github\.com\/cursor\/plugins\/blob\/main\/pstack\//g,
    `${GITHUB_REPO}/tree/`
  )
  out = out.replace(
    /No `~\/\.cursor\/rules\/pstack-models\.mdc` means `\/setup-pstack` hasn't run for this user, so every role uses its default model\./,
    'No `~/.config/pstack-orca/config.json` means pstack-orca has not been synced yet; each CLI uses Orca **Settings > Agents** defaults.'
  )
  const setupRe = /^## Get set up\n[\s\S]*?(?=^## Start a task with )/m
  if (!setupRe.test(out)) {
    throw new Error('Could not locate "## Get set up" section in upstream poteto-help/SKILL.md')
  }
  out = out.replace(
    setupRe,
    [
      '## Get set up',
      '',
      '1. Open **pstack setup** in the Orca sidebar and sync `codex`, `antigravity`, and/or `claude` (or run `node scripts/install.mjs sync --hosts codex,antigravity`).',
      '2. Configure CLI routing (`worker`, `reviewers`, `judge`) in the panel or `~/.config/pstack-orca/config.json`. Model and effort defaults stay in Orca **Settings > Agents**.',
      '3. Start a new Orca chat with `$poteto-mode` in Codex or `/poteto-mode` in Claude Code and Antigravity CLI, stating your goal and a check that can pass or fail.',
      '',
      'See the [README](' + GITHUB_REPO + '/README.md), [Orca adapter](../poteto-mode/orca.md), [setup skill](../setup-pstack/SKILL.md), and [guide page 1](references/guide/01-setup.md).',
      '',
    ].join('\n')
  )
  out = out.replace(LINK_RE, (full, href) => {
    if (href === '../../README.md') return `](${GITHUB_REPO}/README.md)`
    if (href === '../../docs/harness/claude-code.md') return '](../poteto-mode/orca.md)'
    const guideMatch = href.match(/^\.\.\/\.\.\/docs\/guide\/([^#?]+)(.*)$/)
    if (guideMatch) return `](references/guide/${guideMatch[1]}${guideMatch[2]})`
    return full
  })
  return out
}

function injectOrcaPointer(text) {
  const normalized = text.replace(/\r\n/g, '\n')
  if (normalized.includes('../poteto-mode/orca.md')) return normalized
  return normalized.replace(/^(# .*\n)(?:\n*)/m, `$1\n${ORCA_POINTER}\n\n`)
}

function usesCursorMechanisms(skillDir) {
  for (const file of walk(skillDir).filter((p) => p.endsWith('.md'))) {
    const content = readFileSync(file, 'utf8')
    if (CURSOR_TERMS.some((re) => re.test(content))) return true
  }
  return false
}

function render() {
  const adapterText = readFileSync(ADAPTER_SOURCE, 'utf8').replace(/\r\n/g, '\n')
  const adapterLines = adapterText.split('\n').length
  if (adapterLines > 120) {
    throw new Error(`adapter/orca.md exceeds 120 lines (${adapterLines})`)
  }
  if (FORBIDDEN_RE.test(adapterText)) {
    throw new Error('adapter/orca.md contains forbidden legacy control-plane reference')
  }

  const files = new Map()
  const skills = readdirSync(SKILLS).filter((name) => existsSync(join(SKILLS, name, 'SKILL.md')))
  const cursorSkills = new Set(skills.filter((name) => usesCursorMechanisms(join(SKILLS, name))))

  for (const full of walk(SKILLS)) {
    const relPath = toPosix(relative(PSTACK, full))
    if (OMITTED_PREFIXES.some((prefix) => relPath.startsWith(prefix))) continue
    let bytes = readFileSync(full)
    if (relPath === 'skills/setup-pstack/SKILL.md') {
      bytes = Buffer.from(buildSetupPstackSkill())
    } else if (relPath === 'skills/poteto-help/SKILL.md') {
      bytes = Buffer.from(injectOrcaPointer(rewritePotetoHelp(bytes.toString('utf8'))))
    } else if (relPath.endsWith('/SKILL.md')) {
      const skillName = relPath.split('/')[1]
      if (cursorSkills.has(skillName)) {
        bytes = Buffer.from(injectOrcaPointer(bytes.toString('utf8')))
      }
    }
    files.set(relPath, bytes)
  }

  for (const name of TEAM_KIT_SKILLS) {
    const dir = join(SOURCE, 'cursor-team-kit', 'skills', name)
    for (const full of walk(dir)) {
      files.set(`skills/${name}/${toPosix(relative(dir, full))}`, readFileSync(full))
    }
  }

  for (const full of walk(GUIDE)) {
    const relPath = toPosix(relative(PSTACK, full))
    if (OMITTED_PREFIXES.some((prefix) => relPath.startsWith(prefix))) continue
    const fileName = toPosix(relative(GUIDE, full))
    const raw = readFileSync(full, 'utf8')
    files.set(`skills/poteto-help/references/guide/${fileName}`, Buffer.from(rewriteGuideLinks(raw)))
  }

  const rawPotetoAgent = readFileSync(join(AGENTS, 'poteto-agent.md'), 'utf8')
  const cleanPotetoAgent = sanitizePotetoAgent(rawPotetoAgent)
  const rawCommentSicko = readFileSync(join(AGENTS, 'comment-sicko.md'), 'utf8').replace(/\r\n/g, '\n')

  files.set('agents/poteto-agent.md', Buffer.from(cleanPotetoAgent))
  files.set('agents/comment-sicko.md', Buffer.from(rawCommentSicko))
  files.set('skills/poteto-mode/poteto-agent.md', Buffer.from(cleanPotetoAgent))
  files.set('skills/poteto-mode/comment-sicko.md', Buffer.from(rawCommentSicko))
  files.set('skills/poteto-mode/orca.md', Buffer.from(adapterText))

  const version = JSON.parse(readFileSync(join(PSTACK, 'plugin.json'), 'utf8')).version
  const commit = execFileSync('git', ['-C', SOURCE, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  files.set('VERSION', Buffer.from(`pstack ${version}\ncursor/plugins ${commit}\n`))
  files.set('LICENSE', readFileSync(join(PSTACK, 'LICENSE')))
  files.set('LICENSE.cursor-team-kit', readFileSync(join(SOURCE, 'cursor-team-kit', 'LICENSE')))

  return { files, skillCount: skills.length + TEAM_KIT_SKILLS.length, cursorSkillCount: cursorSkills.size }
}

function validate(files) {
  const problems = []
  for (const [relPath, bytes] of files) {
    if (!relPath.startsWith('skills/') || !relPath.endsWith('.md')) continue
    const text = bytes.toString('utf8')
    if (FORBIDDEN_RE.test(text)) problems.push(`Forbidden legacy ref in tree/${relPath}`)
    if (relPath === 'skills/poteto-help/SKILL.md' && /\]\(\.\.\/\.\.\//.test(text)) {
      problems.push('poteto-help/SKILL.md contains escaping ../../ link')
    }
    if (relPath === 'skills/setup-pstack/SKILL.md') {
      if (!/disable-model-invocation:\s*true/.test(text)) problems.push('setup-pstack missing disable-model-invocation: true')
      if (/~\/\.cursor\/rules\/pstack-models\.mdc/.test(text)) problems.push('setup-pstack references ~/.cursor/rules/pstack-models.mdc')
    }
    if (!relPath.startsWith('skills/poteto-mode/playbooks/') && relPath !== 'skills/poteto-mode/orca.md') {
      for (const [, href] of text.matchAll(LINK_RE)) {
        if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(href)) continue
        const target = posix.normalize(posix.join(posix.dirname(relPath), href.replace(/[#?].*/, ''))).replace(/\/$/, '')
        if (target.startsWith('..')) {
          problems.push(`Escaping relative link in tree/${relPath}: ${href}`)
          continue
        }
        const exists = files.has(target) || [...files.keys()].some((k) => k.startsWith(`${target}/`))
        if (!exists && relPath.startsWith('skills/poteto-help/')) {
          problems.push(`Dangling relative link in tree/${relPath}: ${href} -> ${target}`)
        }
      }
    }
  }
  return problems
}

const { files, skillCount, cursorSkillCount } = render()
const problems = validate(files)
if (problems.length > 0) {
  for (const p of problems) console.error(`FAIL ${p}`)
  process.exit(1)
}

if (CHECK) {
  const onDisk = new Map(
    existsSync(OUT) ? walk(OUT).map((p) => [toPosix(relative(OUT, p)), readFileSync(p)]) : []
  )
  const drifted = [...new Set([...files.keys(), ...onDisk.keys()])]
    .sort()
    .filter((key) => {
      const want = files.get(key)
      const have = onDisk.get(key)
      return !want || !have || !want.equals(have)
    })
  if (drifted.length > 0) {
    for (const key of drifted.slice(0, 20)) console.error(`tree/${key}`)
    console.error('tree/ is out of date. Run scripts/build-tree.mjs and commit the result.')
    process.exit(1)
  }
  console.log('tree/ is up to date.')
} else {
  rmSync(OUT, { recursive: true, force: true })
  for (const [relPath, bytes] of files) {
    const dest = join(OUT, relPath)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, bytes)
  }
  console.log(`Built tree/: ${skillCount} skills (${cursorSkillCount} Cursor-dependent with orca.md pointer), ${files.size} files`)
}
