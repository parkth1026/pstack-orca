import { execFile, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { win32 } from 'node:path'
import { promisify } from 'node:util'
import { startGuideServer } from './scripts/guide-server.mjs'
import { autoResyncIfNeeded, cleanupLegacy, removeHosts, saveRouting, statusReport, syncHosts } from './scripts/install.mjs'
import { deletePrompt, listPrompts, resetPrompts, savePrompt, togglePinPrompt } from './scripts/prompts.mjs'
import { AGENT_ID_RE, formatRouting } from './scripts/routing.mjs'

const MANIFEST = JSON.parse(readFileSync(new URL('./orca-plugin.json', import.meta.url), 'utf8'))
const PLUGIN_VERSION = MANIFEST.version
const PLUGIN_ID = MANIFEST.id
const STATUS_BAR_ID = 'parkth1026-pstack'
const PROBE_CACHE_MS = 30_000
const MAX_PROMPT_BYTES = 32 * 1024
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
    const routingNote = report.routingError ? ` Routing error (using default): ${report.routingError}.` : ''
    return `pstack v${PLUGIN_VERSION} | installed: ${installed.join(', ') || 'none'} | routing: ${formatRouting(report.routing)}.${routingNote}${legacyNote}`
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

  const runPrompts = (input) => wrapIo(() => {
    const action = input?.action || 'list'
    const lang = input?.lang === 'en' ? 'en' : 'zh'
    if (action === 'list') return listPrompts({ lang })
    if (action === 'save') return savePrompt({ item: input?.item, lang })
    if (action === 'delete') return deletePrompt({ id: input?.id, lang })
    if (action === 'pin') return togglePinPrompt({ id: input?.id, lang })
    if (action === 'reset') return resetPrompts({ id: input?.id, lang })
    return { ok: false, code: 'invalid_config', message: `Unsupported prompts action: ${String(action)}` }
  })

  const runTargets = async () => collectTargets(orca, agentsCache)
  const runDispatch = async (input) => dispatchPrompt(orca, input)

  const ensureGuideServer = () => {
    guideServerPromise ??= startGuideServer({
      onTargets: runTargets,
      onPrompts: async (input) => runPrompts(input),
      onDispatch: runDispatch,
    }).catch((err) => {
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

  orca.panels.handle('prompts', async (input) => runPrompts(input))
  orca.panels.handle('targets', async () => runTargets())
  orca.panels.handle('dispatch', async (input) => runDispatch(input))
  orca.panels.handle('open-guide', async (input) => runOpenGuide(input))

  orca.commands.register('parkth1026-pstack.guide', async () => {
    const res = await runOpenGuide({})
    if (!res.ok) return `pstack guide error: ${res.message}`
    return res.navigated ? `Opened pstack Visual Guide (${res.url})` : 'Focused the open pstack Visual Guide tab, but could not move it to the requested section'
  })

  orca.commands.register('parkth1026-pstack.prompts', async () => {
    try {
      const listed = await orcaJson(['plugin', 'list', '--json'], { timeout: 4000 })
      const plugins = Array.isArray(listed?.plugins) ? listed.plugins : Array.isArray(listed) ? listed : []
      const match = plugins.find((p) => p?.id === PLUGIN_ID || String(p?.key || p?.pluginKey || '').endsWith(`.${PLUGIN_ID}`))
      const key = match?.pluginKey || match?.key || `local.${PLUGIN_ID}`
      await orcaJson(['plugin', 'open', String(key), '--panel', 'pstack-prompts', '--json'], { timeout: 4000 })
      return 'Opened pstack prompts panel'
    } catch (err) {
      return `pstack prompts error: ${err?.message || err}`
    }
  })
}

export async function deactivate() {
  const pending = guideServerPromise
  guideServerPromise = null
  const srv = await pending?.catch(() => null)
  await srv?.close()
}

function writeClipboard(text, platform = process.platform) {
  const specs = platform === 'win32'
    ? [['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[Console]::InputEncoding=[System.Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())']]]
    : platform === 'darwin'
      ? [['pbcopy', []]]
      : [['wl-copy', []], ['xclip', ['-selection', 'clipboard']]]

  const attempt = (index) => new Promise((resolve, reject) => {
    if (index >= specs.length) return reject(new Error('No clipboard utility available'))
    const [cmd, args] = specs[index]
    const child = spawn(cmd, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true })
    let stderr = ''
    child.stderr.on('data', (d) => { stderr += d.toString() })
    child.on('error', () => attempt(index + 1).then(resolve, reject))
    child.on('close', (code) => {
      if (code === 0) return resolve()
      if (index + 1 < specs.length) return attempt(index + 1).then(resolve, reject)
      reject(new Error(stderr.trim() || `${cmd} exited with code ${code}`))
    })
    child.stdin.end(text, 'utf8')
  })

  return attempt(0)
}

export async function collectTargets(orca, agentsCache) {
  const failures = []
  const ask = async (source, load) => {
    try {
      return await load()
    } catch (err) {
      const failure = `${source} unavailable: ${err?.message || err}`
      failures.push(failure)
      orca.log?.(failure)
      return null
    }
  }
  const liveSources = [
    ask('workspace.readContext', () => orca.host.call('workspace.readContext')),
    ask('agents.list', () => orca.host.call('agents.list')),
    ask('orca agent list', () => orcaJson(['agent', 'list', '--worktree', 'active', '--json'], { timeout: 4000 })),
  ]
  const [workspace, live, listed] = await Promise.all(liveSources)
  let agents = []
  try {
    agents = await agentsCache('installed')
  } catch {}
  if (failures.length === liveSources.length && agents.length === 0) return { ok: false, code: 'io_error', message: failures[0] }

  const agentRows = Array.isArray(live?.agents) ? live.agents : []

  const byTerminal = new Map()
  for (const row of agentRows) {
    if (row?.terminalId) byTerminal.set(row.terminalId, row)
  }
  const seenTerminals = new Set()
  const terminals = []
  for (const t of workspace?.terminals || []) {
    if (!t?.id || seenTerminals.has(t.id)) continue
    seenTerminals.add(t.id)
    const live = byTerminal.get(t.id)
    terminals.push({
      id: t.id,
      title: live?.title || t.title || t.id,
      agent: live?.agent || null,
      state: live?.state || null,
    })
  }
  for (const row of agentRows) {
    if (row?.terminalId && !seenTerminals.has(row.terminalId)) {
      seenTerminals.add(row.terminalId)
      terminals.push({
        id: row.terminalId,
        title: row.title || row.agent || row.terminalId,
        agent: row.agent || null,
        state: row.state || null,
      })
    }
  }

  const sessions = Array.isArray(listed?.agents) ? listed.agents : Array.isArray(listed) ? listed : []
  const chats = sessions
    .filter((a) => typeof a?.sessionId === 'string' && a.sessionId.startsWith('orca_session_id:') && !a.terminalId)
    .map((a) => ({ id: a.sessionId, title: a.title || a.agent || a.sessionId, agent: a.agent || null, state: a.state || null }))

  return {
    ok: true,
    workspace: workspace ? { id: workspace.workspaceId || null, displayName: workspace.displayName || '', branch: workspace.branch || '' } : null,
    terminals,
    chats,
    agents,
  }
}

export async function dispatchPrompt(orca, input) {
  const mode = input?.mode
  const text = typeof input?.text === 'string' ? input.text.trim() : ''
  if (!text) return { ok: false, code: 'invalid_config', message: 'Prompt text must not be empty' }
  if (Buffer.byteLength(text, 'utf8') > MAX_PROMPT_BYTES) {
    return { ok: false, code: 'invalid_config', message: 'Prompt text exceeds 32 KiB limit' }
  }

  try {
    if (mode === 'copy') {
      await writeClipboard(text)
      return { ok: true, mode, detail: 'Copied to clipboard' }
    }
    if (mode === 'fill-terminal' || mode === 'send-terminal') {
      const terminalId = typeof input?.targetId === 'string' ? input.targetId.trim() : ''
      if (!terminalId) return { ok: false, code: 'invalid_config', message: 'terminalId is required' }
      const enter = mode === 'send-terminal'
      const res = await orca.host.call('terminal.sendText', { terminalId, text, enter })
      if (!res?.accepted) return { ok: false, code: 'io_error', message: 'Terminal did not accept input' }
      return { ok: true, mode, detail: enter ? 'Sent to terminal' : 'Filled into terminal input' }
    }
    if (mode === 'send-chat') {
      const sessionId = typeof input?.targetId === 'string' ? input.targetId.trim() : ''
      if (!sessionId.startsWith('orca_session_id:')) {
        return { ok: false, code: 'invalid_config', message: 'Valid orca_session_id target is required' }
      }
      await orcaJson(['agent', 'send', sessionId, text, '--json'], { timeout: 8000 })
      return { ok: true, mode, detail: 'Sent to chat session' }
    }
    if (mode === 'launch-agent') {
      const agent = typeof input?.agent === 'string' ? input.agent.trim() : ''
      if (!AGENT_ID_RE.test(agent)) return { ok: false, code: 'invalid_config', message: `Invalid agent id: '${agent}'` }
      const ctx = await orca.host.call('workspace.readContext')
      const workspaceId = ctx?.workspaceId
      if (!workspaceId) return { ok: false, code: 'io_error', message: 'No active workspace to launch agent' }
      const res = await orca.host.call('agent.launch', { workspaceId, agent, prompt: text })
      return { ok: true, mode, terminalId: res?.terminalId || null, detail: `Launched ${agent}` }
    }
    return { ok: false, code: 'invalid_config', message: `Unsupported dispatch mode: ${String(mode)}` }
  } catch (err) {
    orca.log?.(`dispatch(${String(mode)}) failed: ${err?.message || err}`)
    return { ok: false, code: 'io_error', message: err?.message || String(err) }
  }
}
