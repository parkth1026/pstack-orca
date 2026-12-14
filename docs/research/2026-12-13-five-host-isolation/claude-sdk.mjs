import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const root = path.join(process.env.LOCALAPPDATA, 'Programs/orca/resources')

const buf = fs.readFileSync(path.join(root, 'app.asar'))
if (
  createHash('sha256').update(buf).digest('hex') !==
  'f3777b3e065afa00d7b54446c21423c0683d3355a0927c83dda50d959223ce2a'
)
  throw Error('build changed')
const header = JSON.parse(buf.subarray(16, 16 + buf.readUInt32LE(12)).toString())
const file = header.files.out.files.main.files.chunks.files['packed-backend-startup-DCXDczM5.js']
const pos = 8 + buf.readUInt32LE(4) + Number(file.offset)
const code = buf.subarray(pos, pos + file.size).toString()
const parse = Function(
  'o',
  code.slice(code.indexOf('var Uxr=new Set('), code.indexOf('function qxr(e)')) + ';return Kxr',
)({
  $r: class extends Error {
    constructor(...values) {
      super(values.join('/'))
    }
  },
})
const load = createRequire(path.join(root, 'app.asar.unpacked/out/main/chunks/probe.cjs'))
const cli = load('./node-cli-startup-C08TPrlz.js')
const defaults = load('./node-daemon-zod-isolated-6hRfU_lI.js')
const terminal = load('./node-daemon-startup-Xl0eaXA6.js')
import { homedir, tmpdir } from 'node:os'
import { install } from '../../../skill-placement.mjs'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'

const claude = path.join(homedir(), '.local/bin/claude.exe')
const lab = fs.mkdtempSync(path.join(tmpdir(), 'orca-sdk-'))
const home = path.join(lab, 'tmp user')
const cwd = path.join(lab, 'project')
const visuals = path.join(root, 'native-chat-visuals')
const native = path.join(root, 'node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs')
const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([k]) =>
      /^(path|pathext|systemroot|windir|comspec|programfiles.*|programdata|systemdrive|os)$/i.test(k),
    ),
  ),
  HOME: home,
  USERPROFILE: home,
  CLAUDE_CONFIG_DIR: path.join(home, '.claude'),
  APPDATA: path.join(home, 'AppData/Roaming'),
  LOCALAPPDATA: path.join(home, 'AppData/Local'),
  TEMP: lab,
  TMP: lab,
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  DISABLE_AUTOUPDATER: '1',
}
const expected = fs.readdirSync(new URL('../../../tree/skills/', import.meta.url))
const roleNames = ['comment-sicko', 'poteto-agent'].map((n) => 'pstack-orca:' + n)
async function run() {
  fs.mkdirSync(cwd)
  fs.mkdirSync(env.CLAUDE_CONFIG_DIR, { recursive: true })
  const { claudePlugin: plugin, releaseRoot } = install({ home })
  const plugArg = '--plugin-dir "' + plugin.replaceAll('\\', '/') + '"'
  const cfg = { agentPermissionDefault: 'own', agentDefaultArgs: { claude: plugArg } }
  for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key]
  Object.assign(process.env, env)
  const { query } = await import(pathToFileURL(native))
  const result = { release: path.relative(home, releaseRoot) }
  for (const agent of ['claude', 'grok', 'codex', 'antigravity', 'omp', 'zcode']) {
    const args = cli.xi(agent, cfg) ?? []
    assert.equal(args.includes('--plugin-dir'), agent === 'claude')
  }
  const args = cli.xi('claude', cfg)
  assert.throws(() => parse({ configuredArgs: [...args, ...args] }), /multipleValues/)
  const launch = terminal.hs({
    agent: 'claude',
    cmdOverrides: {},
    platform: 'win32',
    shell: 'powershell',
    agentArgs: defaults.rt('claude', cfg, undefined, 'powershell'),
    agentEnv: {},
    isRemote: false,
  })
  result.terminalKeepsArgument = JSON.stringify(launch).includes('--plugin-dir')
  const opt = parse({ configuredArgs: args, visuals: { pluginDir: visuals, scratchDirectory: lab } })
  for (const resume of [undefined, '00000000-0000-4000-8000-000000000001']) {
    const stop = new Error('capture only')
    await assert.rejects(
      async () => {
        const probe = query({
          prompt: '',
          options: {
            ...opt,
            cwd,
            env,
            resume,
            pathToClaudeCodeExecutable: claude,
            spawnClaudeCodeProcess({ args }) {
              const entry = args.indexOf('--plugin-dir')
              assert.ok(entry >= 0)
              assert.equal(path.normalize(args[entry + 1]), plugin)
              assert.ok(args.includes('--plugin-dir=' + visuals))
              if (resume) assert.ok(args.includes('--resume=' + resume))
              result[resume ? 'resumeArgv' : 'freshArgv'] = 'PASS'
              throw stop
            },
          },
        })
        await probe.next()
      },
      (err) => err === stop,
    )
  }
  // Do not send a user turn. The SDK only initializes an empty session.
  let release
  const wait = new Promise((done) => {
    release = done
  })
  async function* input() {
    await wait
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30000)
  let child
  const q = query({
    prompt: input(),
    options: {
      ...opt,
      cwd,
      env,
      abortController: controller,
      pathToClaudeCodeExecutable: claude,
      persistSession: false,
      extraArgs: { ...opt.extraArgs, 'debug-file': path.join(lab, 'debug.log') },
      spawnClaudeCodeProcess({ command, args, env: childEnv }) {
        assert.equal(command, claude)
        child = spawn(command, args, {
          env: childEnv,
          cwd,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        })
        return child
      },
    },
  })
  try {
    const { commands, agents } = await q.initializationResult()
    const cmd = commands.map((x) => x.name)
    result.privateSkills = expected.filter((n) => cmd.includes('pstack-orca:' + n)).length
    result.builtinSkillLoaded = fs
      .readFileSync(path.join(lab, 'debug.log'), 'utf8')
      .includes('Loaded 1 skills from plugin orca-native-chat default directory')
    result.roles = agents
      .map((x) => x.name)
      .filter((n) => roleNames.includes(n))
      .sort()
    assert.equal(result.privateSkills, expected.length)
    assert.ok(result.builtinSkillLoaded)
    assert.deepEqual(result.roles, roleNames)
    console.log(JSON.stringify(result, null, 2))
  } finally {
    clearTimeout(timer)
    release()
    q.close()
    if (child && child.exitCode === null && !child.signalCode) {
      const kill = setTimeout(() => child.kill(), 2500)
      await new Promise((done) => child.once('close', done))
      clearTimeout(kill)
    }
  }
}
try {
  await run()
} finally {
  fs.rmSync(lab, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
