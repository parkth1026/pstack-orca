#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { runOrcaChecks, stepUnitTests } from './verify.mjs'
import { principleGroups, skillGroups } from '../ui/catalog.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const pluginId = 'parkth1026-pstack-orca'
const catalog = `https://orca.dev/plugins/parkth1026.${pluginId}?catalog=community`
const uninstall = `orca plugin uninstall parkth1026.${pluginId}`
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true })
const report = (hits) => ({ ok: hits.length === 0, hits })
const empty = (value) => Array.isArray(value) && value.length === 0

const personal = /\b[a-z]:\/(?:git|users)\b(?!\/example-user(?:\/|$))|\/(?:users|home)\/(?!(?:example-user|you)(?:\/|$))[^/\s"'<>]+/i
const banned = /(?:^artifacts(?:\/|$)|(?:^|\/)node_modules(?:\/|$)|\.(?:exe|dll|com|msi|dylib|so(?:\.\d+)*|node|wasm|pyd|a|lib|o|obj|class|jar|zip|tar|tgz|gz|bz2|xz|7z|rar|skill|ttf|otf)$)/i
const binaryHeaders = ['4d5a', '7f454c46', 'feedface', 'feedfacf', 'cefaedfe', 'cffaedfe', 'cafebabe', '504b0304', '504b0506', '1f8b', '4f54544f', '00010000']

function scanTrackedFiles() {
  const privacy = []
  const binaries = []
  const files = new Map()
  for (const record of git('ls-files', '--stage', '-z').split('\0').filter(Boolean)) {
    const file = record.slice(record.indexOf('\t') + 1)
    if (!record.startsWith('100') || !lstatSync(join(root, file)).isFile()) {
      binaries.push(file)
      continue
    }
    const data = readFileSync(join(root, file))
    const header = data.toString('hex', 0, 4)
    if (banned.test(file) || binaryHeaders.some((magic) => header.startsWith(magic)) || data.toString('ascii', 257, 262) === 'ustar') {
      binaries.push(file)
    }
    const lines = data.toString('utf8').split('\n')
    for (const [index, line] of lines.entries()) {
      if (personal.test(line.replace(/[\\/]+/g, '/'))) privacy.push(`${file}:${index + 1}`)
    }
    files.set(file, data)
  }
  return { files, privacyPaths: report(privacy), bannedBinaries: report(binaries) }
}

function readImages(files) {
  const paths = [...files.keys()].filter((file) => file.startsWith('images/'))
  const python = process.platform === 'win32' ? 'python' : 'python3'
  const output = execFileSync(python, ['scripts/decode-store-images.py'], {
    cwd: root, input: JSON.stringify(paths), encoding: 'utf8', windowsHide: true,
  })
  return JSON.parse(output)
}

const formats = { '.png': 'PNG', '.jpg': 'JPEG', '.jpeg': 'JPEG', '.webp': 'WEBP' }
const validText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max

function checkAssets(manifest, files, images, onDisk) {
  const hits = []
  const seen = new Set()
  const shots = Array.isArray(manifest.screenshots) ? manifest.screenshots : []
  if (!URL.canParse(manifest.homepage) || new URL(manifest.homepage).protocol !== 'https:') hits.push('homepage must use HTTPS')
  if (shots.length < 3 || shots.length > 6) hits.push('expected 3 to 6 screenshots')
  const assets = [
    ['icon', { path: manifest.icon }, 128, 128, 256],
    ['cover', manifest.cover, 800, 500, 1024],
    ...shots.map((shot) => ['screenshot', shot, 1280, 800, 1536]),
  ]
  let totalBytes = 0
  for (const [kind, entry, width, height, kib] of assets) {
    const path = entry?.path
    if (!Object.hasOwn(images, path) || seen.has(path)) {
      hits.push(`${kind}: missing, untracked or duplicate image ${path}`)
      continue
    }
    seen.add(path)
    if (kind !== 'icon' && !validText(entry.alt, 160)) hits.push(`${path}: invalid alt`)
    if ('caption' in entry && !validText(entry.caption, 120)) hits.push(`${path}: invalid caption`)
    const bytes = files.get(path).length
    totalBytes += bytes
    if (bytes > kib * 1024) hits.push(`${path}: exceeds ${kib} KiB`)
    const image = images[path]
    if (image.error || image.frames !== 1 || image.format !== formats[extname(path).toLowerCase()] ||
        (kind === 'icon' && image.format === 'JPEG')) {
      hits.push(`${path}: ${image.error || 'expected a static image matching its extension'}`)
    } else if (image.width < width || image.height < height ||
        (kind === 'icon' && image.width !== image.height) ||
        (kind === 'cover' && image.width * 10 !== image.height * 16)) {
      hits.push(`${path}: invalid dimensions ${image.width}x${image.height}`)
    }
  }
  if (totalBytes > 8388608) hits.push('store images exceed 8 MiB')
  for (const path of onDisk) if (!seen.has(path)) hits.push(`${path}: unreferenced`)
  return { ...report(hits), totalBytes }
}

function checkMetadata(files) {
  const hits = []
  const skillCount = [...skillGroups, ...principleGroups].flatMap(group => group.items).length
  const common = ['Claude Code', 'Codex', 'Antigravity', 'pstack setup']
  const permissions = [catalog, 'trusted-worker', 'capabilities: []', 'statusBar.update', '127.0.0.1', 'Host',
    'main.mjs', '`orca`', 'watch-pr', 'bun install --frozen-lockfile', '~/.config/pstack-orca/', '~/.agents/',
    '~/.claude/', '~/.codex/agents/', '~/.gemini/config/agents/', 'v0.7.1', 'Mod+Alt+P', 'pstack prompts']
  const release = ['--strict-orca', 'status.json', 'state', 'ref', 'update.ref', 'update.reasons', 'under-review', 'onorca.dev']
  for (const [path, required] of [
    ['README.md', [...permissions, 'clipboard', 'telemetry', 'activation', 'shared', 'user-modified', 'each installed host']],
    ['README.zh-CN.md', [...permissions, '剪贴板', '遥测', '激活', '共享', '用户修改', '每个已安装的宿主']],
    ['NOTICE.md', []],
    ['docs/release-checklist.md', release],
  ]) {
    const text = files.get(path)?.toString('utf8') ?? ''
    if (/42\s+portable entries|(?:five|5)\s+native profiles/i.test(text)) hits.push(`${path}: stale description`)
    const zh = path.endsWith('zh-CN.md')
    const counts = zh ? [`${skillCount} 个 Markdown`, '2 个原生角色'] : [`${skillCount} Markdown`, '2 native roles']
    for (const term of [...common, ...counts, ...required]) if (!text.includes(term)) hits.push(`${path}: missing ${term}`)
    if (path === 'NOTICE.md') continue
    const remove = text.indexOf(zh ? '**移除**' : '**Remove**')
    const end = text.indexOf(uninstall)
    if (remove < 0 || end <= remove || !text.slice(remove, end).includes('config.json')) {
      hits.push(`${path}: missing per-host removal and configuration review before uninstall`)
    }
  }
  return report(hits)
}

export function checkOrca(commands, screenshots, head, clean, strict) {
  if (!commands) return { ok: false, status: strict ? 'failed' : 'skipped', reason: 'Orca CLI unavailable' }
  const hits = []
  const exitCodes = {}
  for (const [name, command] of Object.entries(commands)) {
    exitCodes[name] = command.exitCode
    if (!command.ok) hits.push(`orca plugin ${name} . --json failed`)
  }
  const entry = commands['release-entry'].result?.entry
  const contentHash = commands.inspect.result?.contentHash
  const published = entry?.images?.screenshots
  if (!Array.isArray(screenshots) || !Array.isArray(published) || published.length !== screenshots.length ||
      published.some(({ path, alt }, i) => path !== screenshots[i].path || alt !== screenshots[i].alt)) {
    hits.push('release screenshots or alt text differ from the manifest')
  }
  if (!clean) hits.push('dirty worktree')
  if (entry?.commit !== head) hits.push('release commit differs from HEAD')
  if (!/^[a-f0-9]{64}$/.test(contentHash) || contentHash !== entry?.contentHash) hits.push('contentHash mismatch')
  return { ...report(hits), exitCodes, head, contentHash }
}

export function checkCapabilities(manifest, commands) {
  const hits = []
  if (manifest.execution !== 'trusted-worker' || !empty(manifest.capabilities)) hits.push('expected trusted-worker with capabilities: []')
  if (commands) {
    if (!empty(commands.inspect.result?.plugin?.grants?.capabilities)) hits.push('inspect grants must be empty')
    const entry = commands['release-entry'].result?.entry
    if (!entry || ('capabilities' in entry && !empty(entry.capabilities))) hits.push('invalid release capabilities')
  }
  return report(hits)
}

function verify(strict) {
  const { files, privacyPaths, bannedBinaries } = scanTrackedFiles()
  const manifest = JSON.parse(files.get('orca-plugin.json'))
  const onDisk = readdirSync(join(root, 'images'), { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => join(entry.parentPath, entry.name).slice(root.length).replaceAll('\\', '/'))
  const storeAssets = checkAssets(manifest, files, readImages(files), onDisk)
  const tests = stepUnitTests()
  const commands = runOrcaChecks()
  const checks = {
    manifestIdInvariant: { ok: manifest.id === pluginId && !('publisher' in manifest), expected: pluginId },
    capabilitiesZero: checkCapabilities(manifest, commands),
    storeAssets, privacyPaths, bannedBinaries,
    metadataSync: checkMetadata(files),
    nodeTests: { ok: tests.status === 'pass', ...tests },
    orcaCli: checkOrca(commands, manifest.screenshots, git('rev-parse', 'HEAD').trim(), !git('status', '--porcelain').trim(), strict),
  }
  return { ok: Object.values(checks).every((check) => check.ok || check.status === 'skipped'), checks }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let result
  try {
    const { values } = parseArgs({ options: { json: { type: 'boolean' }, 'strict-orca': { type: 'boolean' } } })
    result = verify(values['strict-orca'])
  } catch (error) {
    result = { ok: false, error: error.message }
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(result, null, 2))
  else if (result.error) console.error(result.error)
  else for (const [name, check] of Object.entries(result.checks)) {
    console.log(`[${check.status ?? (check.ok ? 'pass' : 'fail')}] ${name} ${check.reason ?? check.hits?.join(', ') ?? ''}`)
  }
  process.exitCode = result.ok ? 0 : 1
}
