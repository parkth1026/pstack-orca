import { execFile, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { win32 } from 'node:path'
import { promisify } from 'node:util'
import { startGuideServer } from './scripts/guide-server.mjs'
import { autoResyncIfNeeded, cleanupLegacy, removeHosts, saveRouting, statusReport, syncHosts } from './scripts/install.mjs'
import { AGENT_ID_RE, formatRouting } from './scripts/routing.mjs'

const MANIFEST = JSON.parse(readFileSync(new URL('./orca-plugin.json', import.meta.url), 'utf8'))
const PLUGIN_VERSION = MANIFEST.version
const STATUS_BAR_ID = 'parkth1026-pstack'
const PROBE_CACHE_MS = 30_000
const UNSAFE_CMD_RE = /["%!&|<>^\r\n]/
const SECTION_RE = /^[a-z0-9-]+$/i
const AGENT_NAMES = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity', opencode: 'OpenCode', copilot: 'GitHub Copilot' }
const execFileAsync = promisify(execFile)
let guideServerPromise = null

function resolveOrcaCommand(env = process.env, execPath = process.execPath, { platform = process.platform, pathExists = existsSync } = {}) {
  if (env.ORCA_CLI_COMMAND) return env.ORCA_CLI_COMMAND
  if (env.ORCA_DEV_REPO_ROOT) return 'orca-dev'
  if (platform === 'linux' && !env.ORCA_TERMINAL_HANDLE) return 'orca-ide'
  if (platform === 'win32' && /[\\/]orca\.exe$/i.test(execPath)) {
    const cli = win32.join(win32.dirname(execPath), 'resources', 'bin', 'orca.exe')
    if (pathExists(cli)) return cli
  }
  return 'orca'
}

export function orcaLaunch(env = process.env, execPath = process.execPath, options = {}) {
  const command = resolveOrcaCommand(env, execPath, options)
  const hasRunAsNode = Object.keys(env).some((k) => k.toLowerCase() === 'electron_run_as_node')
  if (!hasRunAsNode) return { command, env }
  const childEnv = {}
  for (const [k, v] of Object.entries(env)) {
    if (k.toLowerCase() !== 'electron_run_as_node') childEnv[k] = v
  }
  return { command, env: childEnv }
}

async function execOrca(command, args, options) {
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(command)) {
    for (const part of [command, ...args]) {
      if (typeof part !== 'string' || UNSAFE_CMD_RE.test(part)) {
        throw new Error(`Unsafe cmd.exe argument: '${String(part)}'`)
      }
    }
    const line = [command, ...args].map((part) => `"${part}"`).join(' ')
    const { stdout } = await execFileAsync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], {
      ...options,
      windowsVerbatimArguments: true,
    })
    return stdout
  }
  const { stdout } = await execFileAsync(command, args, options)
  return stdout
}

async function orcaJson(args, {
  run = execOrca,
  env = process.env,
  execPath = process.execPath,
  platform = process.platform,
  pathExists = existsSync,
  timeout = 5000,
} = {}) {
  const launch = orcaLaunch(env, execPath, { platform, pathExists })
  let raw
  try {
    raw = await run(launch.command, args, {
      encoding: 'utf8',
      windowsHide: true,
      timeout,
      maxBuffer: 8 * 1024 * 1024,
      env: launch.env,
    })
  } catch (err) {
    if (!err?.killed && typeof err?.stdout === 'string' && err.stdout.trim()) {
      let parsed
      try { parsed = JSON.parse(err.stdout) } catch {}
      if (parsed?.ok === false && parsed?.error?.message) throw new Error(parsed.error.message)
    }
    throw err
  }
  const parsed = JSON.parse(raw)
  if (!parsed?.ok) throw new Error(parsed?.error?.message || `orca ${args.join(' ')} failed`)
  return parsed.result
}

export async function detectAgents(orca, options) {
  try {
    const result = await orcaJson(['agent', 'installed', '--json'], options)
    const agents = new Map()
    for (const a of result?.agents ?? []) {
      if (typeof a?.id === 'string' && a.id) agents.set(a.id, { id: a.id, name: a.name || AGENT_NAMES[a.id] || a.id })
    }
    return [...agents.values()]
  } catch (err) {
    orca?.log?.(`agent probe failed: ${err?.message || err}`)
    return []
  }
}

export async function listAgentModels(agent, options) {
  if (typeof agent !== 'string' || !AGENT_ID_RE.test(agent)) {
    throw new Error(`Invalid agent id: '${String(agent)}'`)
  }
  const args = ['agent', 'models', '--agent', agent]
  let result
  try {
    result = await orcaJson([...args, '--worktree', 'current', '--json'], { timeout: 20000, ...options })
  } catch (err) {
    const detail = err?.cmd ? (err.stderr || '') : (err?.message || '')
    if (err?.killed || !/workspace|worktree/i.test(detail)) throw err
    // `current` fails when no workspace is open.
    result = await orcaJson([...args, '--json'], { timeout: 20000, ...options })
  }
  return (result?.models ?? [])
    .filter((m) => typeof m?.id === 'string' && m.id)
    .map((m) => ({
      id: m.id,
      label: m.label || m.id,
      isDefault: m.isDefault === true,
      efforts: (m.efforts ?? []).map((e) => (typeof e === 'string' ? e : e?.value)).filter(Boolean),
    }))
}

function cached(load, keep = () => true) {
  const entries = new Map()
  return (key) => {
    const hit = entries.get(key)
    if (hit && Date.now() - hit.at < PROBE_CACHE_MS) return hit.value
    const value = load(key)
    entries.set(key, { at: Date.now(), value })
    value.then((v) => keep(v) || entries.delete(key), () => entries.delete(key))
    return value
  }
}

async function updateStatusBar(orca, report) {
  if (!orca?.host?.has?.('statusBar.update')) return
  const installed = report?.ok ? report.firstClassHosts.filter((h) => h.installed).map((h) => h.id) : []
  let text = `pstack (not installed)`
  let tone = 'neutral'
  let tooltip = 'pstack: No hosts installed. Open pstack setup to sync.'
  if (report?.ok && report.legacy?.detected) {
    text = `pstack (legacy)`
    tone = 'warning'
    tooltip = `pstack: Legacy installation detected (${report.legacy.paths.length} paths).`
  } else if (installed.length > 0) {
    text = `pstack v${PLUGIN_VERSION}`
    tone = 'success'
    tooltip = `pstack v${PLUGIN_VERSION}: ${installed.join(', ')}`
  }
  try {
    await orca.host.call('statusBar.update', { id: STATUS_BAR_ID, text, tone, tooltip })
  } catch (err) {
    orca?.log?.(`statusBar.update failed: ${err?.message || err}`)
  }
}

function wrapIo(fn) {
  try {
    return fn()
  } catch (err) {
    return { ok: false, code: 'io_error', message: err?.message || String(err) }
  }
}

export default async function activate(orca) {
  const resync = wrapIo(() => autoResyncIfNeeded())
  if (resync?.autoResynced) {
    orca.log?.(`auto-resync: ${resync.ok ? `synced ${resync.synced.join(', ')}` : resync.message}`)
  }

  const agentsCache = cached(() => detectAgents(orca), (agents) => agents.length > 0)
  const modelsCache = cached((agent) => listAgentModels(agent))

  const refreshBar = async () => {
    const report = statusReport()
    await updateStatusBar(orca, report)
    return report
  }

  await refreshBar()

  orca.commands.register('parkth1026-pstack.status', async () => {
    const report = await refreshBar()
    if (!report.ok) return `pstack error [${report.code}]: ${report.message}`
    const installed = report.firstClassHosts.filter((h) => h.installed).map((h) => h.id)
    const legacyNote = report.legacy.detected ? ` Legacy paths: ${report.legacy.paths.length}.` : ''
    const advisoryNote = report.legacy.advisoryPaths?.length ? ` Legacy advisories (manual cleanup): ${report.legacy.advisoryPaths.length}.` : ''
    const routingNote = report.routingError ? ` Routing error (using default): ${report.routingError}.` : ''
    return `pstack v${PLUGIN_VERSION} | installed: ${installed.join(', ') || 'none'} | routing: ${formatRouting(report.routing)}.${routingNote}${legacyNote}${advisoryNote}`
  })

  orca.panels.handle('status', async () => {
    const agents = await agentsCache('installed')
    const report = wrapIo(() => statusReport({ agents }))
    await updateStatusBar(orca, report)
    return report
  })

  orca.panels.handle('agent-models', async (input) => {
    const agent = input?.agent
    if (typeof agent !== 'string' || !AGENT_ID_RE.test(agent)) {
      return { ok: false, code: 'invalid_config', message: `Invalid agent id: '${String(agent)}'` }
    }
    try {
      return { ok: true, agent, models: await modelsCache(agent) }
    } catch (err) {
      orca.log?.(`model probe failed for ${agent}: ${err?.message || err}`)
      return { ok: false, code: 'io_error', message: err?.message || String(err) }
    }
  })

  orca.panels.handle('sync', async (input) => {
    const res = wrapIo(() => syncHosts({ hosts: input?.hosts }))
    await refreshBar()
    return res
  })

  orca.panels.handle('remove', async (input) => {
    const res = wrapIo(() => removeHosts({ hosts: input?.hosts }))
    await refreshBar()
    return res
  })

  orca.panels.handle('save-routing', async (input) => wrapIo(() => saveRouting({ routing: input?.routing })))

  orca.panels.handle('cleanup-legacy', async (input) => {
    const res = wrapIo(() => cleanupLegacy({ confirm: input?.confirm }))
    await refreshBar()
    return res
  })

  const ensureGuideServer = () => {
    guideServerPromise ??= startGuideServer().catch((err) => {
      guideServerPromise = null
      throw err
    })
    return guideServerPromise
  }

  const runOpenGuide = async (input) => {
    try {
      const srv = await ensureGuideServer()
      const section = typeof input?.section === 'string' && SECTION_RE.test(input.section) ? input.section : 'autonomy'
      const lang = input?.lang === 'en' ? 'en' : input?.lang === 'zh' ? 'zh' : ''
      const suffix = lang ? `#${section}?lang=${lang}` : `#${section}`
      const targetUrl = `${srv.url}${suffix}`

      let reused = false
      let navigated = true
      try {
        const tabs = await orcaJson(['tab', 'list', '--json'], { timeout: 4000 })
        const list = Array.isArray(tabs?.tabs) ? tabs.tabs : Array.isArray(tabs) ? tabs : []
        const existing = list.find((t) => typeof t?.url === 'string' && t.url.startsWith(srv.url))
        const pageId = existing?.browserPageId || existing?.id
        if (pageId) {
          await orcaJson(['tab', 'switch', '--page', String(pageId), '--focus', '--json'], { timeout: 4000 })
          reused = true
          navigated = false
          await orcaJson(['goto', '--url', targetUrl, '--page', String(pageId), '--json'], { timeout: 6000 })
          navigated = true
        }
      } catch (err) {
        orca.log?.(`guide tab reuse failed: ${err?.message || err}`)
      }

      if (!reused) {
        await orcaJson(['tab', 'create', '--url', targetUrl, '--focus', '--json'], { timeout: 6000 })
      }
      return { ok: true, url: targetUrl, reused, navigated }
    } catch (err) {
      orca.log?.(`open-guide failed: ${err?.message || err}`)
      return { ok: false, code: 'io_error', message: err?.message || String(err) }
    }
  }

  orca.panels.handle('open-guide', async (input) => {
    if (input?.action !== 'copy-command') return runOpenGuide(input)
    const { command } = input
    if (typeof command !== 'string' || !/^[/$][a-z][a-z-]*(?: [^\r\n]+)?$/.test(command) || command.length > 1024) {
      return { ok: false, code: 'invalid_config', message: 'Expected a Quick Start command' }
    }
    try {
      await writeClipboard(command)
      return { ok: true, copied: true }
    } catch (err) {
      return { ok: false, code: 'io_error', message: err.message }
    }
  })

  orca.commands.register('parkth1026-pstack.guide', async () => {
    const res = await runOpenGuide({})
    if (!res.ok) return `pstack guide error: ${res.message}`
    return res.navigated ? `Opened pstack Visual Guide (${res.url})` : 'Focused the open pstack Visual Guide tab, but could not move it to the requested section'
  })
}

export async function deactivate() {
  const pending = guideServerPromise
  guideServerPromise = null
  const srv = await pending?.catch(() => null)
  await srv?.close()
}

async function writeClipboard(text) {
  const specs = process.platform === 'win32'
    ? [['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[Console]::InputEncoding=[System.Text.Encoding]::UTF8; Set-Clipboard -ErrorAction Stop -Value ([Console]::In.ReadToEnd())']]]
    : process.platform === 'darwin'
      ? [['pbcopy', []]]
      : [['wl-copy', []], ['xclip', ['-selection', 'clipboard']]]

  for (const [cmd, args] of specs) {
    try {
      await new Promise((resolve, reject) => {
        const child = spawn(cmd, args, { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true, timeout: 5000 })
        child.once('error', reject)
        child.stdin.once('error', reject)
        child.once('close', (code) => code === 0 ? resolve() : reject(new Error(`${cmd} exited with ${code}`)))
        child.stdin.end(text, 'utf8')
      })
      return
    } catch (err) {
      if (cmd !== 'wl-copy') throw err
    }
  }
}
