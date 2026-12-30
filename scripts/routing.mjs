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
const getOwn = (obj, key) => (obj && typeof obj === 'object' && Object.hasOwn(obj, key) ? obj[key] : undefined)

function describeInvalidValue(value) {
  if (typeof value === 'string') return `'${value}'`
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

function normalizeSeat(role, seat) {
  if (!seat || typeof seat !== 'object' || Array.isArray(seat)) {
    return { error: `${role} must name an agent` }
  }
  const extra = Object.keys(seat).find((key) => !SEAT_KEYS.has(key))
  if (extra !== undefined) {
    return { error: `Unsupported field in ${role}: ${extra || '""'}` }
  }
  const agent = getOwn(seat, 'agent')
  if (typeof agent !== 'string' || !AGENT_ID_RE.test(agent)) {
    return { error: `Invalid agent id in ${role}: ${describeInvalidValue(agent)}` }
  }
  const model = getOwn(seat, 'model')
  const effort = getOwn(seat, 'effort')
  for (const [key, value] of [['model', model], ['effort', effort]]) {
    if (value !== undefined && (typeof value !== 'string' || !VALUE_RE.test(value))) {
      return { error: `Invalid ${key} in ${role}` }
    }
  }
  if (effort !== undefined && model === undefined) {
    return { error: `${role} sets effort without a model` }
  }
  const normalized = { agent }
  if (model !== undefined) normalized.model = model
  if (effort !== undefined) normalized.effort = effort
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

function normalizeSeatChain(role, value) {
  if (Array.isArray(value)) {
    const checked = normalizeSeatList(role, value)
    if (checked.error) return checked
    return { value: checked.seats.length === 1 ? checked.seats[0] : checked.seats }
  }
  const checked = normalizeSeat(role, value)
  if (checked.error) return checked
  return { value: checked.seat }
}

function normalizeReviewerSlots(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return { error: 'reviewers must be a non-empty list' }
  }
  const slots = []
  for (const item of value) {
    const checked = normalizeSeatChain('reviewers', item)
    if (checked.error) return checked
    slots.push(checked.value)
  }
  return { slots }
}

function fromLegacy(input) {
  for (const key of Object.keys(input)) {
    if (!LEGACY_KEYS.has(key)) {
      return fail(`Unsupported legacy routing field: ${key || '""'}`)
    }
  }
  const worker = getOwn(input, 'worker')
  const rawReviewers = getOwn(input, 'reviewers')
  const reviewers = rawReviewers === undefined ? [] : rawReviewers
  const rawJudge = getOwn(input, 'judge')
  const judge = rawJudge === undefined ? 'auto' : rawJudge
  if (typeof worker !== 'string' || (worker !== 'current' && !AGENT_ID_RE.test(worker))) {
    return fail(`Invalid agent id in worker: ${describeInvalidValue(worker)}`)
  }
  if (!Array.isArray(reviewers)) {
    return fail('reviewers must be an array of agent ids')
  }
  const dedupedReviewers = []
  for (const id of reviewers) {
    if (typeof id !== 'string' || !AGENT_ID_RE.test(id)) {
      return fail(`Invalid agent id in reviewers: ${describeInvalidValue(id)}`)
    }
    if (!dedupedReviewers.includes(id)) dedupedReviewers.push(id)
  }
  if (typeof judge !== 'string' || (judge !== 'auto' && !AGENT_ID_RE.test(judge))) {
    return fail(`Invalid agent id in judge: ${describeInvalidValue(judge)}`)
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
  if (Object.hasOwn(input, 'worker')) return fromLegacy(input)
  const normalized = {}
  for (const [role, value] of Object.entries(input)) {
    if (SINGLE_ROLES.includes(role)) {
      const checked = normalizeSeatChain(role, value)
      if (checked.error) return fail(checked.error)
      normalized[role] = checked.value
    } else if (role === 'reviewers') {
      const checked = normalizeReviewerSlots(value)
      if (checked.error) return fail(checked.error)
      normalized[role] = checked.slots
    } else if (LIST_ROLES.includes(role)) {
      const checked = normalizeSeatList(role, value)
      if (checked.error) return fail(checked.error)
      normalized[role] = checked.seats
    } else {
      return fail(`Unsupported routing field: ${role || '""'}`)
    }
  }
  return { ok: true, routing: normalized }
}

function formatSeat(seat) {
  if (!seat || typeof seat !== 'object') return 'invalid_seat'
  const parts = [getOwn(seat, 'agent'), getOwn(seat, 'model'), getOwn(seat, 'effort')].filter(
    (part) => typeof part === 'string' && part.length > 0
  )
  return parts.length > 0 ? parts.join('/') : 'invalid_seat'
}

function formatSlot(slot) {
  return Array.isArray(slot) ? slot.map(formatSeat).join('>') : formatSeat(slot)
}

export function formatRoutingSummary(routing) {
  const entries = []
  for (const role of ALL_ROLES) {
    const value = getOwn(routing, role)
    if (!value) continue
    if (Array.isArray(value)) {
      if (value.length === 0) continue
      const sep = SINGLE_ROLES.includes(role) ? '>' : ','
      const formatted = role === 'reviewers' ? value.map(formatSlot) : value.map(formatSeat)
      entries.push(`${role}=${formatted.join(sep)}`)
    } else {
      entries.push(`${role}=${formatSeat(value)}`)
    }
  }
  if (entries.length === 0) return 'all default'
  if (entries.length < ALL_ROLES.length) entries.push('others default')
  return entries.join(' | ')
}

export const formatRouting = formatRoutingSummary

export function reviewerSlots(reviewersConfig) {
  if (!Array.isArray(reviewersConfig)) return []
  return reviewersConfig.map((slot) => (Array.isArray(slot) ? slot : [slot]))
}

const formatReason = (reason) => (typeof reason === 'string' ? reason : 'unavailable')

function unavailableReason(seat, installedSet, unavailable) {
  if (!seat || typeof seat !== 'object') return 'invalid_seat'
  const agent = getOwn(seat, 'agent')
  if (typeof agent !== 'string') return 'invalid_seat'
  if (!installedSet.has(agent)) return 'not_installed'
  if (typeof unavailable === 'function') return unavailable(seat) || null
  if (unavailable instanceof Set) return unavailable.has(agent) ? 'unavailable' : null
  if (unavailable instanceof Map) return unavailable.get(agent) || null
  if (Array.isArray(unavailable)) return unavailable.includes(agent) ? 'unavailable' : null
  if (unavailable && typeof unavailable === 'object') return getOwn(unavailable, agent) || null
  return null
}

export function selectReviewerPanel({
  reviewersConfig,
  installedAgents = [],
  unavailable,
  leadAgent,
} = {}) {
  const installedSet = new Set(installedAgents)
  const autoSeats = () => {
    const picked = []
    for (const agent of FIRST_CLASS_HOSTS) {
      if (agent === leadAgent) continue
      const seat = { agent }
      if (!unavailableReason(seat, installedSet, unavailable)) picked.push(seat)
    }
    return picked
  }

  const configured = reviewerSlots(reviewersConfig)
  if (configured.length === 0) {
    const seats = autoSeats()
    return {
      ok: seats.length > 0,
      mode: 'auto',
      ...(seats.length > 0 ? {} : { reason: 'no_available_reviewers' }),
      seats,
      slots: [],
      skippedSlots: [],
      fallbacks: [],
      reasons: [],
    }
  }

  const seats = []
  const slots = []
  const skippedSlots = []
  const fallbacks = []
  const reasons = []

  for (let slotIndex = 0; slotIndex < configured.length; slotIndex += 1) {
    const candidates = configured[slotIndex]
    const skipped = []
    let chosen = null
    for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex += 1) {
      const seat = candidates[candidateIndex]
      const reason = unavailableReason(seat, installedSet, unavailable)
      if (!reason) {
        chosen = seat
        if (skipped.length > 0) {
          fallbacks.push({ slot: slotIndex, selected: seat, skipped })
          reasons.push(`slot ${slotIndex + 1}: fell back to ${formatSeat(seat)} (${skipped.map((s) => `${formatSeat(s.seat)}: ${formatReason(s.reason)}`).join(', ')})`)
        }
        break
      }
      skipped.push({ seat, reason })
    }
    if (chosen) {
      seats.push(chosen)
      slots.push({ slot: slotIndex, selected: chosen, skipped })
    } else {
      slots.push({ slot: slotIndex, selected: null, skipped })
      skippedSlots.push({ slot: slotIndex, skipped })
      reasons.push(`slot ${slotIndex + 1}: skipped (${skipped.map((s) => `${formatSeat(s.seat)}: ${formatReason(s.reason)}`).join(', ')})`)
    }
  }

  if (seats.length > 0) {
    return { ok: true, mode: 'configured', seats, slots, skippedSlots, fallbacks, reasons }
  }

  const fallbackSeats = autoSeats()
  return {
    ok: fallbackSeats.length > 0,
    mode: 'auto-fallback',
    ...(fallbackSeats.length > 0 ? {} : { reason: 'no_available_reviewers' }),
    seats: fallbackSeats,
    slots,
    skippedSlots,
    fallbacks,
    reasons,
  }
}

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
  if (typeof leadVendor !== 'string' || !leadVendor) {
    return { ok: false, reason: 'unknown_lead_vendor', message: 'Lead session vendor is unknown; set an explicit judge.' }
  }
  if (typeof judgeConfig === 'string' && judgeConfig !== 'auto') {
    const resolved = resolveCatalogVendor(getOwn(catalogs, judgeConfig))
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
      const agent = getOwn(seat, 'agent')
      if (typeof agent !== 'string') {
        failures.push('invalid_seat')
        continue
      }
      const model = getOwn(seat, 'model')
      if (model !== undefined && typeof model !== 'string') {
        failures.push(`${agent}: invalid_model`)
        continue
      }
      if (model) {
        const catalog = getOwn(catalogs, agent)
        const models = Array.isArray(catalog?.models) ? catalog.models : []
        const entry = models.find((m) => m?.id === model)
        const vendor = inferModelVendor(entry?.resolvedModel || model)
        if (!vendor) {
          failures.push(`${agent}/${model}: unknown_vendor`)
          continue
        }
        if (vendor === leadVendor) {
          failures.push(`${agent}/${model}: same_vendor (${vendor})`)
          continue
        }
        const effort = getOwn(seat, 'effort')
        return {
          ok: true,
          judge: agent,
          model,
          ...(typeof effort === 'string' && effort ? { effort } : {}),
          vendor,
          mode: 'explicit-model',
        }
      }
      checkedDefault.add(agent)
      const resolved = resolveCatalogVendor(getOwn(catalogs, agent))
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
  }

  const candidates = FIRST_CLASS_HOSTS.filter((id) => installedAgents.includes(id))
  const extra = installedAgents.filter((id) => !candidates.includes(id))
  for (const agent of [...candidates, ...extra]) {
    if (typeof agent !== 'string' || checkedDefault.has(agent)) continue
    const resolved = resolveCatalogVendor(getOwn(catalogs, agent))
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
