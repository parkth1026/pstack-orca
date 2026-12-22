import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { win32 } from 'node:path'
import { autoResyncIfNeeded, cleanupLegacy, FIRST_CLASS_HOSTS, removeHosts, saveRouting, statusReport, syncHosts } from './scripts/install.mjs'

const PLUGIN_VERSION = JSON.parse(readFileSync(new URL('./orca-plugin.json', import.meta.url), 'utf8')).version
const STATUS_BAR_ID = 'parkth1026-pstack'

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

export function detectAvailableAgents(orca, {
  execFile = execFileSync,
  env = process.env,
  execPath = process.execPath,
  platform = process.platform,
  pathExists = existsSync,
} = {}) {
  const launch = orcaLaunch(env, execPath, { platform, pathExists })
  try {
    const raw = execFile(launch.command, ['agent', 'installed', '--json'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: launch.env,
    })
    const parsed = JSON.parse(raw)
    const agents = parsed?.result?.agents
    if (parsed?.ok && Array.isArray(agents)) {
      const ids = [...new Set(agents.map((a) => a?.id).filter((id) => typeof id === 'string' && id.length > 0))]
      if (ids.length > 0) return ids
    }
  } catch (err) {
    orca?.log?.(`agent probe failed: ${err?.message || err}`)
  }
  return [...FIRST_CLASS_HOSTS]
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

  const refreshBar = async () => {
    const report = statusReport({ availableAgents: detectAvailableAgents(orca) })
    await updateStatusBar(orca, report)
    return report
  }

  await refreshBar()

  orca.commands.register('parkth1026-pstack.status', async () => {
    const report = await refreshBar()
    if (!report.ok) return `pstack error [${report.code}]: ${report.message}`
    const installed = report.firstClassHosts.filter((h) => h.installed).map((h) => h.id)
    const legacyNote = report.legacy.detected ? ` Legacy paths: ${report.legacy.paths.length}.` : ''
    return `pstack v${PLUGIN_VERSION} | installed: ${installed.join(', ') || 'none'} | worker=${report.routing.worker}, judge=${report.routing.judge}.${legacyNote}`
  })

  orca.panels.handle('status', async () => {
    const report = wrapIo(() => statusReport({ availableAgents: detectAvailableAgents(orca) }))
    await updateStatusBar(orca, report)
    return report
  })

  orca.panels.handle('sync', async (input) => {
    const res = wrapIo(() => syncHosts({ hosts: input?.hosts }))
    await updateStatusBar(orca, statusReport({ availableAgents: detectAvailableAgents(orca) }))
    return res
  })

  orca.panels.handle('remove', async (input) => {
    const res = wrapIo(() => removeHosts({ hosts: input?.hosts }))
    await updateStatusBar(orca, statusReport({ availableAgents: detectAvailableAgents(orca) }))
    return res
  })

  orca.panels.handle('save-routing', async (input) => wrapIo(() => saveRouting({
    worker: input?.worker,
    reviewers: input?.reviewers,
    judge: input?.judge,
  })))

  orca.panels.handle('cleanup-legacy', async (input) => {
    const res = wrapIo(() => cleanupLegacy({ confirm: input?.confirm }))
    await updateStatusBar(orca, statusReport({ availableAgents: detectAvailableAgents(orca) }))
    return res
  })
}
