// Optional integration check. Only the two CLI discovery commands run outside the installer.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { digest } from '../runtime/integrity.mjs'
import { install, pstackHome, uninstall } from '../skill-placement.mjs'

const grokHome = resolve(process.env.GROK_HOME || join(homedir(), '.grok'))
const grok = process.platform === 'win32' ? join(grokHome, 'bin', 'agent-host.exe') : 'grok'
const claude = process.argv[2] || 'claude'
const home = mkdtempSync(join(tmpdir(), 'pstack-hosts-'))
const cwd = join(home, 'project')
const profile = join(pstackHome(home), 'claude-profile')
const global = join(home, '.claude')
const rule = '.cursor/rules/pstack-models.mdc'
const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(systemroot|comspec|path|pathext|temp|tmp|windir|ProgramFiles|ProgramFiles\(x86\)|SystemDrive)$/i.test(key)))
Object.assign(environment, {
  HOME: home, USERPROFILE: home, CODEX_HOME: join(home, '.codex'),
  APPDATA: join(home, 'AppData/Roaming'), LOCALAPPDATA: join(home, 'AppData/Local'),
})
const result = { grok: {}, claude: {} }
const hash = file => existsSync(file) ? digest(readFileSync(file)) : null
const rules = () => [join(home, rule), join(homedir(), rule), join(homedir(), '.claude/rules/pstack-models.md')].map(hash)
const roles = ['comment-sicko', 'poteto-agent']

function run(exe, args, env, input = '') {
  return execFileSync(exe, args, {
    cwd, input, env: { ...environment, ...env }, encoding: 'utf8', windowsHide: true,
    timeout: 60000, maxBuffer: 64 * 1024 * 1024,
  })
}

let baseline
function inspect(step) {
  const data = JSON.parse(run(grok, ['inspect', '--json'], { GROK_HOME: grokHome }))
  const plugin = data.plugins.find(p => p.name === 'pstack' && p.enabled)
  assert.ok(plugin, 'Enable official pstack in Grok first')
  const official = data.skills.filter(s => s.source.plugin_name === 'pstack')
  const names = new Set(official.map(s => s.name))
  const identity = {
    location: plugin.path, rules: rules(),
    skills: official.map(s => [s.name, s.source.path, digest(readFileSync(s.source.path))]).sort(),
  }
  if (!baseline) baseline = identity
  assert.ok(official.length > 0)
  assert.ok(JSON.stringify(identity) === JSON.stringify(baseline), 'Official sources or rules changed')
  const others = data.skills.filter(s => s.source.plugin_name !== 'pstack' && names.has(s.name))
  result.grok[step] = {
    official: official.length, collisions: official.filter(s => s.collidesWith).length,
    roles: data.agents.map(a => a.name).filter(n => roles.includes(n.split(':').at(-1))).sort(),
    ruleLoaded: data.projectInstructions?.some(r => resolve(r.path) === join(home, rule)) ?? false,
    otherSources: others.map(s => s.invocableAs).sort(),
  }
  return result.grok[step]
}

function initialize(dir) {
  const request = { type: 'control_request', request_id: 'discovery', request: { subtype: 'initialize' } }
  const output = run(claude, [
    '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--no-session-persistence', '--setting-sources', 'user', '--strict-mcp-config',
  ], {
    CLAUDE_CONFIG_DIR: dir, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    DISABLE_AUTOUPDATER: '1', ANTHROPIC_BASE_URL: 'http://127.0.0.1:1',
  }, JSON.stringify(request) + '\n')
  const init = output.split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l))
    .find(m => m.type === 'control_response' && m.response?.request_id === request.request_id)?.response?.response
  assert.ok(init, 'Claude Code did not return a command list')
  const entries = readdirSync(join(profile, 'skills'))
  const commands = init.commands.map(c => c.name).filter(name => entries.includes(name)).sort()
  return { commands, roles: init.agents.map(a => a.name).filter(name => roles.includes(name)).sort() }
}

try {
  for (const dir of [cwd, global, environment.CODEX_HOME, environment.APPDATA, environment.LOCALAPPDATA, join(home, '.cursor/rules')])
    mkdirSync(dir, { recursive: true })
  writeFileSync(join(home, rule), '---\nalwaysApply: true\n---\n# Isolated discovery fixture\n')
  const clean = inspect('clean')
  assert.equal(clean.collisions, 0)
  assert.deepEqual(clean.roles, roles.map(name => 'pstack:' + name))
  assert.ok(clean.ruleLoaded)
  install({ home, only: ['codex', 'cursor', 'grok'] })
  assert.deepEqual(inspect('portable'), clean)
  const addClaude = claudeProfile => install({ home, only: ['claude'], claudeProfile })
  const { releaseRoot } = addClaude()
  assert.deepEqual(inspect('private'), clean)
  for (const id of ['poteto-mode', ...roles.map(role => 'role:' + role)]) {
    const checked = JSON.parse(run(process.execPath, [join(releaseRoot, 'runtime/check.mjs'), 'claude', id],
      { CLAUDE_CONFIG_DIR: profile }))
    assert.ok(existsSync(checked.path))
  }
  result.claude.private = initialize(profile)
  result.claude.default = initialize(global)
  assert.deepEqual(result.claude.private.roles, roles)
  assert.deepEqual(result.claude.default, { commands: [], roles: [] })
  const absent = readdirSync(join(profile, 'skills')).filter(id => !result.claude.private.commands.includes(id))
  assert.ok(absent.every(id => id === 'typescript-best-practices'), 'Missing Claude commands: ' + absent.join(', '))
  addClaude('global')
  const shared = inspect('global')
  assert.ok(shared.collisions > 0)
  addClaude('private')
  assert.deepEqual(inspect('migrated'), clean)
  uninstall({ home, only: ['claude'] })
  assert.deepEqual(inspect('removed'), clean)
  const third = join(global, 'skills/teach')
  mkdirSync(third, { recursive: true })
  const file = join(third, 'SKILL.md')
  writeFileSync(file, '---\nname: teach\ndescription: User skill\n---\nOriginal\n')
  const user = hash(file)
  const thirdParty = inspect('thirdParty')
  assert.equal(thirdParty.collisions, 1)
  addClaude()
  assert.deepEqual(inspect('thirdPartyPrivate'), thirdParty)
  assert.equal(hash(file), user)
  console.log(JSON.stringify(result, null, 2))
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 4 })
}
