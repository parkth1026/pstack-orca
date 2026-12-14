export const nativeHosts = Object.freeze({
  codex: 'Codex',
  claude: 'Claude Code',
  antigravity: 'Antigravity CLI',
})

export const supportedHosts = [...Object.keys(nativeHosts), 'omp', 'zcode']

export function executionMode(host, env = process.env) {
  if (env.ORCA_AGENT_SESSION_ID || env.ORCA_TERMINAL_HANDLE || /^(1|true)$/i.test(env.ORCA_STRUCTURED_SESSION))
    return 'orca'
  return Object.hasOwn(nativeHosts, host) ? host + '-native' : 'catalog'
}
