import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_ROUTING,
  FIRST_CLASS_HOSTS,
  LIST_ROLES,
  SINGLE_ROLES,
  formatRoutingSummary,
  inferModelVendor,
  resolveCatalogVendor,
  selectCrossVendorJudge,
  validateRouting,
} from '../scripts/routing.mjs'

const claudeLiveCatalog = {
  agent: 'claude',
  origin: 'probe',
  listingNamesConfiguredModel: false,
  models: [
    { id: 'claude-opus-5-5', resolvedModel: 'claude-opus-5-5', isDefault: false },
    { id: 'claude-fable-5-2', resolvedModel: 'claude-fable-5-2', isDefault: false },
    { id: 'opus', resolvedModel: 'claude-opus-5-5', isDefault: false },
  ],
}

const codexCatalog = {
  agent: 'codex',
  listingNamesConfiguredModel: true,
  models: [
    { id: 'gpt-5.6-luna', isDefault: true },
    { id: 'gpt-5.5', isDefault: false },
  ],
}

const agyMultiVendorCatalog = {
  agent: 'antigravity',
  listingNamesConfiguredModel: true,
  models: [
    { id: 'gemini-4-neon', isDefault: true },
    { id: 'claude-opus-5-5', isDefault: false },
    { id: 'alias-gem', resolvedModel: 'gemini-4-neon', isDefault: false },
  ],
}

test('exports sparse default routing and 5-role constants', () => {
  assert.deepEqual(DEFAULT_ROUTING, {})
  assert.deepEqual(FIRST_CLASS_HOSTS, ['claude', 'codex', 'antigravity'])
  assert.deepEqual(SINGLE_ROLES, ['code', 'judgment', 'swarm'])
  assert.deepEqual(LIST_ROLES, ['reviewers', 'judge'])
})

test('inferModelVendor maps known families and rejects unknown models', () => {
  assert.equal(inferModelVendor('claude-opus-5-5'), 'anthropic')
  assert.equal(inferModelVendor('opus'), 'anthropic')
  assert.equal(inferModelVendor('gpt-5.6-luna'), 'openai')
  assert.equal(inferModelVendor('gemini-4-neon'), 'google')
  assert.equal(inferModelVendor('grok-4'), 'xai')
  assert.equal(inferModelVendor('deepseek-r2'), 'deepseek')
  assert.equal(inferModelVendor('google/custom-model'), 'google')
  assert.equal(inferModelVendor('mystery-local-model'), null)
})

test('validateRouting accepts sparse 5-role overrides, strips undefined fields, and keeps duplicate CLI seats', () => {
  assert.deepEqual(validateRouting({}), { ok: true, routing: {} })

  const sparse = validateRouting({
    code: { agent: 'claude', model: 'opus', effort: undefined },
    judgment: { agent: 'codex', model: undefined },
    swarm: { agent: 'claude', model: 'opus', effort: 'high' },
    reviewers: [
      { agent: 'claude', model: 'fable', effort: 'high' },
      { agent: 'claude', model: 'opus', effort: 'high' },
      { agent: 'codex' },
    ],
    judge: [{ agent: 'antigravity', model: 'gemini-4-neon', effort: 'xhigh' }],
  })
  assert.equal(sparse.ok, true)
  assert.deepEqual(sparse.routing, {
    code: { agent: 'claude', model: 'opus' },
    judgment: { agent: 'codex' },
    swarm: { agent: 'claude', model: 'opus', effort: 'high' },
    reviewers: [
      { agent: 'claude', model: 'fable', effort: 'high' },
      { agent: 'claude', model: 'opus', effort: 'high' },
      { agent: 'codex' },
    ],
    judge: [{ agent: 'antigravity', model: 'gemini-4-neon', effort: 'xhigh' }],
  })
  assert.equal('effort' in sparse.routing.code, false)
  assert.equal('model' in sparse.routing.judgment, false)
})

test('validateRouting converts valid legacy 3-field configs and rejects mixed or malformed legacy inputs', () => {
  assert.deepEqual(validateRouting({ worker: 'current', reviewers: [], judge: 'auto' }), {
    ok: true,
    routing: {},
  })

  assert.deepEqual(
    validateRouting({ worker: 'codex', reviewers: ['claude', 'claude', 'omp'], judge: 'antigravity' }),
    {
      ok: true,
      routing: {
        code: { agent: 'codex' },
        judgment: { agent: 'codex' },
        swarm: { agent: 'codex' },
        reviewers: [{ agent: 'claude' }, { agent: 'omp' }],
        judge: [{ agent: 'antigravity' }],
      },
    }
  )

  for (const invalid of [
    { worker: 'current', reviewers: [], judge: 'auto', model: 'opus' },
    { worker: 'current', reviewers: [], judge: 'auto', effort: 'high' },
    { worker: 'current', reviewers: [], judge: 'auto', budget: 'large' },
    { worker: 'current', reviewers: [], judge: 'auto', fallback: [] },
    { worker: 'current', code: { agent: 'codex' } },
    { worker: 'current', reviewers: 'claude', judge: 'auto' },
    { worker: 'Bad_ID', reviewers: [], judge: 'auto' },
    { worker: 'current', reviewers: ['Bad_ID'], judge: 'auto' },
    { worker: 'current', reviewers: [], judge: 'Bad_ID' },
    { reviewers: ['claude'] },
  ]) {
    const res = validateRouting(invalid)
    assert.equal(res.ok, false)
    assert.equal(res.code, 'invalid_config')
  }
})

test('validateRouting rejects invalid sparse role values and seat fields', () => {
  for (const invalid of [
    null,
    [],
    'claude',
    { code: { agent: 'claude', effort: 'high' } },
    { code: { agent: 'claude', model: '' } },
    { code: { agent: 'claude', model: 'has space' } },
    { code: { agent: 'claude', model: 'x'.repeat(201) } },
    { code: { agent: 'claude', model: 'opus', effort: 'bad effort' } },
    { code: { agent: 'Bad_ID' } },
    { code: { agent: 'claude', budget: 'large' } },
    { verify: { agent: 'claude' } },
    { code: [] },
    { code: [{ agent: 'claude' }, { agent: 'codex', effort: 'high' }] },
    { reviewers: [] },
    { judge: [] },
    { judge: { agent: 'claude' } },
  ]) {
    const res = validateRouting(invalid)
    assert.equal(res.ok, false)
    assert.equal(res.code, 'invalid_config')
  }
})

test('validateRouting accepts ordered primary + backup lists for single roles and canonicalizes 1-seat arrays', () => {
  const one = validateRouting({ code: [{ agent: 'claude', model: 'opus' }] })
  assert.deepEqual(one, { ok: true, routing: { code: { agent: 'claude', model: 'opus' } } })

  const chain = validateRouting({
    code: [
      { agent: 'claude', model: 'opus', effort: 'xhigh' },
      { agent: 'codex', model: 'gpt-5.4', effort: 'high' },
    ],
    judgment: [{ agent: 'claude' }, { agent: 'antigravity' }],
    swarm: [{ agent: 'claude', model: 'opus', effort: 'high' }, { agent: 'codex' }],
  })
  assert.equal(chain.ok, true)
  assert.deepEqual(chain.routing.code, [
    { agent: 'claude', model: 'opus', effort: 'xhigh' },
    { agent: 'codex', model: 'gpt-5.4', effort: 'high' },
  ])
  assert.equal(
    formatRoutingSummary(chain.routing),
    'code=claude/opus/xhigh>codex/gpt-5.4/high | judgment=claude>antigravity | swarm=claude/opus/high>codex | others default'
  )
})

test('formatRoutingSummary formats empty, partial, and complete 5-role overrides', () => {
  assert.equal(formatRoutingSummary({}), 'all default')
  assert.equal(
    formatRoutingSummary({
      code: { agent: 'claude', model: 'opus' },
      reviewers: [
        { agent: 'claude', model: 'fable', effort: 'high' },
        { agent: 'codex' },
      ],
    }),
    'code=claude/opus | reviewers=claude/fable/high,codex | others default'
  )
  assert.equal(
    formatRoutingSummary({
      code: { agent: 'codex' },
      judgment: { agent: 'claude', model: 'opus' },
      swarm: { agent: 'claude', model: 'opus', effort: 'high' },
      reviewers: [{ agent: 'codex' }],
      judge: [{ agent: 'antigravity', model: 'gemini-4-neon' }],
    }),
    'code=codex | judgment=claude/opus | swarm=claude/opus/high | reviewers=codex | judge=antigravity/gemini-4-neon'
  )
})

test('single-vendor catalog resolves vendor even when listingNamesConfiguredModel is false and all isDefault are false', () => {
  const res = resolveCatalogVendor(claudeLiveCatalog)
  assert.deepEqual(res, { ok: true, mode: 'single-vendor', vendor: 'anthropic' })

  const picked = selectCrossVendorJudge({
    leadVendor: 'openai',
    judgeConfig: 'auto',
    installedAgents: ['claude', 'codex'],
    catalogs: { claude: claudeLiveCatalog, codex: codexCatalog },
  })
  assert.equal(picked.ok, true)
  assert.equal(picked.judge, 'claude')
  assert.equal(picked.vendor, 'anthropic')
  assert.equal(picked.mode, 'single-vendor')
})

test('multi-vendor catalog requires listingNamesConfiguredModel=true and unique isDefault=true', () => {
  assert.deepEqual(resolveCatalogVendor(agyMultiVendorCatalog), {
    ok: true,
    mode: 'multi-vendor-default',
    vendor: 'google',
  })

  const unconfigured = { ...agyMultiVendorCatalog, listingNamesConfiguredModel: false }
  assert.equal(resolveCatalogVendor(unconfigured).ok, false)
  assert.equal(resolveCatalogVendor(unconfigured).reason, 'unconfigured_listing')

  const noDefault = {
    ...agyMultiVendorCatalog,
    models: agyMultiVendorCatalog.models.map((m) => ({ ...m, isDefault: false })),
  }
  assert.equal(resolveCatalogVendor(noDefault).ok, false)
  assert.equal(resolveCatalogVendor(noDefault).reason, 'no_default_model')

  const twoDefaults = {
    ...agyMultiVendorCatalog,
    models: agyMultiVendorCatalog.models.map((m) => ({ ...m, isDefault: true })),
  }
  assert.equal(resolveCatalogVendor(twoDefaults).ok, false)
  assert.equal(resolveCatalogVendor(twoDefaults).reason, 'ambiguous_default_model')
})

test('selectCrossVendorJudge resolves ordered Seat[] using explicit model vendor first, then catalog vendor, then auto fallback', () => {
  const pickedModel = selectCrossVendorJudge({
    leadVendor: 'anthropic',
    judgeConfig: [
      { agent: 'antigravity', model: 'claude-opus-5-5' },
      { agent: 'antigravity', model: 'alias-gem', effort: 'xhigh' },
    ],
    installedAgents: ['claude', 'antigravity'],
    catalogs: { claude: claudeLiveCatalog, antigravity: agyMultiVendorCatalog },
  })
  assert.deepEqual(pickedModel, {
    ok: true,
    judge: 'antigravity',
    model: 'alias-gem',
    effort: 'xhigh',
    vendor: 'google',
    mode: 'explicit-model',
  })

  const pickedCatalogSeat = selectCrossVendorJudge({
    leadVendor: 'anthropic',
    judgeConfig: [
      { agent: 'antigravity', model: 'mystery-local-model' },
      { agent: 'codex' },
    ],
    installedAgents: ['claude', 'codex'],
    catalogs: { claude: claudeLiveCatalog, codex: codexCatalog, antigravity: agyMultiVendorCatalog },
  })
  assert.deepEqual(pickedCatalogSeat, {
    ok: true,
    judge: 'codex',
    vendor: 'openai',
    mode: 'single-vendor',
  })

  const fallbackAuto = selectCrossVendorJudge({
    leadVendor: 'anthropic',
    judgeConfig: [{ agent: 'claude', model: 'opus' }],
    installedAgents: ['claude', 'codex'],
    catalogs: { claude: claudeLiveCatalog, codex: codexCatalog },
  })
  assert.deepEqual(fallbackAuto, {
    ok: true,
    judge: 'codex',
    vendor: 'openai',
    mode: 'single-vendor',
  })

  const autoFromEmpty = selectCrossVendorJudge({
    leadVendor: 'openai',
    judgeConfig: [],
    installedAgents: ['omp', 'codex'],
    catalogs: {
      codex: codexCatalog,
      omp: { agent: 'omp', listingNamesConfiguredModel: true, models: [{ id: 'gemini-4-neon', isDefault: true }] },
    },
  })
  assert.equal(autoFromEmpty.ok, true)
  assert.equal(autoFromEmpty.judge, 'omp')
  assert.equal(autoFromEmpty.vendor, 'google')
})

test('selectCrossVendorJudge fails closed on unknown lead vendor, same-vendor explicit seat, or exhausted candidates', () => {
  const sameVendor = selectCrossVendorJudge({
    leadVendor: 'anthropic',
    judgeConfig: undefined,
    installedAgents: ['claude'],
    catalogs: { claude: claudeLiveCatalog },
  })
  assert.equal(sameVendor.ok, false)
  assert.equal(sameVendor.reason, 'no_cross_vendor_judge')

  const exhaustedSame = selectCrossVendorJudge({
    leadVendor: 'anthropic',
    judgeConfig: [{ agent: 'antigravity', model: 'claude-opus-5-5' }],
    installedAgents: ['claude'],
    catalogs: { claude: claudeLiveCatalog, antigravity: agyMultiVendorCatalog },
  })
  assert.equal(exhaustedSame.ok, false)
  assert.equal(exhaustedSame.reason, 'no_cross_vendor_judge')

  const blockedUnconfigured = selectCrossVendorJudge({
    leadVendor: 'openai',
    judgeConfig: 'auto',
    installedAgents: ['antigravity'],
    catalogs: { antigravity: { ...agyMultiVendorCatalog, listingNamesConfiguredModel: false } },
  })
  assert.equal(blockedUnconfigured.ok, false)

  const unknownLead = selectCrossVendorJudge({
    leadVendor: null,
    judgeConfig: 'auto',
    installedAgents: ['claude'],
    catalogs: { claude: claudeLiveCatalog },
  })
  assert.equal(unknownLead.ok, false)
  assert.equal(unknownLead.reason, 'unknown_lead_vendor')

  const explicitLegacySame = selectCrossVendorJudge({
    leadVendor: 'google',
    judgeConfig: 'antigravity',
    installedAgents: ['antigravity'],
    catalogs: { antigravity: agyMultiVendorCatalog },
  })
  assert.equal(explicitLegacySame.ok, false)
  assert.equal(explicitLegacySame.reason, 'same_vendor')
})
