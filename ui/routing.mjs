export const SINGLE_ROLES = ['code', 'judgment', 'swarm']
export const LIST_ROLES = ['reviewers', 'judge']
export const ROLES = [...SINGLE_ROLES, ...LIST_ROLES]
export const FIRST_CLASS = ['claude', 'codex', 'antigravity']
export const PRESET_TIERS = ['large', 'medium', 'small']

const EFFORTS = ['low', 'medium', 'high', 'xhigh']
const seat = (agent, model, effort) => ({ agent, model, effort })
const PRESET_LARGE = {
  code: seat('claude', 'opus', 'xhigh'),
  judgment: seat('claude', 'opus', 'xhigh'),
  swarm: seat('claude', 'opus', 'high'),
  reviewers: [seat('claude', 'fable', 'high'), seat('claude', 'opus', 'high'), seat('antigravity', 'gemini-4-neon', 'xhigh')],
  judge: [seat('claude', 'opus', 'high'), seat('antigravity', 'gemini-4-neon', 'xhigh')],
}

export const isListRole = (role) => LIST_ROLES.includes(role)

export function seatsOf(routing, role) {
  const value = routing[role]
  return value ? (Array.isArray(value) ? value : [value]) : []
}

export function withSeats(routing, role, seats) {
  const next = { ...routing }
  if (seats.length === 0) delete next[role]
  else next[role] = isListRole(role) || seats.length > 1 ? seats : seats[0]
  return next
}

export const addSeat = (routing, role, added) => withSeats(routing, role, [...seatsOf(routing, role), added])

export function replaceSeat(routing, role, index, replacement) {
  const seats = [...seatsOf(routing, role)]
  seats[index] = replacement
  return withSeats(routing, role, seats)
}

export function moveSeatUp(routing, role, index) {
  const seats = seatsOf(routing, role)
  if (index <= 0 || index >= seats.length) return routing
  return withSeats(routing, role, [...seats.slice(0, index - 1), seats[index], seats[index - 1], ...seats.slice(index + 1)])
}

export function removeSeat(routing, role, index) {
  const seats = seatsOf(routing, role)
  if (index < 0 || index >= seats.length) return routing
  return withSeats(routing, role, seats.filter((_, i) => i !== index))
}

export const PRESET_AGENTS = [...new Set(ROLES.flatMap((role) => seatsOf(PRESET_LARGE, role)).map(({ agent }) => agent))]

const lowerEffort = (from, drop) => ({ ...from, effort: EFFORTS[Math.max(0, EFFORTS.indexOf(from.effort) - drop)] })

export function seatProblem({ agent, model }, { isInstalled, modelsOf }) {
  if (!isInstalled(agent)) return 'not-installed'
  const models = modelsOf(agent)
  return model && models && !models.some(({ id }) => id === model) ? 'model-gone' : ''
}

function clampEffort({ agent, model, effort }, models) {
  const { efforts } = models.find(({ id }) => id === model)
  const allowed = EFFORTS.slice(0, EFFORTS.indexOf(effort) + 1).findLast((level) => efforts.includes(level))
  return allowed ? { agent, model, effort: allowed } : { agent, model }
}

export function evaluatePreset(tier, lookup) {
  const drop = PRESET_TIERS.indexOf(tier)
  const rows = {}
  let routing = {}
  for (const role of ROLES) {
    rows[role] = seatsOf(PRESET_LARGE, role).map((large) => {
      const wanted = lowerEffort(large, drop)
      const skip = seatProblem(wanted, lookup)
      const models = lookup.modelsOf(wanted.agent)
      return { seat: skip || !models ? wanted : clampEffort(wanted, models), skip }
    })
    routing = withSeats(routing, role, rows[role].filter(({ skip }) => !skip).map((row) => row.seat))
  }
  return {
    rows,
    routing,
    missingAgents: PRESET_AGENTS.filter((id) => !lookup.isInstalled(id)),
    skippedAny: ROLES.some((role) => rows[role].some(({ skip }) => skip)),
    empty: Object.keys(routing).length === 0,
  }
}
