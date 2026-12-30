import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LOCAL_SKILLS, TEAM_KIT_SKILLS } from '../bundle-sources.mjs'
import { skillGroups, principleGroups } from '../ui/catalog.mjs'
import { sha256Normalized, UPSTREAM_ANCHORS } from '../scripts/build-tree.mjs'
import { transforms } from '../scripts/orca-transforms.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const HOSTILE_TEXT = "</script><script>alert(1)</script> </head> $& $$ $` $' <!-- \\ "

function findLocalUpstream() {
  const candidates = [
    join(ROOT, '.references', 'upstream'),
    resolve(ROOT, '..', 'pstack-orca', '.references', 'upstream'),
  ]
  return candidates.find((p) => existsSync(join(p, 'pstack', 'plugin.json'))) || null
}

function initGitRepo(dir) {
  execFileSync('git', ['init', '-q'], { cwd: dir })
  execFileSync('git', ['config', 'core.autocrlf', 'false'], { cwd: dir })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir })
  execFileSync('git', ['add', 'pstack/plugin.json'], { cwd: dir })
  execFileSync('git', ['commit', '-q', '-m', 'fixture'], { cwd: dir })
}

function copyFiltered(src, dest) {
  if (!existsSync(src)) return
  mkdirSync(dirname(dest), { recursive: true })
  cpSync(src, dest, {
    recursive: true,
    filter: (p) => {
      const normalized = p.replaceAll('\\', '/')
      return !normalized.includes('/skills/statechart/scripts/test')
    },
  })
}

export function createFixture() {
  const base = mkdtempSync(join(tmpdir(), 'pstack-build-sync-'))
  const source = join(base, 'upstream')
  const localUpstream = findLocalUpstream()

  if (localUpstream) {
    copyFiltered(join(localUpstream, 'pstack', 'plugin.json'), join(source, 'pstack', 'plugin.json'))
    copyFiltered(join(localUpstream, 'pstack', 'LICENSE'), join(source, 'pstack', 'LICENSE'))
    copyFiltered(join(localUpstream, 'pstack', 'README.md'), join(source, 'pstack', 'README.md'))
    copyFiltered(join(localUpstream, 'pstack', 'agents'), join(source, 'pstack', 'agents'))
    copyFiltered(join(localUpstream, 'pstack', 'skills'), join(source, 'pstack', 'skills'))
    copyFiltered(join(localUpstream, 'pstack', 'docs', 'guide'), join(source, 'pstack', 'docs', 'guide'))
    copyFiltered(join(localUpstream, 'cursor-team-kit', 'LICENSE'), join(source, 'cursor-team-kit', 'LICENSE'))
    copyFiltered(join(localUpstream, 'cursor-team-kit', 'skills', 'deslop'), join(source, 'cursor-team-kit', 'skills', 'deslop'))
    initGitRepo(source)
    return { base, source, anchors: UPSTREAM_ANCHORS, usesRealUpstream: true }
  }

  mkdirSync(join(source, 'pstack', 'skills', 'poteto-mode'), { recursive: true })
  mkdirSync(join(source, 'pstack', 'skills', 'setup-pstack'), { recursive: true })
  mkdirSync(join(source, 'pstack', 'skills', 'poteto-help'), { recursive: true })
  mkdirSync(join(source, 'pstack', 'docs', 'guide'), { recursive: true })
  mkdirSync(join(source, 'pstack', 'agents'), { recursive: true })
  mkdirSync(join(source, 'cursor-team-kit', 'skills', 'deslop'), { recursive: true })

  writeFileSync(join(source, 'pstack', 'plugin.json'), JSON.stringify({ version: '0.15.51' }) + '\n')
  writeFileSync(join(source, 'pstack', 'LICENSE'), 'MIT\n')
  writeFileSync(join(source, 'cursor-team-kit', 'LICENSE'), 'MIT\n')
  writeFileSync(
    join(source, 'cursor-team-kit', 'skills', 'deslop', 'SKILL.md'),
    '---\nname: deslop\ndescription: Remove slop\n---\n\n# Deslop\n'
  )
  const guide = {
    'README.md': '# Guide\n\n[Setup](./01-setup.md#first-run) and [route](../../skills/poteto-mode/SKILL.md).\n',
    '01-setup.md': `# Setup\n\n## First run\n\n${HOSTILE_TEXT}\n`,
    '02-poteto-mode.md': '# Route\n\n```mermaid\nA --> B[poteto-mode]\n```\n',
    '04-design.md': '# Design\n\n```mermaid\nC --> F[Cross-judge]\n```\n',
    '07-overnight.md': '# Overnight\n\n```mermaid\nE --> G[Log one decision row]\n```\n',
  }
  for (const name of ['03-understand', '05-build', '06-verify', '08-principles', '09-yours', '10-recipes']) guide[`${name}.md`] = `# ${name}\n`
  for (const [name, text] of Object.entries(guide)) writeFileSync(join(source, 'pstack', 'docs', 'guide', name), text)
  const extras = new Set([...LOCAL_SKILLS, ...TEAM_KIT_SKILLS])
  const regular = skillGroups.flatMap(({ items }) => items).filter(({ name }) => !extras.has(name))
  for (const name of readdirSync(join(ROOT, 'tree', 'skills'))) {
    const dir = join(source, 'pstack', 'skills', name)
    if (extras.has(name) || existsSync(dir)) continue
    mkdirSync(dir)
    writeFileSync(join(dir, 'SKILL.md'), '---\nname: ' + name + '\n---\n')
  }
  const table = (summary, row) => `<details>\n<summary>${summary}</summary>\n\n${row}\n</details>\n`
  writeFileSync(join(source, 'pstack', 'README.md'), [
    table('the twenty-two playbooks', '| Feature | Build it |'),
    table('all skills', regular.map(({ name }) => '| /' + name + ' | Explain it |').join('\n')),
    table('all twenty-four principles', principleGroups.flatMap(({ id, items }) =>
      items.map(({ name }) => '| ' + name.slice('principle-'.length) + ' | ' + id + ' | Rule |')).join('\n')),
  ].join('\n'))
  for (const [path, rules] of Object.entries(transforms)) {
    const target = join(source, 'pstack', path)
    mkdirSync(dirname(target), { recursive: true })
    const name = path.split('/')[1]
    const heading = path.endsWith('/SKILL.md') ? '---\nname: ' + name + '\ndescription: synthetic\n---\n\n# ' + name : '### Playbook'
    writeFileSync(target, [
      heading,
      ...rules.spans.map(([from]) => from),
      ...(rules.dropBlocks ?? []),
      ...(rules.sections ?? []).flatMap(([from, until]) => [from, 'Upstream section.', until]),
      '',
    ].join('\n'))
  }
  writeFileSync(join(source, 'pstack/skills/poteto-mode/playbooks/authoring-a-skill.md'), '### Authoring\n')
  writeFileSync(join(source, 'pstack/skills/how/SKILL.md'), [
    '---', 'name: how', '---', '', '# How', '',
    'Uses AskQuestion, todolist, poteto-agent, comment-sicko, generalPurpose,',
    'environment: "cloud", cloud_base_branch, `resume`, file_attachments, pstack-models.mdc,',
    'inherit-parent, .cursor/skills, agent-transcripts, create-skill, /deslop, control-ui,',
    'control-cli, `/loop`, and Cursor Automations.',
    '# Bugbot triage',
  ].join('\n'))
  writeFileSync(
    join(source, 'pstack', 'skills', 'setup-pstack', 'SKILL.md'),
    '---\nname: setup-pstack\ndescription: upstream setup\n---\n\n# Setup pstack\n'
  )
  writeFileSync(
    join(source, 'pstack', 'agents', 'poteto-agent.md'),
    [
      '---',
      'name: poteto-agent',
      'description: delegate',
      'is_background: true',
      'model: claude-opus-5-5-xhigh-fast',
      '---',
      '',
      '# Poteto subagent',
      '',
      'With no path, before any other work, search `~/.cursor/plugins/` for a file whose path ends in `skills/poteto-mode/SKILL.md`. If more than one file matches, use the copy whose `.cursor-plugin/plugin.json` has the highest `version`.',
      '',
    ].join('\n')
  )
  writeFileSync(
    join(source, 'pstack', 'agents', 'comment-sicko.md'),
    '---\nname: comment-sicko\ndescription: comments\n---\n\n# Comment Sicko\n'
  )

  const anchors = {}
  for (const rel of Object.keys(UPSTREAM_ANCHORS)) {
    anchors[rel] = sha256Normalized(readFileSync(join(source, rel), 'utf8'))
  }
  initGitRepo(source)
  return { base, source, anchors, usesRealUpstream: false }
}
