import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LOCAL_SKILLS, TEAM_KIT_SKILLS } from '../bundle-sources.mjs'
import { skillGroups, principleGroups } from '../ui/catalog.mjs'
import { BUILTIN_PROMPTS } from './prompts.mjs'
import { writeFileAtomic } from './user-files.mjs'

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const DEFAULT_GUIDE_TEMPLATE = join(REPO_ROOT, 'guide', 'template.html')
export const DEFAULT_GUIDE_OUT = join(REPO_ROOT, 'guide', 'index.html')
export const DATA_SLOT = '__PSTACK_GUIDE_DATA__'
export const TRANSLATIONS_DIR = 'chapters-zh'
export const SOURCE_HASHES = 'source-hashes.json'

const CHAPTER_NUMBERS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']

const DIAGRAM_RULES = [
  { id: 'router', detect: /poteto-mode/ },
  { id: 'arena', detect: /Cross-judge/ },
  { id: 'overnight', detect: /decision row/ },
]

const TECHNICAL_TOKEN = /\b[\w.-]+\/(?:[\w.-]+\/)*[\w-]*|\/[a-z][\w-]*|--[a-z][\w-]*|<[^>\n]+>|\b[\w-]+\.[a-z]{2,4}\b/g

const readText = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')

export const sha256Normalized = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex')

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

const withoutFences = (markdown) => markdown.replace(/^```[\s\S]*?^```/gm, '')

function splitBlocks(markdown) {
  const blocks = []
  let open = null
  for (const line of markdown.split('\n')) {
    if (open?.fence) {
      if (line.startsWith('```')) open = null
      else open.text += `${line}\n`
      continue
    }
    const [marker] = /^(?:```.*|#{1,6}(?=\s)|[-*](?=\s)|\d+\.(?=\s))/.exec(line) ?? []
    if (marker) blocks.push(open = { kind: marker, text: marker.startsWith('```') ? '' : line, fence: marker.startsWith('```') })
    else if (line.trim() === '') open = null
    else if (open?.kind === 'paragraph') open.text += `\n${line}`
    else blocks.push(open = { kind: 'paragraph', text: line })
  }
  return blocks
}

function keptTokens({ kind, text }) {
  if (kind === '```mermaid') return text.replace(/\[[^\]]*\]|\{[^}]*\}|\|[^|]*\|/g, '[]').split('\n')
  return kind.startsWith('```')
    ? text.match(TECHNICAL_TOKEN) ?? []
    : [...text.matchAll(/`[^`]+`|\]\([^)\s]+\)|(?<![\w./])\/[a-z][\w-]*/g)].map(([token]) => token)
}

function without(tokens, others) {
  const rest = [...others]
  return tokens.filter((token) => {
    const at = rest.indexOf(token)
    if (at !== -1) rest.splice(at, 1)
    return at === -1
  })
}

function exampleProblems(at, source, target) {
  const lines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean)
  const original = lines(source)
  const translated = lines(target)
  if (!translated.length) return [`${at} has an empty example`]
  if (original.length !== translated.length) return [`${at} must keep all ${original.length} example lines`]
  return original.flatMap((line, i) => {
    if (/^\/[\w:-]+$|^\/add-plugin\s+\S+$/.test(line)) {
      return line === translated[i] ? [] : [`${at} must keep the command "${line}"`]
    }
    return /\p{Script=Han}/u.test(translated[i]) ? [] : [`${at} example line ${i + 1} is not translated`]
  })
}

function translationProblems(file, english, chinese) {
  const [source, target] = [splitBlocks(english), splitBlocks(chinese)]
  const at = (index) => `${TRANSLATIONS_DIR}/${file} block ${index + 1}`
  const moved = source.findIndex((block, i) => block.kind !== target[i]?.kind)
  if (moved !== -1) return [`${at(moved)} must be ${source[moved].kind} like the upstream text "${source[moved].text.slice(0, 60)}", found ${target[moved]?.kind ?? 'the end of the file'}`]
  if (target.length > source.length) return [`${at(source.length)} has no upstream counterpart`]
  return source.flatMap((block, i) => {
    const [wanted, kept] = [keptTokens(block), keptTokens(target[i])]
    const [missing, added] = [without(wanted, kept), without(kept, wanted)]
    const problems = []
    if (missing.length + added.length > 0) problems.push(`${at(i)} changes commands, code, links, or diagram edges: missing [${missing.join(' ')}], added [${added.join(' ')}]`)
    if (block.fence && block.kind !== '```mermaid') problems.push(...exampleProblems(at(i), block.text, target[i].text))
    if (!block.fence && !/\p{Script=Han}/u.test(target[i].text)) problems.push(`${at(i)} is not translated: "${target[i].text.slice(0, 60)}"`)
    return problems
  })
}

function parseTranslations(dir, chapters) {
  if (!existsSync(dir)) return { chapters, problems: [`Missing Chinese chapters: ${dir}`] }
  const problems = []
  const files = new Set(chapters.map(({ file }) => file))
  for (const name of readdirSync(dir)) if (name !== SOURCE_HASHES && !files.has(name)) problems.push(`Unexpected file in ${TRANSLATIONS_DIR}/: ${name}`)
  const hashesPath = join(dir, SOURCE_HASHES)
  if (!existsSync(hashesPath)) return { chapters, problems: [...problems, `Missing ${TRANSLATIONS_DIR}/${SOURCE_HASHES}`] }
  const hashes = JSON.parse(readFileSync(hashesPath, 'utf8'))
  for (const name of Object.keys(hashes)) if (!files.has(name)) problems.push(`${TRANSLATIONS_DIR}/${SOURCE_HASHES} names an unknown chapter: ${name}`)

  const translated = chapters.map((chapter) => {
    const { file, markdown } = chapter
    const path = join(dir, file)
    const markdownZh = existsSync(path) ? readText(path) : ''
    if (markdownZh.trim() === '') {
      problems.push(`Missing or empty Chinese chapter: ${TRANSLATIONS_DIR}/${file}`)
      return chapter
    }
    const actual = sha256Normalized(markdown)
    if (hashes[file] !== actual) problems.push(`Upstream chapter changed since its translation: pstack/docs/guide/${file}. Update ${TRANSLATIONS_DIR}/${file}, then set its hash in ${TRANSLATIONS_DIR}/${SOURCE_HASHES} to ${actual} (recorded ${hashes[file] ?? 'none'})`)
    problems.push(...translationProblems(file, markdown, markdownZh))
    return { ...chapter, titleZh: markdownZh.match(/^#\s+(.+)$/m)?.[1]?.trim(), markdownZh }
  })
  return { chapters: translated, problems }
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
    const anchors = [...withoutFences(markdown).matchAll(/^#{1,3}\s+(.+)$/gm)].map(([, text]) => headingSlug(stripMdLinks(text)))
    return { id: file === 'README.md' ? 'overview' : file.replace(/\.md$/, ''), file, number, title, diagrams, anchors, markdown }
  }))

  return { chapters, problems: [...problems, ...linkProblems(chapters)] }
}

function linkProblems(chapters) {
  const anchors = new Map(chapters.map((chapter) => [chapter.file, new Set(chapter.anchors)]))
  const guideUrl = 'https://upstream.invalid/pstack/docs/guide/'
  const isValid = (href) => {
    const chapter = /^\.\/([^/#]+\.md)(?:#(.+))?$/.exec(href)
    if (chapter) return anchors.has(chapter[1]) && (!chapter[2] || anchors.get(chapter[1]).has(chapter[2]))
    return href.startsWith('https://') || (/^\.\.?\//.test(href) && new URL(href, guideUrl).href.startsWith('https://upstream.invalid/pstack/'))
  }
  return chapters.flatMap(({ file, markdown }) => [...withoutFences(markdown).matchAll(/\]\(([^)\s]+)\)/g)]
    .filter(([, href]) => !isValid(href))
    .map(([, href]) => `Invalid link in pstack/docs/guide/${file}: ${href}`))
}

function templateProblems(template) {
  const problems = []
  if (template.split(DATA_SLOT).length !== 2) problems.push(`Guide template must contain ${DATA_SLOT} exactly once`)
  const script = template.indexOf('<script>')
  if (script === -1 || template.indexOf(DATA_SLOT) > script) {
    problems.push('Guide template must place the data slot before its script')
  }
  return problems
}

export function renderTemplate(template, payload) {
  const json = JSON.stringify(payload, null, 1).replaceAll('<', '\\u003c')
  return template.replace(DATA_SLOT, () => json)
}

function builtSkillNames() {
  const dir = join(REPO_ROOT, 'tree', 'skills')
  return readdirSync(dir).filter((name) => existsSync(join(dir, name, 'SKILL.md')))
}

function nameProblems(label, expected, names) {
  const problems = []
  const seen = new Set()
  for (const name of names) {
    if (seen.has(name)) problems.push(label + ' duplicate: ' + name)
    if (!expected.has(name)) problems.push(label + ' orphan: ' + name)
    seen.add(name)
  }
  for (const name of expected) if (!seen.has(name)) problems.push(label + ' missing: ' + name)
  return problems
}

export function catalogProblems({ skills, principles }, { treeNames = builtSkillNames(), regular = skillGroups, rules = principleGroups } = {}) {
  const problems = []
  const expected = new Set(treeNames)
  const names = []
  const principleCategories = new Map()
  const bilingual = ({ zh, en }) => typeof zh === 'string' && /\p{Script=Han}/u.test(zh) && typeof en === 'string' && /[a-z]/i.test(en)
  for (const [groups, ids, isRule] of [
    [regular, ['start', 'understand', 'design', 'verify', 'cleanup', 'handoff'], false],
    [rules, ['core', 'architecture', 'verification', 'delegation', 'meta'], true],
  ]) {
    problems.push(...nameProblems('Quick Start group', new Set(ids), groups.map((group) => group.id)))
    for (const group of groups) {
      if (!ids.includes(group.id) || !bilingual(group) || !group.items.length) {
        problems.push('Invalid Quick Start group ' + group.id + ': ' + group.items.map((item) => item.name).join(', '))
      }
      for (const item of group.items) {
        if (typeof item.name !== 'string' || !/^[a-z]+(?:-[a-z]+)*$/.test(item.name) || item.name.startsWith('principle-') !== isRule) {
          problems.push('Invalid Quick Start command in ' + group.id + ': ' + item.name)
        }
        if (!bilingual(item)) problems.push('Missing bilingual scenario: ' + item.name)
        if (!item.keywords.some((word) => /\p{Script=Han}/u.test(word)) || !item.keywords.some((word) => /^[a-z]/.test(word))) {
          problems.push('Missing bilingual search aliases: ' + item.name)
        }
        names.push(item.name)
        if (isRule) principleCategories.set(item.name, group.id)
      }
    }
  }
  problems.push(...nameProblems('Quick Start', expected, names))
  for (const { name, when, zh } of skills) {
    if (!/^\/(?!principle-)[a-z]+(?:-[a-z]+)*$/.test(name) || !bilingual({ zh, en: when })) problems.push('Invalid guide skill: ' + name)
  }
  for (const { name, group, rule, zh } of principles) {
    if (principleCategories.get('principle-' + name) !== group || !bilingual({ zh, en: rule })) problems.push('Invalid guide principle: ' + group + '/' + name)
  }
  const guide = [...skills.map(({ name }) => name.slice(1)), ...principles.map(({ name }) => 'principle-' + name)]
  return problems.concat(nameProblems('Visual Guide', expected, guide))
}

export function renderGuide({ source, treeNames, templatePath = DEFAULT_GUIDE_TEMPLATE, outFile = DEFAULT_GUIDE_OUT }) {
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

  const scenarios = new Map([...skillGroups, ...principleGroups].flatMap(({ items }) => items.map((item) => [item.name, item])))
  for (const name of [...TEAM_KIT_SKILLS, ...LOCAL_SKILLS]) skills.push({ name: '/' + name, when: scenarios.get(name)?.en })
  for (const row of skills) row.zh = scenarios.get(row.name.slice(1))?.zh
  for (const row of principles) row.zh = scenarios.get('principle-' + row.name)?.zh
  problems.push(...catalogProblems({ skills, principles }, { treeNames }))

  const parsed = parseGuideChapters(guideDir)
  const translated = parseTranslations(join(dirname(templatePath), TRANSLATIONS_DIR), parsed.chapters)
  problems.push(...parsed.problems, ...translated.problems)

  const version = JSON.parse(readFileSync(join(pstackDir, 'plugin.json'), 'utf8')).version
  const commit = execFileSync('git', ['-C', resolvedSource, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const payload = { version, commit, playbooks, skills, principles, chapters: translated.chapters, builtinPrompts: BUILTIN_PROMPTS }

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
