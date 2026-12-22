import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { orcaLaunch } from './execution.mjs'
import { workerEvidence } from './evidence.mjs'
import { checkDir, digest, readOptional } from './integrity.mjs'

function orca(action, args, input) {
  const { command, env } = orcaLaunch()
  let reply
  try {
    const output = execFileSync(command, ['orchestration', action, '--environment', 'local', ...args, '--json'], {
      input, encoding: 'utf8', windowsHide: true, env, timeout: 100000,
      maxBuffer: 16 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
    })
    reply = JSON.parse(output)
  } catch (error) {
    try { reply = JSON.parse(error.stdout) } catch {}
    if (reply?.ok) throw Error('Inconsistent Orca response')
  }
  if (reply?.ok !== true || !reply.result) {
    const code = reply?.error?.code
    throw Error(action + ' failed: ' + (/^[a-z_]{1,64}$/.test(code ?? '') ? code : 'unknown outcome'))
  }
  return reply.result
}

const fields = new Set(['request', 'planId', 'seatId', 'worktree', 'name', 'run'])
const validName = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(value)

export function dispatchWorker(command, plan, input) {
  const { planId, seatId, worktree, name, run } = input
  const allowed = key => fields.has(key) || (command === 'inspect-worker' && key === 'principles')
  if (planId !== plan.planId || Object.keys(input).some(k => !allowed(k)))
    throw Error('Plan changed or unsupported launch override')
  if (!validName(seatId) || (run !== undefined && !(validName(run) && run.startsWith('run_'))) ||
      !(worktree === 'current' ? name === undefined : worktree === 'new-child' && validName(name)))
    throw Error('Invalid seat, run or worktree')
  const coordinator = process.env.ORCA_AGENT_SESSION_ID || process.env.ORCA_TERMINAL_HANDLE
  if (!coordinator) throw Error('Missing Orca coordinator identity')
  const dir = join(process.cwd(), '.audit', 'pstack-dispatch', digest(coordinator))
  checkDir(dir)
  const file = join(dir, digest(seatId))
  const binding = digest(JSON.stringify([planId, worktree, name, run]))
  const summary = { planId, seatId, workflow: plan.workflow, role: plan.role, roleReason: plan.roleReason,
    delivery: plan.delivery, specSha256: plan.specSha256, agent: plan.agent, requestedModel: plan.model, requestedEffort: plan.effort }
  if (command === 'inspect-worker') {
    const saved = JSON.parse(readOptional(file + '.json')?.toString() ?? 'null')
    if (saved?.binding !== binding) throw Error('Missing or changed dispatch receipt. Check worker-list before any retry.')
    return { ...summary, ...inspect(plan, saved.receipt, input.principles) }
  }

  // Reserve before calling Orca. A lost reply cannot safely be treated as a failed launch.
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  checkDir(dir)
  const exclusive = { flag: 'wx', mode: 0o600 }
  if (readOptional(file + '.json')) throw Error('Seat already launched. Use inspect-worker.')
  try {
    writeFileSync(file + '.seat', binding, exclusive)
  } catch (error) {
    if (error.code === 'EEXIST') throw Error('Seat already reserved. Check worker-list before any retry.')
    throw error
  }
  const args = ['--worktree', worktree, '--task-title', seatId, '--spec-file', '-', ...plan.flags]
  if (name) args.push('--name', name)
  if (run) args.push('--run', run)
  let receipt
  try {
    const result = orca('worker-start', args, plan.spec)
    const { runId, taskId, dispatchId, agent, workspace, model, effort, next } = result
    if (![runId, taskId, dispatchId].every(validName) || !workspace) throw Error('Incomplete dispatch receipt')
    receipt = { runId, taskId, dispatchId, agent, workspace, model, effort }
    writeFileSync(file + '.json', JSON.stringify({ binding, receipt }), exclusive)
    if ((run && runId !== run) || agent !== plan.agent || (plan.model && model !== plan.model) ||
        (plan.effort && effort !== plan.effort)) throw Error('Launch mismatch. Stop affected dispatch ' + dispatchId)
    return { ...summary, receipt, next, evidence: 'launch-only' }
  } catch (error) {
    throw Error(error.message + '. Do not relaunch. Check Orca worker-list for seat ' + seatId)
  }
}

function inspect(plan, receipt, principles) {
  const { runId, taskId, dispatchId, workspace } = receipt
  if (![runId, taskId, dispatchId].every(validName)) throw Error('Invalid dispatch receipt')
  const show = orca('worker-show', ['--dispatch', dispatchId, '--full'])
  const p = show.projection
  const start = show.worker?.startOptions
  const effective = start?.launch?.effective
  const missingProvider = p?.provider == null
  if (p?.dispatchId !== dispatchId || p.runId !== runId || p.taskId !== taskId ||
      p.workspace?.id !== workspace || (missingProvider
        ? !['succeeded', 'failed'].includes(p.outcome) || effective?.agent !== plan.agent
        : p.provider.id !== plan.agent))
    throw Error('Dispatch identity mismatch')
  const actual = start?.runtime
  const model = actual?.model ?? null
  const effort = actual?.effort ?? null
  if ((effective?.agent != null && effective.agent !== plan.agent) || receipt.agent !== plan.agent ||
      (plan.model && [receipt.model, effective?.model, model].some(v => v && v !== plan.model)) ||
      (plan.effort && [receipt.effort, effective?.effort, effort].some(v => v && v !== plan.effort)))
    throw Error('Mismatched worker host, model or effort')
  const tasks = orca('task-list', ['--run', runId, '--full'])
  const task = tasks.tasks?.find(t => t.id === taskId)
  if (tasks.runId !== runId || task?.run_id !== runId || task.spec !== plan.spec)
    throw Error('Missing or mismatched Orca task brief')
  const record = orca('worker-read', ['--dispatch', dispatchId, '--source', 'auto', '--limit', '200', '--full'])
  if (record.dispatchId !== dispatchId || (record.provider != null && record.provider !== plan.agent) ||
      (missingProvider && (record.source !== 'transcript' || record.provider !== plan.agent ||
        !Array.isArray(record.transcript?.messages))))
    throw Error('Unexpected transcript identity')
  const blocks = record.source === 'transcript' ? record.transcript?.messages?.filter(m => m.role === 'assistant').flatMap(m => m.blocks) : []
  return { receipt, model, effort, modelSource: actual?.source ?? null, outcome: p.outcome ?? null,
    evidence: 'brief-matched', ...workerEvidence(plan, blocks ?? [], record.transcript?.limited, principles),
    transcriptLimited: record.transcript?.limited ?? true, nativeIdentity: 'not-applicable', behavior: 'unverified' }
}
