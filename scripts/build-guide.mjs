import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HOST_CONFIG_SLOT, hasOneHostSlot } from './guide-server.mjs'
import { BUILTIN_PROMPTS } from './prompts.mjs'
import { writeFileAtomic } from './user-files.mjs'

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const DEFAULT_GUIDE_TEMPLATE = join(REPO_ROOT, 'guide', 'template.html')
export const DEFAULT_GUIDE_OUT = join(REPO_ROOT, 'guide', 'index.html')
export const DATA_SLOT = '__PSTACK_GUIDE_DATA__'

const CHAPTER_NUMBERS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']

const DIAGRAM_RULES = [
  { id: 'router', detect: /poteto-mode/ },
  { id: 'arena', detect: /Cross-judge/ },
  { id: 'overnight', detect: /decision row/ },
]

const readText = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')

const headingSlug = (text) => text.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-')

function stripMdLinks(text) {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim()
}

function parseDetailsTable(markdown, summaryText) {
  const escaped = summaryText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = markdown.match(new RegExp(`<summary>${escaped}</summary>([\\s\\S]*?)</details>`, 'i'))
  if (!match) return []
  const rows = []
  for (const line of match[1].split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('|')) continue
    const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim())
    if (cells.length < 2) continue
    if (cells.every((c) => /^-+$/.test(c))) continue
    if (/^(playbook|skill|principle)$/i.test(cells[0])) continue
    rows.push(cells)
  }
  return rows
}

function parseGuideChapters(guideDir) {
  const problems = []
  const names = readdirSync(guideDir).filter((name) => name.endsWith('.md')).sort()
  const files = [
    { number: '00', matches: names.filter((name) => name === 'README.md'), label: 'README.md' },
    ...CHAPTER_NUMBERS.map((number) => ({ number, matches: names.filter((name) => name.startsWith(`${number}-`)), label: `${number}-*.md` })),
  ]
  for (const { matches, label } of files) {
    if (matches.length === 0) problems.push(`Missing upstream guide chapter: pstack/docs/guide/${label}`)
    if (matches.length > 1) problems.push(`Duplicate upstream guide chapter ${label}: ${matches.join(', ')}`)
  }
  const known = new Set(files.flatMap(({ matches }) => matches))
  for (const name of names) if (!known.has(name)) problems.push(`Unexpected upstream guide chapter: pstack/docs/guide/${name}`)

  const chapters = files.flatMap(({ number, matches }) => matches.map((file) => {
    const markdown = readText(join(guideDir, file))
    const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim()
    if (!title) problems.push(`Guide chapter has no title: pstack/docs/guide/${file}`)
    const diagrams = [...markdown.matchAll(/^```mermaid\n([\s\S]*?)^```/gm)].map(([, code]) => {
      const matched = DIAGRAM_RULES.filter((rule) => rule.detect.test(code))
      if (matched.length !== 1) problems.push(`Unmapped Mermaid diagram in pstack/docs/guide/${file}: update DIAGRAM_RULES in scripts/build-guide.mjs`)
      return matched[0]?.id
    })
    return { id: file === 'README.md' ? 'overview' : file.replace(/\.md$/, ''), file, number, title, diagrams, markdown }
  }))

  return { chapters, problems: [...problems, ...linkProblems(chapters)] }
}

function linkProblems(chapters) {
  const prose = (markdown) => markdown.replace(/^```[\s\S]*?^```/gm, '')
  const anchors = new Map(chapters.map(({ file, markdown }) => [
    file,
    new Set([...prose(markdown).matchAll(/^#{1,6}\s+(.+)$/gm)].map(([, text]) => headingSlug(stripMdLinks(text)))),
  ]))
  const guideUrl = 'https://upstream.invalid/pstack/docs/guide/'
  const isValid = (href) => {
    const chapter = /^\.\/([^/#]+\.md)(?:#(.+))?$/.exec(href)
    if (chapter) return anchors.has(chapter[1]) && (!chapter[2] || anchors.get(chapter[1]).has(chapter[2]))
    return href.startsWith('https://') || (/^\.\.?\//.test(href) && new URL(href, guideUrl).href.startsWith('https://upstream.invalid/pstack/'))
  }
  return chapters.flatMap(({ file, markdown }) => [...prose(markdown).matchAll(/\]\(([^)\s]+)\)/g)]
    .filter(([, href]) => !isValid(href))
    .map(([, href]) => `Invalid link in pstack/docs/guide/${file}: ${href}`))
}

function templateProblems(template) {
  const problems = []
  if (template.split(DATA_SLOT).length !== 2) problems.push(`Guide template must contain ${DATA_SLOT} exactly once`)
  if (!hasOneHostSlot(template)) problems.push(`Guide template must contain ${HOST_CONFIG_SLOT} exactly once`)
  const script = template.indexOf('<script>')
  if (script === -1 || template.indexOf(DATA_SLOT) > script || template.indexOf(HOST_CONFIG_SLOT) > script) {
    problems.push('Guide template must place both slots before its script')
  }
  return problems
}

export function renderTemplate(template, payload) {
  const json = JSON.stringify(payload, null, 1).replaceAll('<', '\\u003c')
  return template.replace(DATA_SLOT, () => json)
}

export function renderGuide({ source, templatePath = DEFAULT_GUIDE_TEMPLATE, outFile = DEFAULT_GUIDE_OUT }) {
  const resolvedSource = resolvePath(source)
  const pstackDir = join(resolvedSource, 'pstack')
  const guideDir = join(pstackDir, 'docs', 'guide')
  const readmePath = join(pstackDir, 'README.md')
  const problems = []

  if (!existsSync(guideDir)) problems.push('Missing upstream guide directory: pstack/docs/guide/')
  if (!existsSync(readmePath)) problems.push('Missing upstream README: pstack/README.md')
  if (!existsSync(templatePath)) problems.push(`Missing guide template: ${templatePath}`)
  if (existsSync(join(dirname(outFile), 'generated'))) problems.push('Leftover guide/generated/ directory: the guide is a single file now, delete it')
  if (problems.length > 0) return { problems }

  const template = readText(templatePath)
  problems.push(...templateProblems(template))

  const readme = readText(readmePath)
  const playbooks = parseDetailsTable(readme, 'the twenty-two playbooks').map(([name, desc]) => ({
    name: stripMdLinks(name),
    description: stripMdLinks(desc),
  }))
  const skills = parseDetailsTable(readme, 'all skills').map(([name, when]) => ({
    name: stripMdLinks(name),
    when: stripMdLinks(when),
  }))
  const principles = parseDetailsTable(readme, 'all twenty-four principles').map(([name, group, rule]) => ({
    name: stripMdLinks(name),
    group: stripMdLinks(group),
    rule: stripMdLinks(rule),
  }))

  if (playbooks.length === 0) problems.push('Failed to parse playbooks table from upstream pstack/README.md')
  if (skills.length === 0) problems.push('Failed to parse skills table from upstream pstack/README.md')
  if (principles.length === 0) problems.push('Failed to parse principles table from upstream pstack/README.md')

  const parsed = parseGuideChapters(guideDir)
  problems.push(...parsed.problems)

  const version = JSON.parse(readFileSync(join(pstackDir, 'plugin.json'), 'utf8')).version
  const commit = execFileSync('git', ['-C', resolvedSource, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const payload = { version, commit, playbooks, skills, principles, chapters: parsed.chapters, builtinPrompts: BUILTIN_PROMPTS }

  return { problems, html: Buffer.from(renderTemplate(template, payload), 'utf8'), chapterCount: parsed.chapters.length }
}

export function buildGuide({ source, templatePath, outFile = DEFAULT_GUIDE_OUT, check = false, dryRun = false, rendered = renderGuide({ source, templatePath, outFile }) }) {
  const { problems, html, chapterCount } = rendered
  if (problems.length > 0) return { ok: false, code: 'validation_failed', problems }
  if (check && !(existsSync(outFile) && readFileSync(outFile).equals(html))) {
    return { ok: false, code: 'guide_drifted', drifted: ['index.html'] }
  }
  if (!check && !dryRun) writeFileAtomic(outFile, html)
  return { ok: true, chapterCount, bytes: html.length }
}
