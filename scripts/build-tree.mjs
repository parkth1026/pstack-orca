#!/usr/bin/env node
import { EXPECTED_AGENTS, readInputs, readNormalizedBytes } from './upstream.mjs'
import { destinations, rewriteLinks } from './markdown-links.mjs'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, relative, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildGuide, DEFAULT_GUIDE_OUT, renderGuide } from './build-guide.mjs'
import { compile } from './orca-transforms.mjs'
import { checkPilot } from './orca-gates.mjs'
import { LOCAL_SKILLS, TEAM_KIT_SKILLS } from '../bundle-sources.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_OUT = join(ROOT, 'tree')
const DEFAULT_ADAPTER = join(ROOT, 'adapter', 'orca.md')
const GITHUB_PSTACK = 'https://github.com/cursor/plugins/blob/main/pstack'
const GITHUB_REPO = 'https://github.com/parkth1026/pstack-orca/blob/main'
const FORBIDDEN_RE = /\b(?:check\.mjs|entry check|models\.mjs|plan-worker|start-worker|inspect-worker)\b/
const CURSOR_MODEL_SLUG_RE = /\bclaude-(?:opus|sonnet|haiku|fable)-\d[\w-]*/
const ORCA_POINTER = 'In Orca, read [orca.md](../poteto-mode/orca.md) first; its tool, path, and dispatch mappings take precedence.'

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
    '4. Panel roles: `reviewers` takes a non-empty array of parallel slots where each slot is one seat or an ordered `[primary, backup, ...]` fallback array; `judge` takes an ordered non-empty array of seats `[{ "agent": "<cli>", "model"?: "<id>", "effort"?: "<level>" }]`. Omitting `reviewers` picks the other installed first-class CLIs; omitting `judge` runs the cross-vendor check in `orca.md`.',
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
  return rewriteLinks(text, href => {
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(href)) return href
    const qIdx = href.search(/[#?]/)
    const rawTarget = qIdx === -1 ? href : href.slice(0, qIdx)
    const suffix = qIdx === -1 ? '' : href.slice(qIdx)
    if (rawTarget.startsWith('./images/')) {
      return `${GITHUB_PSTACK}/docs/guide/${rawTarget.slice(2)}${suffix}`
    }
    if (rawTarget.startsWith('../../automations/')) {
      return `${GITHUB_PSTACK}/${rawTarget.slice(6)}${suffix}`
    }
    if (rawTarget === '../harness/claude-code.md') {
      return `../../../poteto-mode/orca.md${suffix}`
    }
    if (rawTarget.startsWith('../../skills/')) {
      return `../../../${rawTarget.slice('../../skills/'.length)}${suffix}`
    }
    if (rawTarget.startsWith('../../agents/')) {
      return `../../../poteto-mode/${rawTarget.slice('../../agents/'.length)}${suffix}`
    }
    return href
  })
}

function rewriteHelpLinks(text) {
  return rewriteLinks(text, href => {
    if (href === '../../README.md') return `${GITHUB_REPO}/README.md`
    if (href === '../../docs/harness/claude-code.md') return '../poteto-mode/orca.md'
    const guideMatch = href.match(/^\.\.\/\.\.\/docs\/guide\/([^#?]+)(.*)$/)
    if (guideMatch) return `references/guide/${guideMatch[1]}${guideMatch[2]}`
    return href
  })
}

function injectOrcaPointer(text) {
  const normalized = text.replace(/\r\n/g, '\n')
  if (normalized.split('\n').includes(ORCA_POINTER)) return normalized
  return normalized.replace(/^(# .*\n)(?:\n*)/m, `$1\n${ORCA_POINTER}\n\n`)
}

export function render({ source, adapterPath = DEFAULT_ADAPTER, inputs = readInputs(source) }) {
  const { files: upstream, commit, version } = inputs
  const renderProblems = []
  const files = new Map()
  const skills = new Set()
  const cursorSkills = new Set()

  function addSkill(target, bytes) {
    if (files.has(target)) renderProblems.push(`Duplicate skill file: ${target}`)
    files.set(target, bytes)
  }
  for (const [path, raw] of upstream) {
    if (path.startsWith('cursor-team-kit/skills/')) {
      addSkill(path.slice('cursor-team-kit/'.length), raw)
      continue
    }
    if (!path.startsWith('pstack/skills/')) continue
    const relPath = path.slice('pstack/'.length)
    const name = relPath.split('/')[1]
    if (relPath === `skills/${name}/SKILL.md`) skills.add(name)
    if (path.endsWith('.md')) {
      const text = raw.toString()
      if (CURSOR_TERMS.some(re => re.test(text))) cursorSkills.add(name)
    }
    let bytes = raw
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
    }
    const target = relPath.replace(/^(skills\/poteto-mode\/scripts\/watch-pr\/[^/]+)\.test\.ts$/, '$1.spec.ts')
    addSkill(target, bytes)
  }

  for (const name of LOCAL_SKILLS) {
    const dir = join(ROOT, 'local-skills', name)
    for (const full of walk(dir)) addSkill(`skills/${name}/${toPosix(relative(dir, full))}`, readNormalizedBytes(full))
  }

  compile(files, renderProblems)
  const help = 'skills/poteto-help/SKILL.md'
  if (files.has(help)) files.set(help, Buffer.from(rewriteHelpLinks(files.get(help).toString())))
  for (const name of cursorSkills) {
    if (!skills.has(name)) continue
    const path = `skills/${name}/SKILL.md`
    files.set(path, Buffer.from(injectOrcaPointer(files.get(path).toString())))
  }

  for (const [path, bytes] of upstream) {
    if (path.startsWith('pstack/docs/guide/')) {
      const target = 'skills/poteto-help/references/guide/' + path.slice('pstack/docs/guide/'.length)
      addSkill(target, path.endsWith('.md') ? Buffer.from(rewriteGuideLinks(bytes.toString())) : bytes)
    }
    if (path.startsWith('pstack/agents/')) {
      const name = path.slice('pstack/agents/'.length)
      const role = name === 'poteto-agent.md' ? Buffer.from(sanitizePotetoAgent(bytes.toString())) : bytes
      files.set('agents/' + name, role)
      addSkill('skills/poteto-mode/' + name, role)
    }
  }
  addSkill('skills/poteto-mode/orca.md', readNormalizedBytes(adapterPath))
  files.set('VERSION', Buffer.from(`pstack ${version}\ncursor/plugins ${commit}\n`))
  files.set('LICENSE', upstream.get('pstack/LICENSE'))
  files.set('LICENSE.cursor-team-kit', upstream.get('cursor-team-kit/LICENSE'))

  return {
    files,
    skillCount: skills.size + TEAM_KIT_SKILLS.length + LOCAL_SKILLS.length,
    cursorSkillCount: cursorSkills.size,
    version,
    commit,
    renderProblems,
  }
}

function validateAgentOutput(files, relPath, problems) {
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

function checkRelativeLinks(files, relPath, text, problems) {
  for (const { href } of destinations(text)) {
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(href)) continue
    if (relPath === 'skills/poteto-help/SKILL.md' && href.startsWith('../../')) {
      problems.push('poteto-help/SKILL.md contains escaping ../../ link')
    }
    const target = posix.normalize(posix.join(posix.dirname(relPath), href.replace(/[#?].*/, ''))).replace(/\/$/, '')
    if (target.startsWith('..')) {
      problems.push(`Escaping relative link in tree/${relPath}: ${href}`)
      continue
    }
    const exists = files.has(target) || [...files.keys()].some((k) => k.startsWith(`${target}/`))
    if (!exists) {
      problems.push(`Dangling relative link in tree/${relPath}: ${href} -> ${target}`)
    }
  }
}

export function validate(files) {
  const problems = []
  const adapterPath = 'skills/poteto-mode/orca.md'
  const resolvedAdapter = files.get(adapterPath)?.toString() ?? ''
  if (FORBIDDEN_RE.test(resolvedAdapter)) problems.push('adapter/orca.md contains forbidden legacy control-plane reference')
  for (const role of EXPECTED_AGENTS) {
    validateAgentOutput(files, 'agents/' + role, problems)
    validateAgentOutput(files, 'skills/poteto-mode/' + role, problems)
  }

  const markdown = new Map()
  for (const [path, bytes] of files) {
    if (!path.endsWith('.md')) continue
    const text = bytes.toString()
    checkRelativeLinks(files, path, text, problems)
    if (path !== adapterPath) markdown.set(path, text)
  }
  checkPilot(files, markdown, resolvedAdapter, problems)
  const skillCorpus = [...markdown.values()].join('\n')
  for (const rule of ADAPTER_COVERAGE_RULES) {
    if (!rule.detect.test(skillCorpus)) continue
    for (const pattern of rule.require) {
      if (!pattern.test(resolvedAdapter)) {
        problems.push(`Missing adapter/orca.md mapping for Cursor mechanism "${rule.id}": expected ${pattern}`)
      }
    }
  }

  for (const [relPath, text] of markdown) {
    const skill = relPath.match(/^skills\/([^/]+)\/SKILL\.md$/)?.[1]
    if (skill) {
      const header = text.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? ''
      const names = [...header.matchAll(/^name:[ \t]*(.+)$/gm)]
      if (names.length !== 1 || names[0][1].trim() !== skill) problems.push(relPath + ': frontmatter name must match folder')
      const upstream = !LOCAL_SKILLS.includes(skill) && !TEAM_KIT_SKILLS.includes(skill)
      if (text.includes(ORCA_POINTER) || (upstream && CURSOR_TERMS.some(re => re.test(text)))) {
        const lines = text.split('\n')
        const title = lines.findIndex(line => line.startsWith('# '))
        if (title < 0 || lines[title + 2] !== ORCA_POINTER || lines.lastIndexOf(ORCA_POINTER) !== title + 2) {
          problems.push(relPath + ': missing or misplaced ORCA_POINTER')
        }
      }
    }
    if (FORBIDDEN_RE.test(text)) problems.push(`Forbidden legacy ref in tree/${relPath}`)
    if (relPath === 'skills/setup-pstack/SKILL.md') {
      if (!/disable-model-invocation:\s*true/.test(text)) problems.push('setup-pstack missing disable-model-invocation: true')
      if (/~\/\.cursor\/rules\/pstack-models\.mdc/.test(text)) problems.push('setup-pstack references ~/.cursor/rules/pstack-models.mdc')
    }
  }
  return problems
}

export function buildTree({ source, outDir = DEFAULT_OUT, guideOut, guideTemplate, adapterPath = DEFAULT_ADAPTER, check = false, dryRun = false, inputHashes }) {
  const guideFile = guideOut ?? (resolvePath(outDir) === resolvePath(DEFAULT_OUT) ? DEFAULT_GUIDE_OUT : null)
  const resolvedSource = source ? resolvePath(source) : undefined
  if (!resolvedSource || !existsSync(join(resolvedSource, 'pstack'))) {
    return {
      ok: false,
      code: 'invalid_source',
      problems: ['Usage: node scripts/build-tree.mjs <cursor-plugins-checkout> [--check] [--dry-run]'],
    }
  }

  const inputs = readInputs(resolvedSource, inputHashes)
  const rendered = render({ inputs, adapterPath })
  const problems = [...rendered.renderProblems, ...validate(rendered.files)]
  const guide = guideFile ? renderGuide({
    inputs,
    templatePath: guideTemplate,
    outFile: guideFile,
    treeNames: [...rendered.files.keys()].flatMap((path) => /^skills\/[^/]+\/SKILL\.md$/.test(path) ? [path.split('/')[1]] : []),
  }) : null
  problems.unshift(...(guide ? guide.problems : inputs.problems))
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
    process.exitCode = 1
    return
  }
  if (dryRun) {
    console.log(`Dry-run OK: ${res.skillCount} skills (${res.cursorSkillCount} Cursor-dependent with orca.md pointer), ${res.fileCount} files`)
  } else if (check) {
    console.log('tree/ and guide/index.html are up to date.')
  } else {
    console.log(`Built tree/ and guide/index.html: ${res.skillCount} skills (${res.cursorSkillCount} Cursor-dependent with orca.md pointer), ${res.fileCount} files`)
  }
}

if (existsSync(process.argv[1] ?? '') && realpathSync(process.argv[1]) === import.meta.filename) {
  runCli(process.argv.slice(2))
}
