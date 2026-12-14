import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
const home = mkdtempSync(join(tmpdir(), 'filter-'))
const cwd = join(home, 'project'),
  market = join(home, 'private')
const env = {
  HOME: home,
  USERPROFILE: home,
  GROK_HOME: join(home, '.grok'),
  CLAUDE_CONFIG_DIR: join(home, '.claude'),
  APPDATA: join(home, 'AppData/Roaming'),
  LOCALAPPDATA: join(home, 'AppData/Local'),
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  DISABLE_AUTOUPDATER: '1',
}
for (const k of ['SystemRoot', 'PATH', 'TEMP', 'TMP', 'ComSpec', 'PATHEXT']) env[k] = process.env[k]
const run = (exe, ...args) =>
  execFileSync(join(homedir(), exe), args, {
    cwd,
    env,
    windowsHide: true,
    timeout: 30000,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 16777216,
  })
const grok = (...args) => run('.grok/bin/agent-host.exe', ...args)
const claude = (...args) => run('.local/bin/claude.exe', 'plugin', ...args)
const write = (file, o) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof o === 'string' ? o : JSON.stringify(o))
}
const read = (file) => JSON.parse(readFileSync(file))
function inspect(user = '', project = '') {
  write(
    join(home, '.grok/config.toml'),
    user.includes('[plugins]')
      ? user.replace('[plugins]', '[plugins]\nenabled=["pstack"]')
      : '[plugins]\nenabled=["pstack"]\n' + user,
  )
  write(join(cwd, '.grok/config.toml'), project)
  return JSON.parse(grok('inspect', '--json'))
}
const names = ['pstack-orca', 'keep']
function plugin(root, name, version) {
  write(join(root, '.claude-plugin/plugin.json'), { name, version, description: 'probe' })
  if (name === names[0]) {
    for (const folder of ['skills', 'agents'])
      cpSync(join(import.meta.dirname, '../../../tree', folder), join(root, folder), { recursive: true })
    return
  }
  for (const [path, id] of [
    ['skills/' + name + '/SKILL.md', name],
    ['agents/' + name + '-agent.md', name + '-agent'],
  ])
    write(join(root, path), '---\nname: ' + id + '\ndescription: local probe\n---\nLocal probe.')
}
try {
  mkdirSync(cwd)
  const installed = join(homedir(), '.grok/installed-plugins')
  const [key, item] = Object.entries(read(join(installed, 'registry.json')).repos).find(
    ([, v]) => v.plugins?.pstack,
  )
  assert.match(key, /^plugins-pstack-[a-z0-9]+$/)
  const path = join(home, '.grok/installed-plugins', key)
  cpSync(join(installed, key, 'pstack'), join(path, 'pstack'), { recursive: true })
  write(join(home, '.grok/installed-plugins/registry.json'), {
    version: 1,
    repos: { [key]: { ...item, path } },
  })
  console.log(grok('--version').trim(), item.kind.commit)
  write(join(market, '.claude-plugin/marketplace.json'), {
    name: 'isolab',
    owner: { name: 'lab' },
    plugins: names.map((name) => ({ name, source: './' + name, version: '0.1.0', description: 'probe' })),
  })
  for (const name of names) plugin(join(market, name), name, '0.1.0')
  claude('marketplace', 'add', market, '--scope', 'user')
  claude('install', 'keep@isolab', '--scope', 'user')
  const target = names[0],
    id = target + '@isolab'
  const off = (key) => '[plugins]\ndisabled=' + JSON.stringify([key])
  const disabled = off(target)
  claude('install', id, '--scope', 'project')
  const dir = join(home, '.claude/plugins/cache/isolab', target, '0.1.0')
  function check(label, on, user = '', project = '', version = '0.1.0') {
    const r = inspect(user, project)
    const counts = [...names, 'pstack'].map((n) =>
      ['skills', 'agents'].map((k) => r[k].filter((s) => s.source.plugin_name === n).length),
    )
    const p = r.plugins.find((p) => p.name === target)
    console.log(label, counts, r.projectTrusted, p.enabled)
    assert.deepEqual(counts, [on ? [61, 2] : [0, 0], [1, 1], [60, 2]])
    assert.equal(p.enabled, on)
    assert.equal(p.path, join(dirname(dir), version))
    if (!on)
      assert.equal(r.skills.filter((s) => s.source.plugin_name === 'pstack' && s.collidesWith).length, 0)
  }
  check('Claude project', false)
  assert.equal(JSON.parse(grok('--trust', 'inspect', '--json')).projectTrusted, true)
  check('Claude project trusted', false)
  check('Claude project forced', false, '', '[plugins]\nenabled=["pstack-orca"]')
  check('Claude project filtered', false, disabled, '[plugins]\nenabled=["pstack-orca"]')
  claude('uninstall', id, '--scope', 'project')
  claude('install', id, '--scope', 'user')
  check('normal', true)
  assert.throws(() => grok('plugin', 'disable', target), /Plugin "pstack-orca" not found/)
  check('disabled', false, disabled)
  const input =
    JSON.stringify({ type: 'control_request', request_id: 'test', request: { subtype: 'initialize' } }) + '\n'
  const lines = execFileSync(
    join(homedir(), '.local/bin/claude.exe'),
    ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose'],
    { cwd, env, timeout: 30000, encoding: 'utf8', windowsHide: true, input },
  )
    .trim()
    .split('\n')
  const response = lines.map((line) => JSON.parse(line)).find((m) => m.type === 'control_response')
    .response.response
  const loaded = ['commands', 'agents'].map(
    (k) => response[k].filter((x) => x.name.startsWith(target + ':')).length,
  )
  console.log('Claude', loaded)
  assert.deepEqual(loaded, [61, 2])
  check('project config', false, '', disabled)
  check('project enable', false, disabled, '[plugins]\nenabled=["pstack-orca"]')
  check('project disable another', false, disabled, off('other'))
  check('market ID', true, off(id))
  check('path', true, off(dir))
  check('glob', true, off('pstack-*'))
  check('ignore', true, '[skills]\nignore=' + JSON.stringify([dir]))
  check('ignore-child', true, '[skills]\nignore=' + JSON.stringify([join(dir, 'skills', 'poteto-mode')]))
  check('toggle', true, '[subagents.toggle]\n"pstack-orca:poteto-agent"=false')
  check('compat', true, '[compat.claude]\nskills=false\nagents=false')
  const registry = join(home, '.claude/plugins/installed_plugins.json')
  const data = read(registry)
  const next = join(dirname(dir), '0.2.0')
  plugin(next, target, '0.2.0')
  Object.assign(data.plugins[id][0], { installPath: next, version: '0.2.0' })
  write(registry, data)
  check('simulate upgrade', true, '', '', '0.2.0')
  check('simulate upgrade disabled', false, disabled, '', '0.2.0')
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
