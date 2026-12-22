import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const nativeHosts = Object.freeze({
  codex: 'Codex',
  claude: 'Claude Code',
  antigravity: 'Antigravity CLI',
})

// Orca v1.4.310, tui-agent-display-names.ts and skill-install-providers.ts.
// A null root means explicit file access only. Never place entries in official plugin homes.
const shared = [
  'gemini', 'droid', 'muse', 'autohand', 'goose', 'crush', 'command-code', 'mistral-vibe',
  'qwen-code', 'rovo', 'openclaw', 'devin', 'opencode', 'pi', 'amp', 'kilo', 'cline', 'kimi',
  'copilot', 'opencode2', 'mimo-code', 'minimax-code', 'prime-agent', 'qoder', 'qoder-cn',
  'codebuff', 'freebuff', 'ante', 'jcode', 'dsh', 'reasonix',
]
export const portableRoots = Object.freeze({
  ...Object.fromEntries(shared.map(id => [id, '.agents'])),
  continue: '.continue', trae: '.trae-cn', aug: '.augment', codebuddy: '.codebuddy',
  kiro: '.kiro', openclaude: '.openclaude',
  'claude-agent-teams': null, aider: null, hermes: null, cursor: null, grok: null,
})
export const portableKey = 'skills/pstack-orca/SKILL.md'
export const isPortable = id => typeof id === 'string' && Object.hasOwn(portableRoots, id)
export const supportedHosts = Object.freeze([...Object.keys(nativeHosts), 'omp', 'zcode', ...Object.keys(portableRoots)])

export function validPortableEntry(agent, entry, base, invokedBase = base) {
  if (!isPortable(agent) || !entry?.files || Object.keys(entry.files).length !== 1) return false
  const hash = entry.files[portableKey]
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) return false
  // Node resolves OS mount aliases in import.meta.url. Callers verify the invoked path before passing it here.
  const scope = portableRoots[agent]
  return [base, invokedBase].some(root =>
    entry.root === root || (scope && entry.root === join(dirname(root), scope)))
}

export function orcaCommand(env = process.env, execPath = process.execPath) {
  if (env.ORCA_CLI_COMMAND) return env.ORCA_CLI_COMMAND
  if (env.ORCA_DEV_REPO_ROOT) return 'orca-dev'
  if (process.platform === 'linux' && !env.ORCA_TERMINAL_HANDLE) return 'orca-ide'
  if (process.platform === 'win32' && /[\\/]orca\.exe$/i.test(execPath)) {
    const cli = join(dirname(execPath), 'resources', 'bin', 'orca.exe')
    if (existsSync(cli)) return cli
  }
  return 'orca'
}

export function orcaLaunch(env = process.env, execPath = process.execPath) {
  const command = orcaCommand(env, execPath)
  if (!env.ELECTRON_RUN_AS_NODE) return { command, env }
  const child = { ...env }
  delete child.ELECTRON_RUN_AS_NODE
  return { command, env: child }
}

export function executionMode(host, env = process.env) {
  if (env.ORCA_AGENT_SESSION_ID || env.ORCA_TERMINAL_HANDLE || /^(1|true)$/i.test(env.ORCA_STRUCTURED_SESSION))
    return 'orca'
  return Object.hasOwn(nativeHosts, host) ? host + '-native' : 'catalog'
}

export const selfAliases = ['auto', 'inherit-parent']
export const peerAliases = ['peer-1', 'peer-2']
const reserved = new Set([...selfAliases, ...peerAliases, 'current-cli', 'disabled', 'orca'])
export const isAgentId = id => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && !reserved.has(id)

export function queryOrca(...args) {
  const launch = orcaLaunch()
  let output
  let failed = false
  try {
    output = execFileSync(launch.command, ['agent', ...args, '--worktree', 'current', '--json'], {
      encoding: 'utf8',
      timeout: 30000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: launch.env,
    })
  } catch (error) {
    failed = true
    output = error.stdout
    if (!output) throw Error(error.code ? 'Orca unavailable: ' + error.code : 'Orca unavailable')
  }
  let result
  try {
    result = JSON.parse(output)
  } catch {
    throw new Error('Invalid Orca response')
  }
  const code = result?.error?.code
  if (failed || result?.ok !== true) throw Error(typeof code === 'string' && /^[a-z_]{1,64}$/.test(code) ? code : 'Orca unavailable')
  return result.result
}

export function installedAgents() {
  const agents = queryOrca('installed')?.agents
  if (!Array.isArray(agents) || !agents.every(a => typeof a?.id === 'string'))
    throw Error('Invalid Orca agent list')
  const ids = new Set(agents.map(a => a.id).filter(isAgentId))
  const known = supportedHosts.filter(id => ids.delete(id))
  return [...known, ...ids]
}
