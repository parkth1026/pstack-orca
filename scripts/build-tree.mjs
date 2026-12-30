#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, relative, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildGuide, DEFAULT_GUIDE_OUT, renderGuide, sha256Normalized } from './build-guide.mjs'
import { LOCAL_SKILLS, TEAM_KIT_SKILLS } from '../bundle-sources.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_OUT = join(ROOT, 'tree')
const DEFAULT_ADAPTER = join(ROOT, 'adapter', 'orca.md')
const GITHUB_PSTACK = 'https://github.com/cursor/plugins/blob/main/pstack'
const GITHUB_REPO = 'https://github.com/parkth1026/pstack-orca/blob/main'
const OMITTED_PREFIXES = ['docs/guide/images/', 'skills/statechart/scripts/test/']
const FORBIDDEN_RE = /\b(?:check\.mjs|entry check|models\.mjs|plan-worker|start-worker|inspect-worker)\b/
const CURSOR_MODEL_SLUG_RE = /\bclaude-(?:opus|sonnet|haiku|fable)-\d[\w-]*/
const LINK_RE = /\]\(([^)\s]+)\)/g
const ORCA_POINTER = 'In Orca, read [orca.md](../poteto-mode/orca.md) first; its tool, path, and dispatch mappings take precedence.'

export const UPSTREAM_ANCHORS = {
  'pstack/skills/setup-pstack/SKILL.md': '9347e6a17d41c92fd9d57e689c63d81defbd63df18dbcd5e9858ab03de5994ea',
  'pstack/skills/poteto-help/SKILL.md': '6fe8944414549949da1f4ae23935c7b238a24c54a35b77314ce30d1a40614412',
  'pstack/agents/poteto-agent.md': '369065b46c217a5898cb1a400652c3399449252f4d5dbf8937eb8d4922d3cf6b',
}

export const EXPECTED_AGENTS = ['comment-sicko.md', 'poteto-agent.md']

export const CURSOR_TERMS = [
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

export const ADAPTER_COVERAGE_RULES = [
  {
    id: 'task-dispatch',
    detect: /`Task`|\bTask (tool|subagent|call)/,
    require: [/`Task`/, /orca orchestration worker-start/],
  },
  {
    id: 'ask-todolist',
    detect: /AskQuestion|\btodo ?list\b/i,
    require: [/AskQuestion/, /todolist/i],
  },
  {
    id: 'roles',
    detect: /\b(?:poteto-agent|comment-sicko|generalPurpose)\b/,
    require: [/poteto-agent/, /comment-sicko/, /generalPurpose/],
  },
  {
    id: 'cloud-worktree',
    detect: /environment: "cloud"|cloud_base_branch/,
    require: [/environment: "cloud"/, /cloud_base_branch/, /--worktree new-child/],
  },
  {
    id: 'resume-attachments',
    detect: /\bresume\b.*subagent|`resume`|file_attachments/i,
    require: [/`resume`/, /file_attachments/, /orca orchestration send/],
  },
  {
    id: 'model-routing',
    detect: /pstack-models\.mdc|inherit-parent/,
    require: [/Settings > Agents/, /--model/, /config\.json/],
  },
  {
    id: 'panel-roles',
    detect: /`(?:arena runners|interrogate reviewers)`/,
    require: [/`arena runners`/, /`interrogate reviewers`/],
  },
  {
    id: 'project-skills',
    detect: /\.cursor\/skills/,
    require: [/\.cursor\/skills/, /\.agents\/skills/],
  },
  {
    id: 'transcripts',
    detect: /agent-transcripts/,
    require: [/agent-transcripts/, /orca orchestration worker-read/],
  },
  {
    id: 'create-skill-deslop',
    detect: /create-skill|\/deslop/,
    require: [/create-skill/, /\/deslop/],
  },
  {
    id: 'control-ui-cli',
    detect: /control-ui|control-cli/,
    require: [/control-ui/, /control-cli/],
  },
  {
    id: 'loop',
    detect: /`\/loop`/,
    require: [/`\/loop`/],
  },
  {
    id: 'automations-bugbot',
    detect: /Bugbot|Cursor [Aa]utomation|cursor\.(sh|com)\/automations|[Cc]loud [Aa]gent|built-in PR tool/,
    require: [/Cursor Automations/, /Bugbot/],
  },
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

export { sha256Normalized }

function readNormalizedBytes(filePath) {
  const raw = readFileSync(filePath)
  return raw.includes(0) ? raw : Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'))
}

export function readPinnedVersion(treeDir = DEFAULT_OUT) {
  const versionPath = join(treeDir, 'VERSION')
  if (!existsSync(versionPath)) return null
  const lines = readFileSync(versionPath, 'utf8').replace(/\r\n/g, '\n').trim().split('\n')
  const versionMatch = lines[0]?.match(/^pstack\s+(\S+)$/)
  const commitMatch = lines[1]?.match(/^cursor\/plugins\s+([0-9a-f]+)$/i)
  return {
    version: versionMatch ? versionMatch[1] : null,
    commit: commitMatch ? commitMatch[1] : null,
  }
}

export function hasValidSourceLayout(source) {
  return Boolean(
    source &&
    existsSync(join(source, 'pstack', 'skills')) &&
    TEAM_KIT_SKILLS.every((name) => existsSync(join(source, 'cursor-team-kit', 'skills', name, 'SKILL.md')))
  )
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
    'description: Configure pstack-orca role routing overrides in the active config.json. Use for /setup-pstack or changing code, judgment, swarm, reviewers, or judge overrides.',
    'disable-model-invocation: true',
    '---',
    '',
    '# Setup pstack',
    '',
    ORCA_POINTER,
    '',
    'pstack-orca works out of the box with Orca **Settings > Agents** defaults (`routing: {}`). Optional sparse overrides live in `$XDG_CONFIG_HOME/pstack-orca/config.json` when set, otherwise `~/.config/pstack-orca/config.json`, across five role keys: `code`, `judgment`, `swarm`, `reviewers`, and `judge`.',
    '',
    '## Steps',
    '',
    '1. Open **pstack setup** in the Orca sidebar to sync hosts (**1. Install**), configure optional per-role overrides or apply the upstream **pstack presets** (`large` / `medium` / `small`) in **2. Role Overrides**, and copy starter prompts from **3. Quick Start**, or edit the active `config.json` directly.',
    '2. Leave `routing` as `{}` to use Orca **Settings > Agents** defaults for every role, or add overrides only for the roles you want to change.',
    '3. Single roles (`code`, `judgment`, `swarm`) take one seat `{ "agent": "<cli>", "model"?: "<id>", "effort"?: "<level>" }` or an ordered primary + backup array of seats (`effort` requires `model`).',
    '4. List roles (`reviewers`, `judge`) take a non-empty array of seats `[{ "agent": "<cli>", "model"?: "<id>", "effort"?: "<level>" }]`. Omitting `reviewers` picks the other installed first-class CLIs; omitting `judge` runs the cross-vendor check in `orca.md`.',
    '5. From a plugin checkout, run `node scripts/install.mjs save-routing --routing-file routing.json` to apply overrides or `node scripts/install.mjs save-routing --reset` to restore all defaults.',
    '6. Changes in the panel save immediately and never modify Orca **Settings > Agents**. Any role can be individually reset to default.',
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

function rewritePotetoHelp(text, renderProblems) {
  let out = text.replace(/\r\n/g, '\n')
  out = out.replace(
    /https:\/\/github\.com\/cursor\/plugins\/blob\/main\/pstack\//g,
    `${GITHUB_REPO}/tree/`
  )
  out = out.replace(
    /No `~\/\.cursor\/rules\/pstack-models\.mdc` means `\/setup-pstack` hasn't run for this user, so every role uses its default model\./,
    'If the active `config.json` is missing, each CLI uses Orca **Settings > Agents** defaults.'
  )
  const setupRe = /^## Get set up\n[\s\S]*?(?=^## Start a task with )/m
  if (!setupRe.test(out)) {
    renderProblems.push('Could not locate "## Get set up" section in upstream poteto-help/SKILL.md')
    return out
  }
  out = out.replace(
    setupRe,
    [
      '## Get set up',
      '',
      '1. Open **pstack setup** in the Orca sidebar (**1. Install**) and sync `codex`, `antigravity`, and/or `claude` (or run `node scripts/install.mjs sync --hosts codex,antigravity`).',
      '2. Out of the box (`routing: {}`), every role uses Orca **Settings > Agents** defaults. Optionally override `code`, `judgment`, `swarm` (single seat or ordered primary + backup list), `reviewers`, or `judge` in **2. Role Overrides** or in the active config file (`$XDG_CONFIG_HOME/pstack-orca/config.json` when set, otherwise `~/.config/pstack-orca/config.json`).',
      '3. Start a new Orca chat with `$poteto-mode` in Codex or `/poteto-mode` in Claude Code and Antigravity CLI, or copy a prompt recipe from **3. Quick Start**.',
      '',
      'For end-to-end autopilot on one task, use `/pstack-autopilot` (`$pstack-autopilot` in Codex). It stops at a verified local branch. Find the task prompt and four-line project Bot SOUL.md in the Visual Guide workbench.',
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

export function render({ source, adapterPath = DEFAULT_ADAPTER }) {
  const resolvedSource = resolvePath(source)
  const pstackDir = join(resolvedSource, 'pstack')
  const skillsDir = join(pstackDir, 'skills')
  const guideDir = join(pstackDir, 'docs', 'guide')
  const agentsDir = join(pstackDir, 'agents')
  const adapterText = readFileSync(adapterPath, 'utf8').replace(/\r\n/g, '\n')
  const renderProblems = []

  const files = new Map()
  const skills = readdirSync(skillsDir).filter((name) => existsSync(join(skillsDir, name, 'SKILL.md')))
  const cursorSkills = new Set(skills.filter((name) => usesCursorMechanisms(join(skillsDir, name))))
  const upstreamSkillChunks = []

  for (const full of walk(skillsDir)) {
    const relPath = toPosix(relative(pstackDir, full))
    if (OMITTED_PREFIXES.some((prefix) => relPath.startsWith(prefix))) continue
    let bytes = readNormalizedBytes(full)
    if (full.endsWith('.md')) upstreamSkillChunks.push(bytes.toString('utf8'))
    if (relPath === 'skills/poteto-mode/scripts/watch-pr/github.test.ts') {
      const mock = 'writeFileSync(join(directory, "gh"),'
      const path = 'directory + ":" + process.env.PATH'
      const test = bytes.toString('utf8')
      if (!test.includes(mock) || !test.includes(path)) renderProblems.push('Review the watch-pr gh test fixture for Windows')
      bytes = Buffer.from(test
        .replace(path, 'directory + (process.platform === "win32" ? ";" : ":") + process.env.PATH')
        .replace(mock, [
          'if (process.platform === "win32") {',
          '        writeFileSync(join(directory, "gh.cmd"), `@echo off',
          'echo %* | findstr /L "number,headRefName,baseRefName,isCrossRepository" >nul || exit /b 2',
          'echo [{"number":42,"headRefName":"feature","baseRefName":"main","isCrossRepository":true}]',
          '`);',
          `      } else ${mock}`,
        ].join('\n')))
    } else if (relPath === 'skills/setup-pstack/SKILL.md') {
      bytes = Buffer.from(buildSetupPstackSkill())
    } else if (relPath === 'skills/poteto-help/SKILL.md') {
      bytes = Buffer.from(injectOrcaPointer(rewritePotetoHelp(bytes.toString('utf8'), renderProblems)))
    } else if (relPath.endsWith('/SKILL.md')) {
      const skillName = relPath.split('/')[1]
      if (cursorSkills.has(skillName)) {
        bytes = Buffer.from(injectOrcaPointer(bytes.toString('utf8')))
      }
    }
    const target = relPath.replace(/^(skills\/poteto-mode\/scripts\/watch-pr\/[^/]+)\.test\.ts$/, '$1.spec.ts')
    if (files.has(target)) renderProblems.push(`Duplicate skill file: ${target}`)
    files.set(target, bytes)
  }

  for (const [root, names] of [
    [join(resolvedSource, 'cursor-team-kit', 'skills'), TEAM_KIT_SKILLS],
    [join(ROOT, 'local-skills'), LOCAL_SKILLS],
  ]) {
    for (const name of names) {
      const dir = join(root, name)
      for (const full of walk(dir)) {
        const target = `skills/${name}/${toPosix(relative(dir, full))}`
        if (files.has(target)) renderProblems.push(`Duplicate skill file: ${target}`)
        files.set(target, readNormalizedBytes(full))
      }
    }
  }

  if (existsSync(guideDir)) {
    for (const full of walk(guideDir)) {
      const relPath = toPosix(relative(pstackDir, full))
      if (OMITTED_PREFIXES.some((prefix) => relPath.startsWith(prefix))) continue
      const fileName = toPosix(relative(guideDir, full))
      const raw = readFileSync(full, 'utf8').replace(/\r\n/g, '\n')
      files.set(`skills/poteto-help/references/guide/${fileName}`, Buffer.from(rewriteGuideLinks(raw)))
    }
  }

  const potetoAgentPath = join(agentsDir, 'poteto-agent.md')
  if (existsSync(potetoAgentPath)) {
    const cleanPotetoAgent = sanitizePotetoAgent(readFileSync(potetoAgentPath, 'utf8'))
    files.set('agents/poteto-agent.md', Buffer.from(cleanPotetoAgent))
    files.set('skills/poteto-mode/poteto-agent.md', Buffer.from(cleanPotetoAgent))
  }
  const commentSickoPath = join(agentsDir, 'comment-sicko.md')
  if (existsSync(commentSickoPath)) {
    const rawCommentSicko = readFileSync(commentSickoPath, 'utf8').replace(/\r\n/g, '\n')
    files.set('agents/comment-sicko.md', Buffer.from(rawCommentSicko))
    files.set('skills/poteto-mode/comment-sicko.md', Buffer.from(rawCommentSicko))
  }
  files.set('skills/poteto-mode/orca.md', Buffer.from(adapterText))

  const version = JSON.parse(readFileSync(join(pstackDir, 'plugin.json'), 'utf8')).version
  const commit = execFileSync('git', ['-C', resolvedSource, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  files.set('VERSION', Buffer.from(`pstack ${version}\ncursor/plugins ${commit}\n`))
  files.set('LICENSE', readNormalizedBytes(join(pstackDir, 'LICENSE')))
  files.set('LICENSE.cursor-team-kit', readNormalizedBytes(join(resolvedSource, 'cursor-team-kit', 'LICENSE')))

  return {
    files,
    skillCount: skills.length + TEAM_KIT_SKILLS.length + LOCAL_SKILLS.length,
    cursorSkillCount: cursorSkills.size,
    version,
    commit,
    adapterText,
    upstreamSkillMarkdown: upstreamSkillChunks.join('\n'),
    renderProblems,
  }
}

function validatePotetoAgentOutput(files, relPath, problems) {
  const bytes = files.get(relPath)
  if (!bytes) {
    problems.push(`Missing sanitized agent file in tree/${relPath}`)
    return
  }
  const text = bytes.toString('utf8').replace(/\r\n/g, '\n')
  const match = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  if (!match) {
    problems.push(`Invalid YAML frontmatter in tree/${relPath}`)
    return
  }
  const [, fm, body] = match
  if (/^model:/m.test(fm)) problems.push(`Sanitized tree/${relPath} frontmatter still contains model:`)
  if (/^is_background:/m.test(fm)) problems.push(`Sanitized tree/${relPath} frontmatter still contains is_background:`)
  if (body.includes('~/.cursor/plugins/')) problems.push(`Sanitized tree/${relPath} body still references ~/.cursor/plugins/`)
  if (CURSOR_MODEL_SLUG_RE.test(body)) problems.push(`Sanitized tree/${relPath} body still contains Cursor model slug`)
}

export function validate(files, { source, adapterText, oldCommit, upstreamSkillMarkdown, renderProblems = [], anchors = UPSTREAM_ANCHORS } = {}) {
  const problems = [...renderProblems]
  const resolvedAdapter = (adapterText ?? files.get('skills/poteto-mode/orca.md')?.toString('utf8') ?? '').replace(/\r\n/g, '\n')
  const adapterLines = resolvedAdapter.split('\n').length
  if (adapterLines > 120) {
    problems.push(`adapter/orca.md exceeds 120 lines (${adapterLines})`)
  }
  if (FORBIDDEN_RE.test(resolvedAdapter)) {
    problems.push('adapter/orca.md contains forbidden legacy control-plane reference')
  }

  if (source) {
    const resolvedSource = resolvePath(source)
    const diffBase = oldCommit || '<pinned-commit>'
    for (const [relPath, expectedHash] of Object.entries(anchors)) {
      const fullPath = join(resolvedSource, relPath)
      if (!existsSync(fullPath)) {
        problems.push(`Upstream anchor missing: ${relPath} (expected ${expectedHash})`)
        continue
      }
      const actualHash = sha256Normalized(readFileSync(fullPath, 'utf8'))
      if (actualHash !== expectedHash) {
        const presetHint =
          relPath === 'pstack/skills/setup-pstack/SKILL.md'
            ? ' Also review and update the panel upstream preset if upstream role defaults changed.'
            : ''
        problems.push(
          `Upstream anchor drifted: ${relPath} (expected ${expectedHash}, actual ${actualHash}). Inspect with: git -C ${toPosix(resolvedSource)} diff ${diffBase}..HEAD -- ${relPath}.${presetHint}`
        )
      }
    }

    const agentsDir = join(resolvedSource, 'pstack', 'agents')
    if (!existsSync(agentsDir)) {
      problems.push('Missing upstream directory pstack/agents/')
    } else {
      const actualAgents = readdirSync(agentsDir).filter((n) => n !== '.DS_Store').sort()
      for (const name of actualAgents) {
        if (!EXPECTED_AGENTS.includes(name)) {
          problems.push(`Unexpected upstream agent in pstack/agents/: ${name}`)
        }
      }
      for (const name of EXPECTED_AGENTS) {
        if (!actualAgents.includes(name)) {
          problems.push(`Missing expected upstream agent in pstack/agents/: ${name}`)
        }
      }
    }
  }

  validatePotetoAgentOutput(files, 'agents/poteto-agent.md', problems)
  validatePotetoAgentOutput(files, 'skills/poteto-mode/poteto-agent.md', problems)

  let skillCorpus = upstreamSkillMarkdown
  if (skillCorpus === undefined) {
    if (source && existsSync(join(source, 'pstack', 'skills'))) {
      skillCorpus = walk(join(source, 'pstack', 'skills'))
        .filter((p) => p.endsWith('.md'))
        .map((p) => readFileSync(p, 'utf8'))
        .join('\n')
    } else {
      skillCorpus = [...files.entries()]
        .filter(([relPath]) => relPath.startsWith('skills/') && relPath.endsWith('.md') && relPath !== 'skills/poteto-mode/orca.md')
        .map(([, bytes]) => bytes.toString('utf8'))
        .join('\n')
    }
  }

  for (const rule of ADAPTER_COVERAGE_RULES) {
    if (!rule.detect.test(skillCorpus)) continue
    for (const pattern of rule.require) {
      if (!pattern.test(resolvedAdapter)) {
        problems.push(`Missing adapter/orca.md mapping for Cursor mechanism "${rule.id}": expected ${pattern}`)
      }
    }
  }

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

export function buildTree({ source, outDir = DEFAULT_OUT, guideOut, guideTemplate, adapterPath = DEFAULT_ADAPTER, check = false, dryRun = false, anchors = UPSTREAM_ANCHORS }) {
  const guideFile = guideOut ?? (resolvePath(outDir) === resolvePath(DEFAULT_OUT) ? DEFAULT_GUIDE_OUT : null)
  const resolvedSource = source ? resolvePath(source) : undefined
  if (!hasValidSourceLayout(resolvedSource)) {
    return {
      ok: false,
      code: 'invalid_source',
      problems: ['Usage: node scripts/build-tree.mjs <cursor-plugins-checkout> [--check] [--dry-run]'],
    }
  }

  const pinned = readPinnedVersion(outDir)
  const rendered = render({ source: resolvedSource, adapterPath })
  const problems = validate(rendered.files, {
    source: resolvedSource,
    adapterText: rendered.adapterText,
    oldCommit: pinned?.commit,
    upstreamSkillMarkdown: rendered.upstreamSkillMarkdown,
    renderProblems: rendered.renderProblems,
    anchors,
  })
  const guide = guideFile ? renderGuide({
    source: resolvedSource,
    templatePath: guideTemplate,
    outFile: guideFile,
    treeNames: [...rendered.files.keys()].flatMap((path) => /^skills\/[^/]+\/SKILL\.md$/.test(path) ? [path.split('/')[1]] : []),
  }) : null
  if (guide) problems.push(...guide.problems)
  if (problems.length > 0) {
    return { ok: false, code: 'validation_failed', problems, version: rendered.version, commit: rendered.commit }
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      skillCount: rendered.skillCount,
      cursorSkillCount: rendered.cursorSkillCount,
      fileCount: rendered.files.size,
      version: rendered.version,
      commit: rendered.commit,
    }
  }

  if (check) {
    const onDisk = new Map(
      existsSync(outDir) ? walk(outDir).map((p) => [toPosix(relative(outDir, p)), readFileSync(p)]) : []
    )
    const drifted = [...new Set([...rendered.files.keys(), ...onDisk.keys()])]
      .sort()
      .filter((key) => {
        const want = rendered.files.get(key)
        const have = onDisk.get(key)
        return !want || !have || !want.equals(have)
      })
    if (drifted.length > 0) {
      return { ok: false, code: 'tree_drifted', drifted, version: rendered.version, commit: rendered.commit }
    }
    if (guide) {
      const checked = buildGuide({ outFile: guideFile, check: true, rendered: guide })
      if (!checked.ok) return { ...checked, version: rendered.version, commit: rendered.commit }
    }
    return { ok: true, check: true, version: rendered.version, commit: rendered.commit }
  }

  if (guide) {
    const written = buildGuide({ outFile: guideFile, rendered: guide })
    if (!written.ok) return { ...written, version: rendered.version, commit: rendered.commit }
  }
  rmSync(outDir, { recursive: true, force: true })
  for (const [relPath, bytes] of rendered.files) {
    const dest = join(outDir, relPath)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, bytes)
  }
  return {
    ok: true,
    skillCount: rendered.skillCount,
    cursorSkillCount: rendered.cursorSkillCount,
    fileCount: rendered.files.size,
    version: rendered.version,
    commit: rendered.commit,
  }
}

function runCli(argv) {
  const source = argv[0] && !argv[0].startsWith('--') ? argv[0] : undefined
  const check = argv.includes('--check')
  const dryRun = argv.includes('--dry-run')
  const res = buildTree({ source, check, dryRun })
  if (!res.ok) {
    if (res.code === 'invalid_source') {
      console.error(res.problems[0])
    } else if (res.drifted) {
      const dir = res.code === 'tree_drifted' ? 'tree/' : 'guide/'
      for (const key of res.drifted.slice(0, 20)) console.error(`${dir}${key}`)
      console.error(`${dir} is out of date. Run scripts/build-tree.mjs and commit the result.`)
    } else {
      for (const p of res.problems) console.error(`FAIL ${p}`)
    }
    process.exit(1)
  }
  if (dryRun) {
    console.log(`Dry-run OK: ${res.skillCount} skills (${res.cursorSkillCount} Cursor-dependent with orca.md pointer), ${res.fileCount} files`)
  } else if (check) {
    console.log('tree/ and guide/index.html are up to date.')
  } else {
    console.log(`Built tree/ and guide/index.html: ${res.skillCount} skills (${res.cursorSkillCount} Cursor-dependent with orca.md pointer), ${res.fileCount} files`)
  }
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli(process.argv.slice(2))
}
