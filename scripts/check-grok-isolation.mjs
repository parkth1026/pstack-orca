import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const grokHome = process.env.GROK_HOME || join(homedir(), '.grok')
const exe = process.platform === 'win32' ? join(grokHome, 'bin', 'agent-host.exe') : 'grok'

function inspect(env) {
  const data = JSON.parse(
    execFileSync(exe, ['inspect', '--json'], { env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }),
  )
  const plugin = data.plugins.find((p) => p.name === 'pstack' && p.enabled)
  if (!plugin) throw new Error('No enabled pstack plugin in Grok')
  const skills = data.skills.filter((s) => s.source.plugin_name === 'pstack')
  const names = new Set(skills.map((s) => s.name))
  const other = data.skills.filter(
    (s) => s.source.plugin_name !== 'pstack' && (names.has(s.name) || /^pstack-(tdd|teach|unslop)$/.test(s.name)),
  )
  const agents = data.agents.filter((a) => /(?:^|:)(?:pstack-)?(?:poteto-agent|comment-sicko)$/.test(a.name))
  const independent = new Set(['tdd', 'teach', 'unslop'])
  const port = data.skills.filter(
    (s) =>
      s.source.plugin_name === 'pstack-orca' ||
      /[\\/]\.(parkth1026-)?pstack-orca[\\/]/i.test(s.source.path ?? '') ||
      (s.source.plugin_name !== 'pstack' && !independent.has(s.name) && names.has(s.name)),
  )
  return {
    path: plugin.path,
    skills: skills.length,
    collisions: skills.filter((s) => s.collidesWith).length,
    externalSkills: other.map((s) => s.name),
    portOrUnknown: port.map((s) => s.name),
    ruleLoaded: data.projectInstructions?.some((r) =>
      /[\\/]\.cursor[\\/]rules[\\/]pstack-models\.mdc$/i.test(r.path),
    ),
    roles: agents.map((a) => a.name),
    poteto: data.skills.filter((s) => s.name === 'poteto-mode').map((s) => [s.invocableAs, s.source.path]),
  }
}

const clean = mkdtempSync(join(tmpdir(), 'grok-discovery-'))
try {
  const current = inspect(process.env)
  const isolated = inspect({ ...process.env, GROK_HOME: grokHome, USERPROFILE: clean, HOME: clean })
  console.log(JSON.stringify({ current, isolated }, null, 2))
  for (const result of [current, isolated]) {
    if (
      !result.skills ||
      result.skills !== current.skills ||
      result.path !== current.path ||
      result.collisions ||
      result.portOrUnknown.length ||
      result.externalSkills.length ||
      result.roles.length !== 2 ||
      result.roles.some((name) => !name.startsWith('pstack:'))
    )
      process.exitCode = 1
  }
} finally {
  rmSync(clean, { recursive: true, force: true })
}
