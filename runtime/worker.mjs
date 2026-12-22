import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isAgentId, selfAliases } from './execution.mjs'
import { digest, verifyRelease } from './integrity.mjs'

// A workflow selects the brief. A model label only authorizes a target.
const workflows = new Map([
  ['feature', 'feature, refactoring'],
  ['refactoring', 'feature, refactoring'],
  ['bug-fix', 'bug-fix'],
  ['perf-issue', 'perf-issue'],
  ['hillclimb', 'hillclimb'],
  ['prose', 'judgment and prose'],
  ['helper', 'judgment and prose'],
  ['review', 'judgment and prose'],
  ['no-comments', 'judgment and prose'],
  ['swarm', 'swarm workers'],
  ['verify', 'swarm workers'],
  ['interrogate', 'interrogate reviewers'],
  ['arena-runner', 'arena runners'],
  ['arena-judge', 'arena cross-judge pool'],
])
const general = new Set(['review', 'swarm', 'verify', 'interrogate', 'arena-runner', 'arena-judge'])
const readOnly = new Set(['review', 'arena-judge'])
const fields = new Set(['workflow', 'choice', 'named', 'fallback', 'parent', 'task', 'sha256', 'readOnly'])

function briefRole(workflow) {
  if (workflow === 'no-comments') return { role: 'comment-sicko', roleReason: 'no-comments' }
  if (general.has(workflow)) return { role: 'generalPurpose', roleReason: 'general-workflow' }
  return { role: 'poteto-agent', roleReason: 'playbook' }
}

function brief(root, plan, task) {
  const { role, agent, source, readOnly, model, workflow } = plan
  const check = entry => `node "${root}/runtime/check.mjs" ${agent} ${entry} --worker ${source}`
  const lines = [
    `Read ${root}/skills/poteto-mode/worker.md before anything else.`,
    `Actual host: ${agent}. Immutable release: ${root}. Run alone: ${check(plan.entry)}`,
    'For every check require worker=true, mode=orca, matching host, entry, release and absolute entry path. Stop on failure or mismatch.',
    'You are a leaf worker. Never delegate, route models, run setup or run the parent playbook. Repeat the entry check on resume.',
    `Before reading any nested skill, run ${check('<skill-name>')} with its name and read only the verified path.`,
    `Workflow: ${workflow}. Brief role: ${role}. Requested model: ${model ?? 'host default'}. Report the observed host, model (unknown if unavailable), brief role, verified entry, source host and release.`,
  ]
  if (role === 'poteto-agent') {
    lines.push(`Read each file separately in full. First read the verified adapter at ${root}/docs/harness/orca.md, then the role at ${root}/agents/poteto-agent.md.`,
      `Before any task work run alone: ${check('poteto-mode')}`,
      `Verify the same source and release. Read ${root}/skills/poteto-mode/SKILL.md in full including its Principles index. Read only the leaf skills for principles you apply. Report their exact principle-* names. The parent owns the playbook, todo list and every dispatch.`)
  }
  if (role === 'comment-sicko') {
    const body = readFileSync(join(root, 'agents/comment-sicko.md'), 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
    if (!body.trim()) throw Error('Empty comment-sicko role')
    lines.push('Use the embedded role below. Only edit comments in the explicit task scope. Never edit application logic. If scope is missing, stop and report it. This overrides any default scope below.', body)
  }
  if (readOnly) lines.push('Do not edit, create, or delete files.')
  return [...lines, '', 'Task', task].join('\n')
}

export function workerPlan(request, { agent, version, release, settings, resolve }) {
  if (!request || Object.keys(request).some(k => !fields.has(k)))
    throw Error('Unsupported worker requirement. Briefs cannot enforce native identity or isolation.')
  const { workflow, choice, named, fallback, parent, task } = request
  const label = workflows.get(workflow)
  if (!label || typeof task !== 'string' || !task.trim() || task.includes('\0'))
    throw Error('Expected a known workflow and nonempty task')
  if (request.sha256 !== settings.sha256) throw Error('Stale worker configuration')
  if (request.readOnly !== undefined && typeof request.readOnly !== 'boolean')
    throw Error('Invalid readOnly')
  if (workflow === 'no-comments' && request.readOnly) throw Error('Comment cleanup requires write access')
  if ([choice, named, fallback].filter(v => v !== undefined).length !== 1)
    throw Error('Specify exactly one configured choice, named review host or saved fallback')
  let target = choice
  let routeLabel = label
  if (named !== undefined) {
    if (workflow !== 'review' || !isAgentId(named)) throw Error('Expected a named review host')
    target = named
    routeLabel = null
  } else if (fallback !== undefined) {
    if (workflow === 'arena-judge' || typeof fallback !== 'string' || !/^[a-z0-9][a-z0-9.-]*$/.test(fallback))
      throw Error('Invalid explicit fallback')
    target = 'fallback/' + fallback
    routeLabel = '--fallback'
  } else if (typeof choice !== 'string' || !settings.roles[label]?.includes(choice)) {
    throw Error('Route not configured for ' + label)
  }
  const inherit = selfAliases.includes(choice)
  if (inherit) {
    if (!parent || parent.agent !== agent || Object.keys(parent).some(k => !['agent', 'model'].includes(k)))
      throw Error('Inherited choices require the coordinator host and its exact model')
  } else if (parent !== undefined) {
    throw Error('Only inherited choices accept a parent')
  }
  verifyRelease(version, release)
  const selected = resolve(routeLabel, target, parent)
  const { role, roleReason } = briefRole(workflow)
  const plan = {
    ...selected, source: agent, workflow, role, roleReason, delivery: 'brief',
    entry: role === 'generalPurpose' ? 'worker' : 'role:' + role,
    readOnly: readOnly.has(workflow) || request.readOnly === true,
    routeLabel, choice: target,
    modelPolicy: inherit ? 'inherit-parent' : selected.model ? 'explicit' : 'host-default',
  }
  const spec = brief(version.replaceAll('\\', '/'), plan, task)
  const flags = ['--agent', plan.agent]
  if (plan.model) flags.push('--model', plan.model)
  if (plan.effort) flags.push('--effort', plan.effort)
  const specSha256 = digest(spec)
  const planId = digest(JSON.stringify([plan, specSha256]))
  return { ...plan, planId, specSha256, flags, spec }
}

// Compare supplied observations. This is not attestation of a native agent or task completion.
export function verifyWorker(plan, { planId, observed }) {
  if (planId !== plan.planId) throw Error('Plan changed. Stop before resume.')
  if (!observed || observed.specSha256 !== plan.specSha256 || observed.agent !== plan.agent ||
      observed.source !== plan.source || observed.release !== plan.release || observed.entry !== plan.entry || observed.role !== plan.role)
    throw Error('Missing or mismatched worker evidence')
  if (typeof observed.model !== 'string' || !observed.model.trim() || /^unknown$/i.test(observed.model.trim()) ||
      (plan.model && observed.model !== plan.model) || (plan.effort && observed.effort !== plan.effort))
    throw Error('Unknown or mismatched worker model or effort')
  return { planId, delivery: plan.delivery, role: plan.role, agent: plan.agent,
    requestedModel: plan.model, observedModel: observed.model, evidence: 'matched-input-only' }
}
