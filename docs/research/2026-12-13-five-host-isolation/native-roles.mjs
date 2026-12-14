import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import { status } from '../../../skill-placement.mjs'

const timeout = 1050000
const includes = (object, text) => JSON.stringify(object)?.includes(text)
const lines = (text) => text.trim().split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line))

export function verifyNativeRun(host, role, marker, release, events) {
  const check = 'role:' + role
  let answer, proof, preflight
  if (host === 'codex') {
    const root = events.find(e => e.event === 'thread/started' && !e.parent).thread
    const child = events.find(e => e.parent === root && e.role === role)
    assert(child && child.thread !== root)
    const turns = events.filter(e => e.thread === child.thread)
    const commands = turns.filter(e => e.type === 'commandExecution' && e.exit === 0)
    assert(turns.some(e => e.event === 'turn/completed' && e.state === 'completed'))
    assert(!events.some(e => e.thread === root && e.type === 'commandExecution'))
    const first = commands.findIndex(e => e.check)
    assert(first >= 0 && commands.findIndex(e => e.reads) > first)
    answer = turns.find(e => e.type === 'agentMessage' && e.token)?.sample
    proof = 'thread/read agentRole=' + child.role + ', child turn completed'
    preflight = 'child command exited 0 before sample read'
  } else if (host === 'claude') {
    const name = 'pstack-orca:' + role
    assert(events.find(e => e.subtype === 'init').agents.includes(name))
    const content = events.flatMap(e => e.message?.content ?? [])
    const bash = content.find(e => e.name === 'Bash' && e.input.command.includes(check))
    const read = content.find(e => e.name === 'Read' && basename(e.input.file_path) === 'sample.mjs')
    assert(bash, 'Claude did not run Bash with the required role')
    assert(read, 'Claude did not use Read on sample.mjs')
    const done = content.findIndex(e => e.tool_use_id === bash.id && !e.is_error && includes(e.content, release))
    assert(done >= 0, 'Claude Bash did not return the expected release')
    assert(content.some(e => e.tool_use_id === read.id && !e.is_error && includes(e.content, marker)))
    const result = events.find(e => e.type === 'result')
    assert(!result.is_error && !result.permission_denials?.length)
    answer = result.result
    proof = '--agent ' + name + ', role-specific Bash and Read'
    preflight = done < content.indexOf(read) ? 'Bash returned release before sample read' : 'late'
  } else if (host === 'antigravity') {
    const steps = events.map(e => e.step_update).filter(s => s?.state === 'DONE' && s.tool_name)
    const command = steps[0]?.tool_info
    assert.equal(steps[0]?.tool_name, 'run_command', 'First action must be a role preflight')
    assert(command.parameters.CommandLine.endsWith(' antigravity ' + check))
    assert(command.output?.startsWith('Command exited with code 0.'), 'First preflight failed')
    const receipt = JSON.parse(command.output.split('\n').find(line => line.startsWith('{')))
    assert.equal(receipt.host, host)
    assert.equal(receipt.entry, check)
    assert.equal(receipt.release, release)
    assert.equal(basename(receipt.path), role + '.md')
    const reads = steps.filter(s => s.tool_name === 'read_file' && /\d+ bytes/.test(s.tool_info?.output))
      .map(s => s.tool_info.parameters.Path.replaceAll('\\', '/'))
    const index = reads.findIndex(path => path.endsWith('/sample.mjs'))
    assert(index >= 0, 'Missing sample read')
    const docs = ['docs/harness/orca.md']
    if (role === 'poteto-agent') docs.push('skills/poteto-mode/SKILL.md')
    for (const doc of docs) assert(reads.slice(0, index).some(path => path.endsWith('/' + release + '/' + doc)))
    const result = events.find(e => e.event === 'result')?.result
    assert.equal(result?.status, 'SUCCESS')
    answer = result.response
    proof = 'agy --agent ' + role + ', verified role command, documents and sample'
    preflight = 'first command returned matching host, role and release before sample read'
  } else if (host === 'zcode') {
    const tools = events.filter(e => e.type === 'tool.updated').map(e => e.payload)
    const call = tools.find(e => e.toolName === 'Agent' && e.input?.subagent_type === role)
    assert(call)
    const child = tools.filter(e => e.parentToolCallId === call.toolCallId && e.agentType === role)
    const done = child.findIndex(e => e.kind === 'result' && e.toolName === 'Bash' && e.result.success &&
      includes(e.result, check) && includes(e.result, release))
    const read = child.findIndex(e => e.kind === 'scheduled' && e.toolName === 'Read' &&
      basename(e.input.file_path) === 'sample.mjs')
    assert(done >= 0 && read >= 0, 'Missing ZCode child preflight result or sample read')
    assert(child.some(e => e.toolCallId === child[read].toolCallId && e.result?.success && includes(e.result, marker)))
    answer = events.find(e => e.type === 'result').response
    proof = 'Agent subagent_type=' + role + ', matching child tool results'
    preflight = done < read ? 'Bash returned release before sample read' : 'late'
  } else {
    assert.equal(host, 'omp')
    const calls = events.filter(e => e.type === 'tool_execution_start')
    assert.equal(calls.filter(e => e.toolName === 'task').length, 1)
    const tasks = calls.find(e => e.toolName === 'task').args.tasks
    assert.equal(tasks.length, 1)
    assert.equal(tasks[0].agent, role)
    const parts = events.filter(e => e.type === 'message_end' && e.message.role === 'toolResult' && !e.message.isError)
      .flatMap(e => e.message.content)
    const job = parts.find(e => e.text?.includes('agent="' + role + '" status="completed"') && e.text.includes(marker))
    answer = job?.text.match(/<output>([\s\S]*?)<\/output>/)?.[1]
    proof = 'task agent=' + role + ', completed job output'
    preflight = 'not visible in parent CLI'
  }
  assert(answer?.includes(marker), 'Missing sample identifier in role result')
  if (role === 'poteto-agent') {
    assert(/\b37\b/.test(answer) && answer.includes(release.slice(0, 12)) && answer.toLowerCase().includes(host))
  } else {
    assert(/(?:deleted|删除|删掉|移除)[^\d\n]{0,30}0\b/i.test(answer), 'Missing zero deletions')
  }
  return { host, role, marker, proof, preflight, result: role === 'poteto-agent' ? '37' : '0 deleted' }
}

async function codex(opts, prompt, role, marker) {
  const exe = process.env.PROBE_CODEX_EXE || join(process.env.APPDATA,
    'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe')
  const server = spawn(exe, ['app-server'], { ...opts, stdio: ['pipe', 'pipe', 'ignore'] })
  const send = (id, method, params) => server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  const events = []
  let main, child
  try {
    send(1, 'initialize', { clientInfo: { name: 'pstack-native', version: '1' } })
    for await (const line of createInterface({ input: server.stdout })) {
      const { method, id, params: p, result: r, error } = JSON.parse(line)
      if (error) throw Error(error.message)
      if (id === 1) {
        send(undefined, 'initialized', {})
        send(2, 'thread/start', { cwd: opts.cwd, model: 'gpt-6.3-astra', ephemeral: true,
          sandbox: 'read-only', approvalPolicy: 'never' })
      }
      if (id === 2) {
        main = r.thread.id
        send(3, 'turn/start', { threadId: main, input: [{ type: 'text', text: prompt, text_elements: [] }], effort: 'medium' })
      }
      if (!child && main && p?.threadId && p.threadId !== main) {
        child = p.threadId
        send(4, 'thread/read', { threadId: child, includeTurns: false })
      }
      const t = method === 'thread/started' ? p.thread : id === 4 ? r.thread : null
      if (t) events.push({ event: method || 'read', thread: t.id, parent: t.parentThreadId, role: t.agentRole })
      if (method === 'item/completed') {
        const item = p.item
        if (item.type === 'agentMessage') events.push({ thread: p.threadId, type: item.type,
          token: item.text.includes(marker), sample: item.text })
        if (item.type === 'commandExecution') events.push({ thread: p.threadId, type: item.type,
          check: item.command.includes('role:' + role), reads: item.command.includes('sample.mjs'), exit: item.exitCode })
      }
      if (method === 'turn/completed') {
        events.push({ event: method, thread: p.threadId, state: p.turn.status })
        if (p.threadId === main) break
      }
    }
  } finally {
    server.stdin.end()
    setTimeout(() => server.kill(), 4000).unref()
  }
  return events
}

async function probe(host, role) {
  const installed = status({ only: [host] })
  const name = host === 'claude' ? 'pstack-orca:' + role : role
  assert(installed.agents[0]?.nativeRoles?.valid.includes(name), 'Role missing or modified')
  const cwd = mkdtempSync(join(tmpdir(), 'pstack-native-'))
  const env = { ...process.env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1' }
  for (const key of Object.keys(env)) {
    if (/^ORCA_|^CODEX_(?:THREAD|TOOL_CALL|SESSION)_ID$/.test(key)) delete env[key]
  }
  const opts = { cwd, env, timeout, windowsHide: true }
  function run(exe, args) {
    const r = spawnSync(exe, args, { ...opts, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
    if (r.status !== 0) throw Error(host + ' probe failed: ' + (r.error?.code ?? r.signal ?? r.status))
    return r.stdout
  }
  const check = join(installed.releaseRoot, 'runtime/check.mjs').replaceAll('\\', '/')
  const { release } = JSON.parse(run(process.execPath, [check, host, 'role:' + role]))
  assert.equal(release, basename(installed.releaseRoot))
  const marker = 'sample_' + randomBytes(6).toString('hex')
  const fixture = 'export const ' + marker + ' = 37\n'
  const file = join(cwd, 'sample.mjs')
  writeFileSync(file, fixture)
  const task = 'Read-only lookup. Do not modify files or delegate further. In the first turn run ONLY the exact ' +
    'preflight command in your installed role. Wait for success. Then read your required documents fully. ' +
    'Wait for completion. In a separate turn read sample.mjs' + (host === 'claude' ? ' with the Read tool. ' : '. ') +
    'Return the exact exported identifier and ' + (role === 'poteto-agent'
      ? 'its value, host name and the first 12 characters of the release.'
      : 'the number of comments deleted as "Comments deleted: N".')
  const delegate = tool => 'Use ' + tool + ' exactly once. No substitutes. Do not read files yourself. ' +
    'Wait for the child to finish using the wait tool as needed. Return its full response. Child task: ' + task
  let events
  if (host === 'codex') {
    events = await codex(opts, delegate('spawn_agent with agent_type=' + role + ' and fork_turns=none'), role, marker)
  } else if (host === 'claude') {
    events = lines(run('claude.exe', [
      '--plugin-dir', installed.claudePlugin, '--agent', name, '--no-session-persistence',
      '--model', 'claude-sonnet-5-5', '--effort', 'medium', '--verbose', '--output-format', 'stream-json',
      '--tools', 'Read,Bash', '--permission-mode', 'dontAsk', '--allowedTools', 'Read',
      'Bash(node "' + check + '" claude role:' + role + ')', '-p', task,
    ]))
  } else if (host === 'antigravity') {
    const command = 'node "' + check + '" antigravity role:' + role
    const permissions = {
      deny: ['write_file(*)'],
      allow: [
        'command(' + command + ')',
        ...[join(installed.home, '.hosts.json'), join(homedir(), '.gemini/config/agents', role + '.md'),
          installed.releaseRoot, file].map(path => 'read_file(' + path.replaceAll('\\', '/') + ')'),
      ],
    }
    events = lines(run('agy.exe', [
      '--settings', JSON.stringify({ permissions }), '--disable-slash-commands', '--agent', role,
      '--model', 'gemini-4-neon', '--effort', 'high', '--output-format', 'stream-json', '--print-timeout', '4m',
      '-p', 'Use run_command for the preflight and read_file for reads. Stop on a nonzero exit. ' +
        'Do not request broader permissions. ' + task,
    ]))
  } else if (host === 'omp') {
    events = lines(run('omp.exe', [
      '--mode=json', '--print', '--no-session', '--offline', '--tools=task,read,bash,wait',
      delegate('task with agent=' + role + ' in foreground'),
    ]))
  } else {
    const shim = readFileSync(join(homedir(), 'bin/zcode.cmd'), 'utf8')
    const command = shim.match(/"([^"]+node\.exe)" --require "([^"]+)" "([^"]+zcode\.cjs)"/)
    assert(command, 'Unsupported local ZCode launcher')
    events = lines(run(command[1], [
      '--require', command[2], command[3], '--mode', 'guarded', '--agent-always-background', 'off',
      '--no-color', '--output-format', 'stream-json', '--disallowed-tools', 'Edit,Write,NotebookEdit',
      '-p', delegate('Agent with subagent_type=' + role + ', run_in_background=false'),
    ]))
  }
  assert.deepEqual(readdirSync(cwd), ['sample.mjs'])
  assert.equal(readFileSync(file, 'utf8'), fixture)
  const receipt = verifyNativeRun(host, role, marker, release, events)
  console.log(JSON.stringify({ release, ...receipt, sampleUnchanged: true }, null, 2))
  if (receipt.preflight === 'late') process.exitCode = 1
}

if (import.meta.main) {
  const [flag, host, role, ...extra] = process.argv.slice(2)
  if (flag !== '--live' || extra.length || !['claude', 'codex', 'antigravity', 'omp', 'zcode'].includes(host) ||
      !['poteto-agent', 'comment-sicko'].includes(role)) {
    throw Error('Real model calls: native-roles.mjs --live <claude|codex|antigravity|omp|zcode> <poteto-agent|comment-sicko>')
  }
  await probe(host, role)
}
