export const AGENT_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const FIRST_CLASS_HOSTS = ['claude', 'codex', 'antigravity']
export const DEFAULT_ROUTING = {}
export const SINGLE_ROLES = ['code', 'judgment', 'swarm']
export const LIST_ROLES = ['reviewers', 'judge']

const ALL_ROLES = [...SINGLE_ROLES, ...LIST_ROLES]
const LEGACY_KEYS = new Set(['worker', 'reviewers', 'judge'])
const SEAT_KEYS = new Set(['agent', 'model', 'effort'])
const VALUE_RE = /^\S{1,200}$/

const fail = (message) => ({ ok: false, code: 'invalid_config', message })

function normalizeSeat(role, seat) {
  if (!seat || typeof seat !== 'object' || Array.isArray(seat)) {
    return { error: `${role} must name an agent` }
  }
  const extra = Object.keys(seat).find((key) => !SEAT_KEYS.has(key))
  if (extra) {
    return { error: `Unsupported field in ${role}: ${extra}` }
  }
  if (typeof seat.agent !== 'string' || !AGENT_ID_RE.test(seat.agent)) {
    return { error: `Invalid agent id in ${role}: '${String(seat.agent)}'` }
  }
  for (const key of ['model', 'effort']) {
    if (seat[key] !== undefined && (typeof seat[key] !== 'string' || !VALUE_RE.test(seat[key]))) {
      return { error: `Invalid ${key} in ${role}` }
    }
  }
  if (seat.effort !== undefined && seat.model === undefined) {
    return { error: `${role} sets effort without a model` }
  }
  const normalized = { agent: seat.agent }
  if (seat.model !== undefined) normalized.model = seat.model
  if (seat.effort !== undefined) normalized.effort = seat.effort
  return { seat: normalized }
}

function normalizeSeatList(role, value) {
  if (!Array.isArray(value) || value.length === 0) {
    return { error: `${role} must be a non-empty list` }
  }
  const seats = []
  for (const item of value) {
    const checked = normalizeSeat(role, item)
    if (checked.error) return checked
    seats.push(checked.seat)
  }
  return { seats }
}

function fromLegacy(input) {
  for (const key of Object.keys(input)) {
    if (!LEGACY_KEYS.has(key)) {
      return fail(`Unsupported legacy routing field: ${key}`)
    }
  }
  const { worker, reviewers = [], judge = 'auto' } = input
  if (typeof worker !== 'string' || (worker !== 'current' && !AGENT_ID_RE.test(worker))) {
    return fail(`Invalid agent id in worker: '${String(worker)}'`)
  }
  if (!Array.isArray(reviewers)) {
    return fail('reviewers must be an array of agent ids')
  }
  const dedupedReviewers = []
  for (const id of reviewers) {
    if (typeof id !== 'string' || !AGENT_ID_RE.test(id)) {
      return fail(`Invalid agent id in reviewers: '${String(id)}'`)
    }
    if (!dedupedReviewers.includes(id)) dedupedReviewers.push(id)
  }
  if (typeof judge !== 'string' || (judge !== 'auto' && !AGENT_ID_RE.test(judge))) {
    return fail(`Invalid agent id in judge: '${String(judge)}'`)
  }
  const next = {}
  if (worker !== 'current') {
    for (const role of SINGLE_ROLES) next[role] = { agent: worker }
  }
  if (dedupedReviewers.length > 0) {
    next.reviewers = dedupedReviewers.map((agent) => ({ agent }))
  }
  if (judge !== 'auto') {
    next.judge = [{ agent: judge }]
  }
  return { ok: true, routing: next }
}

export function validateRouting(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return fail('routing must be an object')
  }
  if ('worker' in input) return fromLegacy(input)
  const normalized = {}
  for (const [role, value] of Object.entries(input)) {
    if (SINGLE_ROLES.includes(role)) {
      if (Array.isArray(value)) {
        const checked = normalizeSeatList(role, value)
        if (checked.error) return fail(checked.error)
        normalized[role] = checked.seats.length === 1 ? checked.seats[0] : checked.seats
      } else {
        const checked = normalizeSeat(role, value)
        if (checked.error) return fail(checked.error)
        normalized[role] = checked.seat
      }
    } else if (LIST_ROLES.includes(role)) {
      const checked = normalizeSeatList(role, value)
      if (checked.error) return fail(checked.error)
      normalized[role] = checked.seats
    } else {
      return fail(`Unsupported routing field: ${role}`)
    }
  }
  return { ok: true, routing: normalized }
}

function formatSeat(seat) {
  return [seat.agent, seat.model, seat.effort].filter(Boolean).join('/')
}

export function formatRoutingSummary(routing) {
  const entries = []
  for (const role of ALL_ROLES) {
    const value = routing?.[role]
    if (!value) continue
    if (Array.isArray(value)) {
      if (value.length === 0) continue
      const sep = SINGLE_ROLES.includes(role) ? '>' : ','
      entries.push(`${role}=${value.map(formatSeat).join(sep)}`)
    } else {
      entries.push(`${role}=${formatSeat(value)}`)
    }
  }
  if (entries.length === 0) return 'all default'
  if (entries.length < ALL_ROLES.length) entries.push('others default')
  return entries.join(' | ')
}

export const formatRouting = formatRoutingSummary

export function inferModelVendor(modelId) {
  if (typeof modelId !== 'string' || !modelId.trim()) return null
  const lower = modelId.trim().toLowerCase()
  const parts = lower.split('/')
  if (parts.length > 1) {
    const prefix = parts[0]
    if (prefix === 'anthropic') return 'anthropic'
    if (prefix === 'openai') return 'openai'
    if (prefix === 'google') return 'google'
    if (prefix === 'xai' || prefix === 'x-ai') return 'xai'
    if (prefix === 'deepseek') return 'deepseek'
  }
  const base = parts.at(-1).replace(/^cursor-/, '')
  if (/^(?:claude|opus|sonnet|haiku|fable)(?:$|[-_.\d])/.test(base)) return 'anthropic'
  if (/^(?:gpt|o1|o3|o4|codex)(?:$|[-_.\d])/.test(base)) return 'openai'
  if (/^gemini(?:$|[-_.\d])/.test(base)) return 'google'
  if (/^grok(?:$|[-_.\d])/.test(base)) return 'xai'
  if (/^deepseek(?:$|[-_.\d])/.test(base)) return 'deepseek'
  return null
}

export function resolveCatalogVendor(catalog) {
  const models = Array.isArray(catalog?.models) ? catalog.models : []
  if (models.length === 0) {
    return { ok: false, reason: 'empty_catalog', vendor: null }
  }
  const vendors = models.map((m) => inferModelVendor(m?.resolvedModel || m?.id))
  const uniqueVendors = new Set(vendors)
  if (uniqueVendors.size === 1 && !uniqueVendors.has(null)) {
    return { ok: true, mode: 'single-vendor', vendor: vendors[0] }
  }
  if (catalog?.listingNamesConfiguredModel !== true) {
    return { ok: false, reason: 'unconfigured_listing', vendor: null }
  }
  const defaults = models.filter((m) => m?.isDefault === true)
  if (defaults.length !== 1) {
    return { ok: false, reason: defaults.length === 0 ? 'no_default_model' : 'ambiguous_default_model', vendor: null }
  }
  const defaultVendor = inferModelVendor(defaults[0]?.resolvedModel || defaults[0]?.id)
  if (!defaultVendor) {
    return { ok: false, reason: 'unknown_vendor', vendor: null }
  }
  return { ok: true, mode: 'multi-vendor-default', vendor: defaultVendor }
}

export function selectCrossVendorJudge({ leadVendor, judgeConfig, installedAgents = [], catalogs = {} }) {
  if (!leadVendor) {
    return { ok: false, reason: 'unknown_lead_vendor', message: 'Lead session vendor is unknown; set an explicit judge.' }
  }
  if (typeof judgeConfig === 'string' && judgeConfig !== 'auto') {
    const resolved = resolveCatalogVendor(catalogs[judgeConfig])
    if (!resolved.ok) {
      return { ok: false, reason: resolved.reason, message: `Cannot determine vendor for judge '${judgeConfig}' (${resolved.reason}).` }
    }
    if (resolved.vendor === leadVendor) {
      return { ok: false, reason: 'same_vendor', message: `Judge '${judgeConfig}' shares vendor '${leadVendor}' with the lead session.` }
    }
    return { ok: true, judge: judgeConfig, vendor: resolved.vendor, mode: resolved.mode }
  }

  const failures = []
  const checkedDefault = new Set()
  if (Array.isArray(judgeConfig) && judgeConfig.length > 0) {
    for (const seat of judgeConfig) {
      if (!seat || typeof seat.agent !== 'string') {
        failures.push('invalid_seat')
        continue
      }
      if (seat.model) {
        const models = Array.isArray(catalogs[seat.agent]?.models) ? catalogs[seat.agent].models : []
        const entry = models.find((m) => m?.id === seat.model)
        const vendor = inferModelVendor(entry?.resolvedModel || seat.model)
        if (!vendor) {
          failures.push(`${seat.agent}/${seat.model}: unknown_vendor`)
          continue
        }
        if (vendor === leadVendor) {
          failures.push(`${seat.agent}/${seat.model}: same_vendor (${vendor})`)
          continue
        }
        return {
          ok: true,
          judge: seat.agent,
          model: seat.model,
          ...(seat.effort ? { effort: seat.effort } : {}),
          vendor,
          mode: 'explicit-model',
        }
      }
      checkedDefault.add(seat.agent)
      const resolved = resolveCatalogVendor(catalogs[seat.agent])
      if (!resolved.ok) {
        failures.push(`${seat.agent}: ${resolved.reason}`)
        continue
      }
      if (resolved.vendor === leadVendor) {
        failures.push(`${seat.agent}: same_vendor (${resolved.vendor})`)
        continue
      }
      return { ok: true, judge: seat.agent, vendor: resolved.vendor, mode: resolved.mode }
    }
  }

  const candidates = FIRST_CLASS_HOSTS.filter((id) => installedAgents.includes(id))
  const extra = installedAgents.filter((id) => !candidates.includes(id))
  for (const agent of [...candidates, ...extra]) {
    if (checkedDefault.has(agent)) continue
    const resolved = resolveCatalogVendor(catalogs[agent])
    if (!resolved.ok) {
      failures.push(`${agent}: ${resolved.reason}`)
      continue
    }
    if (resolved.vendor === leadVendor) {
      failures.push(`${agent}: same_vendor (${resolved.vendor})`)
      continue
    }
    return { ok: true, judge: agent, vendor: resolved.vendor, mode: resolved.mode }
  }
  return {
    ok: false,
    reason: 'no_cross_vendor_judge',
    message: `No cross-vendor judge resolved automatically (${failures.join('; ') || 'no installed candidates'}). Set routing.judge explicitly.`,
  }
}
