export const AGENT_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const FIRST_CLASS_HOSTS = ['claude', 'codex', 'antigravity']
export const DEFAULT_ROUTING = { worker: 'current', reviewers: [], judge: 'auto' }

const ALLOWED_KEYS = new Set(['worker', 'reviewers', 'judge'])

export function validateRouting(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, code: 'invalid_config', message: 'routing must be an object with worker, reviewers, and judge' }
  }
  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEYS.has(key)) {
      return { ok: false, code: 'invalid_config', message: `Unsupported routing field: ${key}` }
    }
  }
  const { worker, reviewers, judge } = input
  if (typeof worker !== 'string' || (worker !== 'current' && !AGENT_ID_RE.test(worker))) {
    return { ok: false, code: 'invalid_config', message: `Invalid agent id in worker: '${String(worker)}'` }
  }
  if (!Array.isArray(reviewers)) {
    return { ok: false, code: 'invalid_config', message: 'reviewers must be an array of agent ids' }
  }
  const dedupedReviewers = []
  for (const id of reviewers) {
    if (typeof id !== 'string' || !AGENT_ID_RE.test(id)) {
      return { ok: false, code: 'invalid_config', message: `Invalid agent id in reviewers: '${String(id)}'` }
    }
    if (!dedupedReviewers.includes(id)) dedupedReviewers.push(id)
  }
  if (typeof judge !== 'string' || (judge !== 'auto' && !AGENT_ID_RE.test(judge))) {
    return { ok: false, code: 'invalid_config', message: `Invalid agent id in judge: '${String(judge)}'` }
  }
  return { ok: true, routing: { worker, reviewers: dedupedReviewers, judge } }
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

export function selectCrossVendorJudge({ leadVendor, judgeConfig = 'auto', installedAgents = [], catalogs = {} }) {
  if (!leadVendor) {
    return { ok: false, reason: 'unknown_lead_vendor', message: 'Lead session vendor is unknown; set an explicit judge.' }
  }
  if (judgeConfig !== 'auto') {
    const resolved = resolveCatalogVendor(catalogs[judgeConfig])
    if (!resolved.ok) {
      return { ok: false, reason: resolved.reason, message: `Cannot determine vendor for judge '${judgeConfig}' (${resolved.reason}).` }
    }
    if (resolved.vendor === leadVendor) {
      return { ok: false, reason: 'same_vendor', message: `Judge '${judgeConfig}' shares vendor '${leadVendor}' with the lead session.` }
    }
    return { ok: true, judge: judgeConfig, vendor: resolved.vendor, mode: resolved.mode }
  }
  const candidates = FIRST_CLASS_HOSTS.filter((id) => installedAgents.includes(id))
  const extra = installedAgents.filter((id) => !candidates.includes(id))
  const failures = []
  for (const agent of [...candidates, ...extra]) {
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
