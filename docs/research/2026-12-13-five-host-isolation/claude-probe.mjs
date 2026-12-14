import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { install } from '../../../skill-placement.mjs'

const root = mkdtempSync(join(tmpdir(), 'claude-entry-'))
const cwd = join(root, 'empty')
const home = join(root, 'profile with spaces')
const config = join(home, '.claude')
const grok = join(home, '.grok')
const addDir = join(root, 'additional directory')
const keep = join(root, 'other-plugin')
const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([k]) =>
      /^(path|pathext|systemroot|windir|comspec|programfiles.*|programdata|systemdrive|os)$/i.test(k),
    ),
  ),
  HOME: home,
  USERPROFILE: home,
  CLAUDE_CONFIG_DIR: config,
  GROK_HOME: grok,
  APPDATA: join(home, 'AppData/Roaming'),
  LOCALAPPDATA: join(home, 'AppData/Local'),
  TEMP: root,
  TMP: root,
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  DISABLE_AUTOUPDATER: '1',
}
function write(file, text) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}
function run(exe, args, extra = {}, input = '') {
  return execFileSync(exe, args, {
    env: { ...env, ...extra },
    cwd,
    input,
    timeout: 35000,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 16777216,
  })
}
const host = join(homedir(), '.grok/bin/agent-host.exe')
const request =
  JSON.stringify({ type: 'control_request', request_id: 'test', request: { subtype: 'initialize' } }) + '\n'
function main() {
  mkdirSync(cwd)
  mkdirSync(config, { recursive: true })
  const { claudePlugin: plugin, releaseRoot } = install({ home })
  // --add-dir requires a .claude folder. Only this negative control uses a relocated copy.
  cpSync(plugin, join(addDir, '.claude'), { recursive: true })
  write(
    join(keep, '.claude-plugin/plugin.json'),
    JSON.stringify({ name: 'other', version: '0.1.0', description: 'probe' }),
  )
  for (const [dir, name] of [
    [config, 'keep-user'],
    [keep, 'keep-plugin'],
  ]) {
    write(join(dir, 'skills', name, 'SKILL.md'), '---\nname: ' + name + '\ndescription: probe\n---\nProbe.')
  }
  const original = join(homedir(), '.grok/installed-plugins')
  const [key, item] = Object.entries(
    JSON.parse(readFileSync(join(original, 'registry.json'), 'utf8')).repos,
  ).find(([, v]) => v.plugins?.pstack)
  if (!/^plugins-pstack-[a-z0-9]+$/.test(key)) throw Error('Unexpected plugin path')
  const path = join(grok, 'installed-plugins', key)
  cpSync(join(original, key, 'pstack'), join(path, 'pstack'), { recursive: true })
  write(
    join(grok, 'installed-plugins/registry.json'),
    JSON.stringify({ version: 1, repos: { [key]: { ...item, path } } }),
  )
  write(join(grok, 'config.toml'), '[plugins]\nenabled = ["pstack"]\n')
  const names = readdirSync(new URL('../../../tree/skills/', import.meta.url))
  const report = {
    release: relative(home, releaseRoot),
    claude: run('claude.exe', ['--version']).trim(),
    grok: run(host, ['--version']).trim(),
    expected: names.length,
    upstream: item.kind.commit,
    cases: {},
  }
  function probe(label, settings = {}, extra = {}, args = []) {
    write(join(config, 'settings.json'), JSON.stringify(settings))
    const output = run(
      'claude.exe',
      ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', ...args],
      extra,
      request,
    )
    const r = output
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s))
      .find((m) => m.type === 'control_response').response.response
    const skills = r.commands.map((c) => c.name)
    const g = JSON.parse(run(host, ['inspect', '--json'], extra))
    const official = g.skills.filter((s) => s.source.plugin_name === 'pstack')
    const roles = (a) => a.agents.map((x) => x.name).filter((n) => /poteto-agent|comment-sicko/.test(n))
    report.cases[label] = {
      plugin: names.filter((n) => skills.includes('pstack-orca:' + n)).length,
      plain: names.filter((n) => skills.includes(n)).length,
      roles: roles(r),
      missing: label === 'add-dir' ? names.filter((n) => !skills.includes(n)) : undefined,
      kept: skills.filter((n) => n.includes('keep-')),
      grok: [
        official.length,
        official.filter((s) => s.collidesWith).length,
        g.skills.filter(
          (s) =>
            s.source.plugin_name !== 'pstack' &&
            (names.includes(s.name) || s.source.plugin_name === 'pstack-orca'),
        ).length,
        roles(g),
        g.skills.some((s) => s.name === 'keep-user'),
      ],
    }
  }
  const dirs = { CLAUDE_CODE_PLUGIN_DIRS: keep + ';' + plugin }
  const third = join(root, 'session default')
  write(
    join(third, '.claude-plugin/plugin.json'),
    JSON.stringify({ name: 'chatvisual', version: '0.1.0', description: 'probe' }),
  )
  write(
    join(third, 'skills', 'keep-visual', 'SKILL.md'),
    '---\nname: keep-visual\ndescription: probe\n---\nProbe.',
  )
  const flags = ['--plugin-dir=' + third, '--plugin-dir', plugin]
  probe('chat-argv', {}, { CLAUDE_CODE_PLUGIN_DIRS: keep }, flags)
  probe('chat-argv+settings', { env: { CLAUDE_CODE_PLUGIN_DIRS: keep } }, {}, flags)
  probe('terminal-argv', {}, { CLAUDE_CODE_PLUGIN_DIRS: keep }, ['--plugin-dir', plugin])
  probe('settings', { env: dirs })
  probe('inherited', {}, dirs)
  probe('baseline', { env: { CLAUDE_CODE_PLUGIN_DIRS: keep } })
  const permissions = { additionalDirectories: [addDir] }
  probe('permissions', { permissions })
  probe('permissions+md', { permissions }, { CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD: '1' })
  probe('add-dir', {}, {}, ['--add-dir', addDir])
  probe('settings-again', { env: dirs })
  probe(
    'settings-keep+process-private',
    { env: { CLAUDE_CODE_PLUGIN_DIRS: keep } },
    { CLAUDE_CODE_PLUGIN_DIRS: plugin },
  )
  probe(
    'settings-private+process-keep',
    { env: { CLAUDE_CODE_PLUGIN_DIRS: plugin } },
    { CLAUDE_CODE_PLUGIN_DIRS: keep },
  )
  probe('extraDirectories', { extraDirectories: [addDir] })
  console.log(JSON.stringify(report, null, 2))
}
try {
  main()
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 })
}
