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

export function orcaCommand(env = process.env) {
  return env.ORCA_CLI_COMMAND || (env.ORCA_DEV_REPO_ROOT ? 'orca-dev'
    : process.platform === 'linux' && !env.ORCA_TERMINAL_HANDLE ? 'orca-ide' : 'orca')
}

export function executionMode(host, env = process.env) {
  if (env.ORCA_AGENT_SESSION_ID || env.ORCA_TERMINAL_HANDLE || /^(1|true)$/i.test(env.ORCA_STRUCTURED_SESSION))
    return 'orca'
  return Object.hasOwn(nativeHosts, host) ? host + '-native' : 'catalog'
}
