import { spawn, spawnSync, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, dirname, resolve, basename } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createInterface } from 'node:readline'
import { agentRoots, status } from '../../../skill-placement.mjs'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const real = homedir()
const codex =
  process.env.PROBE_CODEX_EXE ||
  join(
    process.env.APPDATA,
    'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe',
  )
const names = readdirSync(join(repo, 'tree/skills'))

const home = real
const placement = status()
if (!placement.claudePlugin || !placement.agents.every((a) => a.registered))
  throw Error('Requires an active five-host install')
const roots = Object.fromEntries(agentRoots().map((h) => [h.agent, h.skills]))
const plugin = placement.claudePlugin
const root = mkdtempSync(join(tmpdir(), 'pstack-live-check-'))
const cwd = root
const prefix = 'pstack-orca:'
const env = { ...process.env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1' }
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

const out = { release: basename(placement.releaseRoot) }
try {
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

  const active = skills.filter((s) => s.enabled && names.includes(s.name))
  out.codex = {
    native: count(active.filter((s) => s.path === join(roots.codex, s.name, 'SKILL.md')).map((s) => s.name)),
    other: active.filter((s) => s.path !== join(roots.codex, s.name, 'SKILL.md')).map((s) => s.name),
  }
  const promptText = run(codex, ['debug', 'prompt-input', 'isolation-check'])
  out.codex.roles = ['poteto-agent', 'comment-sicko', 'pstack-poteto-agent', 'pstack-comment-sicko'].filter(
    (n) => promptText.includes('\\n' + n + ': {\\n'),
  )
  const reverse = {}
  const fromOfficial = (items) => items.filter((n) => n.startsWith('pstack:'))
  const claude = async (args, marked = false) => {
    const r = await rpc(
      'claude.exe',
      [
        '-p',
        '--no-session-persistence',
        '--input-format',
        'stream-json',
        '--output-format',
        'stream-json',
        '--verbose',
        ...args,
      ],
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

  if (out.zcodeLoader) out.zcodeLoader.roles = out.zcodeLoader.roles.filter((n) => /poteto|sicko/.test(n))
  out.officialPrefixes = reverse
  console.log(JSON.stringify(out, null, 2))
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 4 })
}
