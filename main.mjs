import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { currentClaudeProfile, install, pstackHome, readyHosts, recover, registry, status, summarize, summarizeImpact, uninstall } from './skill-placement.mjs'
import { detectPortable } from './portable.mjs'
import { orcaLaunch } from './runtime/execution.mjs'

const pluginRoot = dirname(fileURLToPath(import.meta.url))
const instructions = 'Open pstack setup in the sidebar. Select only agents that start pstack. Workers need no entry. Preview paths and confirm.'

function choices() {
  const home = homedir()
  const state = registry(home)
  const hosts = new Set([...state.hosts, ...readyHosts(home).map(h => h.agent)])
  let warning = ''
  try {
    for (const agent of detectPortable()) hosts.add(agent)
  } catch {
    warning = 'Orca could not list portable agents. Refresh to retry. Existing registrations are shown.'
  }
  return {
    agents: [...hosts], registered: state.hosts, warning,
    global: state.hosts.includes('claude') && currentClaudeProfile(home, state) === 'global',
  }
}

function panelHost() {
  const hosts = registry(homedir()).hosts
  if (!Array.isArray(hosts) || !hosts.length) throw Error('Install pstack on one agent before ordering models.')
  const visible = new Set(readyHosts().map(host => host.agent))
  try {
    for (const agent of detectPortable()) visible.add(agent)
  } catch { /* The model command reports a missing catalog. */ }
  return hosts.find(id => visible.has(id)) ?? hosts[0]
}

function models(args, input) {
  const home = homedir()
  const state = registry(home)
  if (!state.release) throw Error('Install pstack before ordering models.')
  const cli = join(pstackHome(home), 'releases', state.release, 'runtime', 'models.mjs')
  const launch = orcaLaunch()
  const env = { ...process.env, ORCA_CLI_COMMAND: launch.command, ORCA_STRUCTURED_SESSION: '1' }
  const result = spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8', input, windowsHide: true, timeout: 180_000, env, cwd: pluginRoot,
  })
  if (result.status !== 0) throw Error((result.stderr || result.error?.message || 'Model command failed').trim())
  return JSON.parse(result.stdout)
}

function describe(result) {
  const lines = [summarizeImpact(result.impact), 'Private bundle: ' + result.releaseRoot]
  for (const { agent, dir } of result.roles) lines.push(agent + ' roles: ' + dir)
  for (const host of result.impact.hosts) {
    if (!host.affected) lines.push(host.agent + ': ' + host.path)
    if (host.profile === 'global') lines.push('Warning: Grok can load duplicate Claude skills and roles.')
    if (host.profile === 'private') lines.push('Claude Code needs a separate CLAUDE_CONFIG_DIR. Default sessions will not see these commands.')
    if (/[\\/]\.agents[\\/]/.test(host.path)) lines.push('Other agents can discover the shared .agents entry.')
  }
  for (const entry of [...result.agents, ...result.roles]) {
    if (entry.skipped?.length) lines.push(entry.agent + ' will skip existing files: ' + entry.skipped.join(', '))
  }
  return lines.join('\n')
}

export default function activate(orca) {
  let pending
  let pendingFallback
  const command = (name, run) => {
    orca.commands.register('parkth1026-pstack.' + name, run)
    orca.panels.handle(name, run)
  }
  command('install', () => instructions)
  command('status', () => summarize(status(), { inOrca: true }) + '\n' + instructions)
  command('uninstall', input => {
    pending = undefined
    return summarize(uninstall({ dryRun: input?.dryRun === true }), { inOrca: true })
  })
  command('recover', () => {
    pending = undefined
    recover()
    return 'Recovery check complete. ' + instructions
  })
  orca.panels.handle('choices', choices)
  orca.panels.handle('preview', input => {
    pending = undefined
    const { agents, registered } = choices()
    const only = input?.agents
    if (!Array.isArray(only) || !only.length || new Set(only).size !== only.length ||
        only.some(id => !agents.includes(id)) || registered.some(id => !only.includes(id)))
      throw Error('Agent selection changed or is empty. Refresh and select again.')
    const options = { only: [...only], intent: 'panel' }
    if (only.includes('claude')) options.claudeProfile = input.global === true ? 'global' : 'private'
    let plan
    const result = install({ ...options, dryRun: true, onPlan: key => { plan = key } })
    pending = { token: randomUUID(), plan, options }
    return { token: pending.token, text: describe(result) }
  })
  orca.panels.handle('cancel', input => {
    if (input?.token === pending?.token) pending = undefined
    return true
  })
  orca.panels.handle('apply', input => {
    if (!pending || pending.token !== input?.token) throw Error('Review the installation again.')
    const { options, plan } = pending
    pending = undefined
    const result = install({ ...options, onPlan: key => {
      if (plan !== key) throw Error('The installation changed. Refresh and review the paths again.')
    } })
    return summarize(result, { inOrca: true, includeImpact: false })
  })
  orca.panels.handle('fallback-board', () => models(['fallback-board', panelHost()]))
  orca.panels.handle('fallback-preview', input => {
    pendingFallback = undefined
    const host = panelHost()
    const preview = models(['fallback-preview', host], JSON.stringify({ lists: input?.lists }))
    if (preview.state !== 'preview' || !preview.confirm)
      return { token: '', text: preview.summary + '\nNo change to save.' }
    pendingFallback = { token: preview.confirm, host, markdown: preview.markdown }
    return { token: preview.confirm, text: preview.summary }
  })
  orca.panels.handle('fallback-cancel', input => {
    if (input?.token === pendingFallback?.token) pendingFallback = undefined
    return true
  })
  orca.panels.handle('fallback-apply', input => {
    if (!pendingFallback || pendingFallback.token !== input?.token) throw Error('Review the order again.')
    const { host, markdown, token } = pendingFallback
    pendingFallback = undefined
    const saved = models(['setup', host, 'custom', '--confirm', token], markdown)
    return saved.state === 'saved' ? 'Saved model fallback order.' : saved.state
  })
}
