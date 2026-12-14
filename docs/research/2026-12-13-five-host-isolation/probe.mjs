import { spawn, spawnSync, execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  symlinkSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'
import { agentRoots, install } from '../../../skill-placement.mjs'

// Windows discovery experiment. No user prompts or production installs.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const real = homedir()
const original = join(real, '.grok', 'installed-plugins')
const grok = join(real, '.grok/bin/agent-host.exe')
const codex =
  process.env.PROBE_CODEX_EXE ||
  join(
    process.env.APPDATA,
    'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe',
  )
const names = readdirSync(join(repo, 'tree/skills'))
const root = mkdtempSync(join(tmpdir(), 'pstack-host-probe-'))
const home = join(root, 'profile')
const cwd = join(root, 'empty-project')
const independent = ['tdd', 'teach', 'unslop']
const prefix = 'pstack-orca:'
const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([k]) =>
      /^(path|pathext|systemroot|windir|comspec|programfiles.*|programdata|systemdrive|os)$/i.test(k),
    ),
  ),
  TEMP: root,
  TMP: root,
  HOME: home,
  USERPROFILE: home,
  GROK_HOME: join(home, '.grok'),
  CODEX_HOME: join(home, '.codex'),
  CLAUDE_CONFIG_DIR: join(home, '.claude'),
  APPDATA: join(home, 'AppData/Roaming'),
  LOCALAPPDATA: join(home, 'AppData/Local'),
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  DISABLE_AUTOUPDATER: '1',
}
const opts = { env, cwd, windowsHide: true, timeout: 45000 }
const run = (exe, args) =>
  execFileSync(exe, args, {
    ...opts,
    encoding: 'utf8',
    maxBuffer: 16777216,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
function write(path, text) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}
const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
const roles = (a) =>
  a
    .map((x) => x.name)
    .filter((n) => /poteto-agent|comment-sicko/.test(n))
    .sort()
function count(list) {
  const unique = new Set(list)
  return names.filter((n) => unique.has(n)).length
}
async function rpc(exe, args, messages, select) {
  const p = spawn(exe, args, { ...opts, stdio: ['pipe', 'pipe', 'ignore'] })
  const stopped = new Promise((done) => p.once('close', done))
  const lines = createInterface({ input: p.stdout })
  try {
    for (const msg of messages) p.stdin.write(JSON.stringify(msg) + '\n')
    for await (const line of lines) {
      const msg = JSON.parse(line)
      if (msg.error) throw Error(exe + ' RPC ' + msg.error.code)
      const result = select(msg, p)
      if (result) return result
    }
    throw Error('No startup response from ' + exe)
  } finally {
    p.stdin.end()
    const timer = setTimeout(() => p.kill(), 3000)
    await stopped
    clearTimeout(timer)
  }
}
const request = (id, method, params) => ({ jsonrpc: '2.0', id, method, params })
function inspect(ignore = [], disabled = []) {
  write(
    join(home, '.grok/config.toml'),
    '[plugins]\nenabled = ["pstack"]\ndisabled = ' +
      JSON.stringify(disabled) +
      '\n[skills]\nignore = ' +
      JSON.stringify(ignore) +
      '\n',
  )
  const r = JSON.parse(run(grok, ['inspect', '--json']))
  const official = r.skills.filter((s) => s.source.plugin_name === 'pstack')
  return {
    official: official.length,
    collisions: official.filter((s) => s.collidesWith).length,
    independentCollisions: official
      .filter((s) => s.collidesWith && independent.includes(s.name))
      .map((s) => s.name)
      .sort(),
    importedClaude: r.skills.filter((s) => s.source.plugin_name === 'pstack-orca').length,
    otherPortNames: count(r.skills.filter((s) => s.source.plugin_name !== 'pstack').map((s) => s.name)),
    roles: roles(r.agents),
    rule: r.projectInstructions.some((i) => i.path === join(home, '.cursor/rules/pstack-models.mdc')),
  }
}
async function main() {
  mkdirSync(cwd)
  for (const d of ['.claude', '.codex', '.gemini/antigravity-cli', '.omp/agent', '.zcode'])
    mkdirSync(join(home, d), { recursive: true })
  write(join(home, '.gemini/config/.migrated'), '')
  const placed = install({ home })
  const plugin = placed.claudePlugin
  assert.equal(placed.home, join(home, '.parkth1026-pstack-orca'))
  assert.equal(json(join(plugin, '.claude-plugin/plugin.json')).name, 'pstack-orca')
  const roots = Object.fromEntries(agentRoots(home).map(({ agent, skills }) => [agent, skills]))
  const deployed = {}
  for (const [agent, path] of Object.entries(roots)) {
    assert.ok(path.startsWith(home + sep))
    const found = names.filter((n) => existsSync(join(path, n, 'SKILL.md')))
    assert.deepEqual(found, names)
    deployed[agent] = { path: relative(home, path), count: found.length }
  }
  for (const d of ['.agents', '.claude']) assert.ok(!existsSync(join(home, d, 'skills')))
  const [key, item] = Object.entries(json(join(original, 'registry.json')).repos).find(
    ([, v]) => v.plugins?.pstack,
  )
  assert.match(key, /^plugins-pstack-[a-z0-9]+$/)
  const dir = join(home, '.grok/installed-plugins', key)
  cpSync(join(original, key, 'pstack'), join(dir, 'pstack'), { recursive: true })
  write(
    join(home, '.grok/installed-plugins/registry.json'),
    JSON.stringify({ version: 1, repos: { [key]: { ...item, path: dir } } }),
  )
  write(join(home, '.cursor/rules/pstack-models.mdc'), '---\nalwaysApply: true\n---\nCURSOR_PROBE_RULE\n')
  for (const k of ['cursor', 'grok'])
    write(
      join(home, '.' + k, 'skills/probe-' + k + '/SKILL.md'),
      '---\nname: probe-' + k + '\ndescription: Local probe\n---\nProbe only.',
    )
  const out = {
    upstream: item.kind.commit,
    expected: names.length,
    release: relative(home, placed.releaseRoot),
    deployed,
    privateOnly: inspect(),
  }
  const reverse = {}
  const fromOfficial = (names) =>
    [...new Set(names.filter((n) => /(?:^|:)(?:probe-(?:cursor|grok)|pstack:.+)$/.test(n)))].sort()
  reverse.grokControl = fromOfficial(JSON.parse(run(grok, ['inspect', '--json'])).skills.map((s) => s.name))
  for (const n of independent) {
    const d = join(home, 'independent', n)
    write(join(d, 'SKILL.md'), '---\nname: ' + n + '\ndescription: Local probe\n---\nProbe only.')
    for (const parent of ['.agents', '.claude']) {
      const link = join(home, parent, 'skills', n)
      mkdirSync(dirname(link), { recursive: true })
      symlinkSync(d, link, 'junction')
    }
  }
  const ignores = ['.agents', '.claude'].flatMap((p) => independent.map((n) => '~/' + p + '/skills/' + n))
  out.withIndependent = inspect()
  out.excluded = inspect(ignores)
  out.restored = inspect()
  async function codexScan() {
    return rpc(
      codex,
      ['app-server'],
      [
        request(1, 'initialize', { clientInfo: { name: 'probe', version: '1' } }),
        { jsonrpc: '2.0', method: 'initialized' },
        request(2, 'skills/list', { cwds: [cwd], forceReload: true }),
      ],
      (m) => m.id === 2 && m.result.data[0].skills,
    )
  }
  const skills = await codexScan()
  const old = skills.filter(
    (s) =>
      (names.includes(s.name) || independent.includes(s.name)) &&
      !s.path.startsWith(home + sep) &&
      ['.pstack-orca.json', '.parkth1026-pstack-orca.json'].some((marker) =>
        existsSync(join(dirname(s.path), marker)),
      ),
  )
  write(
    join(home, '.codex/config.toml'),
    old.map((s) => '[[skills.config]]\npath = ' + JSON.stringify(s.path) + '\nenabled = false\n').join(''),
  )
  const fresh = await codexScan()
  reverse.codex = fromOfficial(fresh.filter((s) => s.enabled).map((s) => s.name))
  reverse.codexPluginPaths = fresh.filter((s) => s.enabled && s.path.startsWith(dir)).length
  const readPrompt = () => run(codex, ['debug', 'prompt-input', 'isolation-check'])
  const prompt = readPrompt()
  const codexNative = (entries) =>
    count(
      entries
        .filter((s) => s.enabled && s.path === join(home, '.codex', 'skills', s.name, 'SKILL.md'))
        .map((s) => s.name),
    )
  out.codex = {
    beforeTemporaryExclusions: codexNative(skills),
    native: codexNative(fresh),
    old: old.length,
    oldStillEnabled: fresh.filter((s) => s.enabled && old.some((x) => x.path === s.path)).length,
    roles: ['poteto-agent', 'comment-sicko'].filter((n) => prompt.includes('\\n' + n + ': {\\n')),
    cursorRule: prompt.includes('CURSOR_PROBE_RULE'),
  }
  const claude = async (args, marked = false) => {
    const r = await rpc(
      'claude.exe',
      ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', ...args],
      [{ type: 'control_request', request_id: 'test', request: { subtype: 'initialize' } }],
      (m) => m.type === 'control_response' && m.response.response,
    )
    reverse.claude ??= fromOfficial([...r.commands, ...r.agents].map((s) => s.name))
    return {
      skills: count(
        r.commands
          .filter(
            (s) =>
              s.name.startsWith(prefix) &&
              (!marked || s.description.includes('ISOLATION_PROBE_' + s.name.slice(prefix.length))),
          )
          .map((s) => s.name.slice(prefix.length)),
      ),
      roles: roles(r.agents),
    }
  }
  out.claude = await claude(['--plugin-dir', plugin])
  const agyScan = () =>
    rpc(
      'agy.exe',
      ['acp'],
      [request(1, 'initialize', { protocolVersion: 1, clientCapabilities: {} })],
      (m, p) => {
        if (m.id === 1)
          p.stdin.write(JSON.stringify(request(2, 'session/new', { cwd, mcpServers: [] })) + '\n')
        return m.params?.update?.availableCommands
      },
    )
  const agy = await agyScan()
  reverse.agy = fromOfficial(agy.map((c) => c.name))
  out.agy = count(agy.map((c) => c.name))
  const z = run('cmd.exe', ['/d', '/c', 'zcode.cmd', 'skills', 'list'])
  reverse.zcode = fromOfficial([...z.matchAll(/^- (\S+) \(/gm)].map((m) => m[1]))
  out.zcode = count([...z.matchAll(/^- (\S+) \(user\/zcode/gm)].map((m) => m[1]))
  function renderOmp(args, overrides = {}) {
    const result = spawnSync('omp.exe', ['render-system', ...args], {
      ...opts,
      ...overrides,
      encoding: 'utf8',
      maxBuffer: 16777216,
    })
    if (result.error) throw result.error
    return {
      exit: result.status,
      eventLoopDrained: result.stderr.includes('event loop drained'),
      visible: names.filter((n) => result.stdout.includes('- ' + n + ':')),
    }
  }
  const empty = join(root, 'omp-control')
  mkdirSync(empty)
  out.ompControl = renderOmp([], {
    cwd: empty,
    env: {
      ...env,
      HOME: empty,
      USERPROFILE: empty,
      APPDATA: join(empty, 'AppData/Roaming'),
      LOCALAPPDATA: join(empty, 'AppData/Local'),
      CLAUDE_CONFIG_DIR: join(empty, '.claude'),
      CODEX_HOME: join(empty, '.codex'),
      GROK_HOME: join(empty, '.grok'),
    },
  })
  out.ompDefault = renderOmp([])
  out.ompPrint = renderOmp(['--print'])
  if (process.env.PROBE_OMP_SRC) {
    const src = process.env.PROBE_OMP_SRC
    const script = join(root, 'omp.mjs')
    write(
      script,
      [
        'import {discoverAgents} from ' + JSON.stringify(pathToFileURL(join(src, 'task/discovery.ts')).href),
        'import {loadSkills} from ' +
          JSON.stringify(pathToFileURL(join(src, 'extensibility/skills.ts')).href),
        'const a=await discoverAgents(process.cwd())',
        'const s=await loadSkills({cwd:process.cwd()})',
        'import {join} from "node:path"',
        'const native=s.skills.filter(x=>x.filePath===join(' +
          JSON.stringify(roots.omp) +
          ',x.name,"SKILL.md"))',
        'console.log(JSON.stringify({all:s.skills.map(x=>x.name),native:native.map(x=>x.name),hidden:native.filter(x=>x.hide).length,roles:a.agents.filter(x=>/poteto|sicko/.test(x.name)).map(x=>({name:x.name,autoloadSkills:x.autoloadSkills??[]}))}))',
      ].join('\n'),
    )
    const result = JSON.parse(run('bun.exe', [script]))
    reverse.omp = fromOfficial(result.all)
    out.ompLoader = { native: count(result.native), hidden: result.hidden, roles: result.roles }
  }
  if (process.env.PROBE_ZCODE_BUILD) {
    const build = process.env.PROBE_ZCODE_BUILD
    const script = join(root, 'roles.mjs')
    write(
      script,
      [
        'import {loadZCodeAgentProfiles} from ' +
          JSON.stringify(
            pathToFileURL(join(build, 'apps/zcode-cli/packages/bootstrap/dist/subagents.js')).href,
          ),
        'const a=await loadZCodeAgentProfiles({storageRoot:process.env.USERPROFILE+"/.zcode",workingDirectory:process.cwd()})',
        'console.log(JSON.stringify({roles:a.profiles.map(x=>x.name),diagnostics:a.diagnostics.map(x=>x.code)}))',
      ].join('\n'),
    )
    const tsx = join(build, 'node_modules/tsx/dist/loader.mjs')
    out.zcodeLoader = JSON.parse(run(process.execPath, ['--import', pathToFileURL(tsx).href, script]))
  }
  // Mark the temporary copies only. A same-name command from a different source cannot pass.
  for (const dir of [roots.antigravity, roots.claude]) {
    for (const name of names) {
      const f = join(dir, name, 'SKILL.md')
      const s = readFileSync(f, 'utf8')
      write(f, s.replace(/^description:.*(?:\n[ \t]+[^\n]+)*/m, 'description: ISOLATION_PROBE_' + name))
    }
  }
  for (const name of ['comment-sicko', 'poteto-agent']) {
    const f = join(home, '.codex/agents', name + '.toml')
    write(
      f,
      readFileSync(f, 'utf8').replace(/^description = .*/m, 'description = "ISOLATION_ROLE_' + name + '"'),
    )
  }
  const markedPrompt = readPrompt()
  const markedAgy = await agyScan()
  out.marked = {
    codexRoles: ['poteto-agent', 'comment-sicko'].filter((n) =>
      markedPrompt.includes('\\n' + n + ': {\\nISOLATION_ROLE_' + n),
    ),
    claude: await claude(['--plugin-dir', plugin], true),
    agy: count(
      markedAgy.filter((c) => c.description?.includes('ISOLATION_PROBE_' + c.name)).map((c) => c.name),
    ),
  }
  out.reverse = reverse
  out.afterSession = inspect(ignores)
  env.CLAUDE_CODE_PLUGIN_DIRS = plugin
  out.claudeEnv = await claude([], true)
  out.grokWithSameEnv = inspect(ignores)
  delete env.CLAUDE_CODE_PLUGIN_DIRS
  out.claudeWithoutEnv = await claude([], true)
  if (process.argv.includes('--shadow')) {
    write(join(cwd, '.git/HEAD'), 'ref: refs/heads/main\n')
    for (const folder of ['.agents', '.zcode']) {
      write(
        join(cwd, folder, 'skills/poteto-mode/SKILL.md'),
        '---\nname: poteto-mode\ndescription: PROJECT_OVERRIDE\n---\nProbe only.',
      )
    }
    const a = await agyScan()
    const z = run('cmd.exe', ['/d', '/c', 'zcode.cmd', 'skills', 'list'])
    const c = await codexScan()
    out.projectCollision = {
      agyNames: count(a.map((s) => s.name)),
      agyPrivate: count(
        a.filter((s) => s.description?.includes('ISOLATION_PROBE_' + s.name)).map((s) => s.name),
      ),
      agyProject: a.filter((s) => s.name === 'poteto-mode' && s.description?.includes('PROJECT_OVERRIDE'))
        .length,
      zcodeSources: [...z.matchAll(/^- poteto-mode \(([^)]+)\)/gm)].map((m) => m[1]),
      codexEnabled: c
        .filter((s) => s.name === 'poteto-mode' && s.enabled)
        .map((s) => (s.path.startsWith(cwd) ? 'project' : s.path.startsWith(home) ? 'private' : 'other')),
    }
    if (process.env.PROBE_OMP_SRC) {
      const src = process.env.PROBE_OMP_SRC
      const script = join(root, 'omp-fallback.mjs')
      write(
        script,
        [
          'import {loadSkills} from ' +
            JSON.stringify(pathToFileURL(join(src, 'extensibility/skills.ts')).href),
          'const s=await loadSkills({cwd:process.cwd()})',
          'const hits=s.skills.filter(x=>x.name==="poteto-mode")',
          'console.log(JSON.stringify(hits.map(x=>x.filePath.startsWith(process.cwd())?"project":x.filePath.startsWith(process.env.USERPROFILE)?"private":"other")))',
        ].join('\n'),
      )
      out.projectCollision.ompWithPrivate = JSON.parse(run('bun.exe', [script]))
      const path = join(home, '.omp/agent/skills/poteto-mode/SKILL.md')
      const contents = readFileSync(path)
      rmSync(path)
      out.projectCollision.ompWithoutPrivate = JSON.parse(run('bun.exe', [script]))
      write(path, contents)
    }
    for (const folder of ['.agents', '.zcode']) rmSync(join(cwd, folder, 'skills/poteto-mode/SKILL.md'))
  }
  if (process.argv.includes('--claude-marketplace')) {
    write(
      join(dirname(plugin), '.claude-plugin/marketplace.json'),
      JSON.stringify({
        name: 'isolab',
        owner: { name: 'lab' },
        plugins: [{ name: 'pstack-orca', source: './' + basename(plugin) }],
      }),
    )
    run('claude.exe', ['plugin', 'marketplace', 'add', dirname(plugin), '--scope', 'user'])
    run('claude.exe', ['plugin', 'install', 'pstack-orca@isolab', '--scope', 'user'])
    out.claudeInstalled = await claude([], true)
    out.afterMarketplace = inspect(ignores)
    out.marketplaceFiltered = inspect(ignores, ['pstack-orca'])
    out.claudeAfterFilter = await claude([], true)
  }
  return out
}
try {
  console.log(JSON.stringify(await main(), null, 2))
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 })
}
