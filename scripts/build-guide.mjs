import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUILTIN_PROMPTS } from './prompts.mjs'

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const DEFAULT_GUIDE_GENERATED = join(REPO_ROOT, 'guide', 'generated')

const GUIDE_IMAGES = [
  'router.jpg',
  'understanding.jpg',
  'design.jpg',
  'verification.jpg',
  'overnight.jpg',
  'recipes.jpg',
]

const toPosix = (p) => p.replaceAll('\\', '/')

function walk(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (entry.isFile()) out.push(full)
  }
  return out
}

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
  const files = readdirSync(guideDir)
    .filter((name) => name.endsWith('.md'))
    .sort((a, b) => {
      if (a === 'README.md') return -1
      if (b === 'README.md') return 1
      return a.localeCompare(b)
    })

  return files.map((file) => {
    const raw = readFileSync(join(guideDir, file), 'utf8').replace(/\r\n/g, '\n')
    const heading = raw.match(/^#\s+(.+)$/m)?.[1]?.trim() || file.replace(/\.md$/, '')
    const slug = file === 'README.md' ? 'overview' : file.replace(/\.md$/, '')
    const numMatch = file.match(/^(\d+)-/)
    const number = numMatch ? numMatch[1] : '00'
    return { id: slug, file, number, title: heading, markdown: raw }
  })
}

export function renderGuide({ source }) {
  const resolvedSource = resolvePath(source)
  const pstackDir = join(resolvedSource, 'pstack')
  const guideDir = join(pstackDir, 'docs', 'guide')
  const imagesDir = join(guideDir, 'images')
  const readmePath = join(pstackDir, 'README.md')
  const logoPath = join(pstackDir, 'assets', 'logo.png')

  const files = new Map()
  const problems = []

  for (const img of GUIDE_IMAGES) {
    const full = join(imagesDir, img)
    if (!existsSync(full)) {
      problems.push(`Missing upstream guide image: pstack/docs/guide/images/${img}`)
      continue
    }
    files.set(`assets/${img}`, readFileSync(full))
  }

  if (existsSync(logoPath)) {
    files.set('assets/logo.png', readFileSync(logoPath))
  } else {
    problems.push('Missing upstream logo: pstack/assets/logo.png')
  }

  if (!existsSync(guideDir)) {
    problems.push('Missing upstream guide directory: pstack/docs/guide/')
    return { files, problems }
  }
  if (!existsSync(readmePath)) {
    problems.push('Missing upstream README: pstack/README.md')
    return { files, problems }
  }

  const readme = readFileSync(readmePath, 'utf8').replace(/\r\n/g, '\n')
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

  const chapters = parseGuideChapters(guideDir)
  if (chapters.length < 10) problems.push(`Expected >= 10 guide chapters, found ${chapters.length}`)

  const version = JSON.parse(readFileSync(join(pstackDir, 'plugin.json'), 'utf8')).version
  const commit = execFileSync('git', ['-C', resolvedSource, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()

  const payload = {
    version,
    commit,
    playbooks,
    skills,
    principles,
    chapters,
    builtinPrompts: BUILTIN_PROMPTS,
  }
  const js = `// Auto-generated from upstream cursor/plugins/pstack by scripts/build-guide.mjs. Do not edit.\nwindow.PSTACK_GUIDE_DATA = ${JSON.stringify(payload, null, 2)};\n`
  files.set('data.js', Buffer.from(js, 'utf8'))

  return { files, problems, version, commit, chapterCount: chapters.length }
}

export function buildGuide({ source, outDir = DEFAULT_GUIDE_GENERATED, check = false, dryRun = false }) {
  const rendered = renderGuide({ source })
  if (rendered.problems.length > 0) {
    return { ok: false, code: 'validation_failed', problems: rendered.problems }
  }
  if (dryRun) {
    return { ok: true, dryRun: true, fileCount: rendered.files.size, chapterCount: rendered.chapterCount }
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
      return { ok: false, code: 'guide_drifted', drifted }
    }
    return { ok: true, check: true }
  }

  rmSync(outDir, { recursive: true, force: true })
  for (const [relPath, bytes] of rendered.files) {
    const dest = join(outDir, relPath)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, bytes)
  }
  return { ok: true, fileCount: rendered.files.size, chapterCount: rendered.chapterCount }
}
