import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = mkdtempSync(join(tmpdir(), 'claude startup '))
const home = join(root, 'profile')
const config = join(home, '.claude')
const cwd = join(root, 'project')
const other = join(root, 'other plugin')
const settings = join(config, 'settings.json')
const grok = join(homedir(), '.grok')
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
  /^(path|pathext|systemroot|windir|comspec|programfiles.*|programdata|systemdrive|os)$/i.test(k)))
Object.assign(env, {
  HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: config, GROK_HOME: grok,
  APPDATA: join(home, 'AppData/Roaming'), LOCALAPPDATA: join(home, 'AppData/Local'),
  TEMP: root, TMP: root, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1',
  CLAUDE_CODE_PLUGIN_DIRS: other,
})
const place = fileURLToPath(new URL('../../../scripts/place.mjs', import.meta.url))
const expected = readdirSync(new URL('../../../tree/skills/', import.meta.url)).map(n => 'pstack-orca:' + n).sort()
const json = file => JSON.parse(readFileSync(file))
const exec = (exe, args, input = '') => execFileSync(exe, args, {
  env, cwd, input, windowsHide: true, timeout: 60000, maxBuffer: 32 * 1024 * 1024, encoding: 'utf8',
})
const cli = (action, ...args) => JSON.parse(exec(process.execPath, [place, action, '--agent', 'claude', '--home', home, '--json', ...args]))
const names = items => items.map(x => x.name).filter(n => n.startsWith('pstack-orca:')).sort()
const report = {}
const roles = ['pstack-orca:comment-sicko', 'pstack-orca:poteto-agent']
const plugin = join(home, '.parkth1026-pstack-orca/claude-plugin')
const market = 'pstack-orca-private'
const key = 'pstack-orca@' + market

function probe(stage, active, args = []) {
  const control = { type: 'control_request', request_id: 'startup', request: { subtype: 'initialize' } }
  const output = exec('claude.exe', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json',
    '--verbose', ...args], JSON.stringify(control) + '\n')
  const init = output.trim().split('\n').map(JSON.parse).find(m => m.type === 'control_response').response.response
  assert.deepEqual(names(init.commands), active ? expected : [])
  assert.deepEqual(names(init.agents), active ? roles : [])
  assert.ok(init.commands.some(x => x.name === 'other:keep'))
  assert.ok(!existsSync(join(config, 'plugins/cache', market)))
  const data = JSON.parse(exec(join(grok, 'bin/agent-host.exe'), ['inspect', '--json']))
  const official = data.skills.filter(s => s.source.plugin_name === 'pstack')
  const officialRoles = data.agents.filter(a => /(?:^|:)(?:comment-sicko|poteto-agent)$/.test(a.name)).map(a => a.name).sort()
  assert.deepEqual(officialRoles, ['pstack:comment-sicko', 'pstack:poteto-agent'])
  assert.equal(official.length, 60)
  assert.equal(official.filter(s => s.collidesWith).length, 0)
  for (const list of [data.plugins, data.skills, data.agents])
    assert.ok(!list.some(x => /pstack-orca/i.test([x.name, x.path, x.source?.plugin_name, x.source?.path].join(' '))))
  report[stage] = { commands: names(init.commands).length, roles: names(init.agents).length, other: true,
    grok: { official: official.length, roles: officialRoles.length, port: 0, collisions: 0 } }
}

try {
  mkdirSync(cwd)
  mkdirSync(config, { recursive: true })
  mkdirSync(join(other, '.claude-plugin'), { recursive: true })
  mkdirSync(join(other, 'skills/keep'), { recursive: true })
  writeFileSync(join(other, '.claude-plugin/plugin.json'), JSON.stringify({ name: 'other', version: '1.0.0' }))
  writeFileSync(join(other, 'skills/keep/SKILL.md'), '---\nname: keep\ndescription: Keep this plugin\n---\nTest.')
  const initial = { env: { TEST_KEEP: 'first' } }
  writeFileSync(settings, JSON.stringify(initial))
  report.claude = exec('claude.exe', ['--version']).trim()
  report.grok = exec(join(grok, 'bin/agent-host.exe'), ['--version']).trim()
  probe('baseline', false)
  const preview = cli('install', '--dry-run')
  assert.deepEqual(json(settings), initial)
  assert.ok(!existsSync(plugin))
  const result = cli('install')
  assert.deepEqual(result.impact, preview.impact)
  report.release = result.impact.targetRelease
  assert.deepEqual(json(settings).env, initial.env)
  assert.equal(cli('status').claudeSettings.registered, true)
  probe('installed', true)
  probe('newSession', true)
  const loaded = JSON.parse(exec('claude.exe', ['plugin', 'list', '--json'])).find(p => p.id === key)
  assert.equal(loaded?.readFromFolder, plugin)
  assert.ok(!existsSync(loaded.installPath))
  const again = cli('install')
  assert.equal(again.impact.registryChanged, false)
  assert.equal(again.impact.hosts[0].filesChanged, 0)
  probe('repeat', true)
  probe('legacyFlag', true, ['--plugin-dir', plugin])
  const updated = json(settings)
  updated.env.TEST_KEEP = 'second'
  writeFileSync(settings, JSON.stringify(updated))
  const removal = cli('uninstall', '--dry-run')
  assert.deepEqual(cli('uninstall').impact, removal.impact)
  assert.deepEqual(json(settings), { env: { TEST_KEEP: 'second' } })
  assert.ok(!json(join(config, 'plugins/known_marketplaces.json'))[market])
  assert.ok(!json(join(config, 'plugins/installed_plugins.json')).plugins[key])
  probe('removed', false)
  cli('install')
  probe('reinstalled', true)
  console.log(JSON.stringify(report, null, 2))
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
