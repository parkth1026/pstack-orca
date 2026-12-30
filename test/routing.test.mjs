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
  reviewerSlots,
  selectCrossVendorJudge,
  selectReviewerPanel,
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
    { reviewers: [[]] },
    { reviewers: [{ agent: 'codex' }, []] },
    { reviewers: [[[{ agent: 'codex' }]]] },
    { reviewers: [[{ agent: 'antigravity' }, { agent: 'claude', effort: 'high' }]] },
    { reviewers: [[{ agent: 'Bad_ID' }]] },
    { reviewers: { agent: 'codex' } },
    { code: [[{ agent: 'codex' }]] },
    { judge: [] },
    { judge: { agent: 'claude' } },
    { judge: [[{ agent: 'codex' }]] },
  ]) {
    const res = validateRouting(invalid)
    assert.equal(res.ok, false)
    assert.equal(res.code, 'invalid_config')
  }
})

test('validateRouting rejects empty-key-first unsupported fields across top-level, legacy, flat seats, and nested reviewer slots', () => {
  const payloads = [
    '{"":1}',
    '{"":1,"bad":true}',
    '{"":1,"__proto__":{}}',
    '{"":1,"constructor":{}}',
    '{"":1,"worker":"codex"}',
    '{"code":{"":1,"agent":"claude"}}',
    '{"code":{"":1,"bad":true,"agent":"claude"}}',
    '{"code":{"":1,"__proto__":{},"agent":"claude"}}',
    '{"code":{"":1,"constructor":{},"agent":"claude"}}',
    '{"reviewers":[{"":1,"agent":"codex","__proto__":{}}]}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":true,"agent":"claude","__proto__":{}}]]}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":1,"agent":"claude"}]]}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":1,"bad":true,"agent":"claude"}]]}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":1,"constructor":{},"agent":"claude"}]]}',
    '{"judge":[{"":1,"agent":"codex","__proto__":{}}]}',
  ]
  for (const raw of payloads) {
    const res = validateRouting(JSON.parse(raw))
    assert.equal(res.ok, false, raw)
    assert.equal(res.code, 'invalid_config', raw)
  }
})

test('validateRouting enforces slug syntax for agent IDs while keeping non-first-class slugs portable', () => {
  const portable = validateRouting({
    reviewers: [{ agent: 'codex' }, [{ agent: 'omp' }, { agent: 'custom-cli-2' }]],
  })
  assert.equal(portable.ok, true)
  assert.deepEqual(portable.routing, {
    reviewers: [{ agent: 'codex' }, [{ agent: 'omp' }, { agent: 'custom-cli-2' }]],
  })

  for (const badId of [
    '',
    'Codex',
    'CLAUDE',
    'Bad_ID',
    'codex cli',
    ' codex',
    'codex ',
    '../bad',
    'a/b',
    'a\\b',
    '-codex',
    'codex-',
    'co--dex',
    'codex;ls',
    'codex&calc',
    null,
    123,
    true,
    {},
    [],
  ]) {
    for (const candidate of [
      { code: { agent: badId } },
      { reviewers: [{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: badId }]] },
    ]) {
      const res = validateRouting(candidate)
      assert.equal(res.ok, false, JSON.stringify(badId))
      assert.equal(res.code, 'invalid_config', JSON.stringify(badId))
    }
  }
})

test('validateRouting rejects non-coercible objects without throwing TypeError across flat seats, nested slots, and legacy strings', () => {
  const nonCoercibles = [
    { toString: 0 },
    { valueOf: 0, toString: null },
    Object.create(null),
  ]

  for (const bad of nonCoercibles) {
    const candidates = [
      { code: { agent: bad } },
      { code: { agent: 'codex', model: bad } },
      { code: { agent: 'codex', model: 'gpt-5.4', effort: bad } },
      { reviewers: [{ agent: bad }] },
      { reviewers: [{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: bad }]] },
      { reviewers: [{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: 'claude', model: bad }]] },
      { reviewers: [{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus', effort: bad }]] },
      { judge: [{ agent: bad }] },
      { worker: bad, reviewers: [], judge: 'auto' },
      { worker: 'current', reviewers: [bad], judge: 'auto' },
      { worker: 'current', reviewers: [], judge: bad },
    ]
    for (const candidate of candidates) {
      const res = validateRouting(candidate)
      assert.equal(res.ok, false)
      assert.equal(res.code, 'invalid_config')
      assert.equal(typeof res.message, 'string')
      assert.ok(res.message.length > 0)
    }
  }
})

test('selectReviewerPanel and selectCrossVendorJudge ignore prototype properties while honoring explicit own keys', () => {
  for (const name of ['constructor', 'toString', 'valueOf']) {
    const selected = selectReviewerPanel({
      reviewersConfig: [[{ agent: name }, { agent: 'claude' }]],
      installedAgents: [name, 'claude'],
      unavailable: {},
    })
    assert.equal(selected.ok, true, name)
    assert.deepEqual(selected.seats, [{ agent: name }], name)
    assert.deepEqual(selected.fallbacks, [], name)

    const blockedOwn = selectReviewerPanel({
      reviewersConfig: [[{ agent: name }, { agent: 'claude' }]],
      installedAgents: [name, 'claude'],
      unavailable: { [name]: 'quota_exhausted' },
    })
    assert.equal(blockedOwn.ok, true, name)
    assert.deepEqual(blockedOwn.seats, [{ agent: 'claude' }], name)
    assert.equal(blockedOwn.fallbacks.length, 1, name)
    assert.match(blockedOwn.reasons[0], new RegExp(`${name}: quota_exhausted`))

    const emptyCatalogJudge = selectCrossVendorJudge({
      leadVendor: 'anthropic',
      judgeConfig: [{ agent: name }, { agent: 'codex' }],
      installedAgents: [name, 'codex'],
      catalogs: { codex: codexCatalog },
    })
    assert.equal(emptyCatalogJudge.ok, true, name)
    assert.equal(emptyCatalogJudge.judge, 'codex', name)

    const ownCatalogJudge = selectCrossVendorJudge({
      leadVendor: 'anthropic',
      judgeConfig: [{ agent: name }],
      installedAgents: [name],
      catalogs: {
        [name]: {
          agent: name,
          listingNamesConfiguredModel: true,
          models: [{ id: 'gpt-5.6-luna', isDefault: true }],
        },
      },
    })
    assert.equal(ownCatalogJudge.ok, true, name)
    assert.equal(ownCatalogJudge.judge, name, name)
    assert.equal(ownCatalogJudge.vendor, 'openai', name)
  }

  const badSeatPanel = selectReviewerPanel({
    reviewersConfig: [[{ agent: { toString: 0 } }, { agent: 'claude' }]],
    installedAgents: ['claude'],
    unavailable: { claude: null },
  })
  assert.equal(badSeatPanel.ok, true)
  assert.deepEqual(badSeatPanel.seats, [{ agent: 'claude' }])

  const badModelJudge = selectCrossVendorJudge({
    leadVendor: 'anthropic',
    judgeConfig: [{ agent: 'codex', model: { toString: 0 } }, { agent: 'codex' }],
    installedAgents: ['codex'],
    catalogs: { codex: codexCatalog },
  })
  assert.equal(badModelJudge.ok, true)
  assert.equal(badModelJudge.judge, 'codex')
})

test('validateRouting accepts per-slot reviewer fallback chains, canonicalizes 1-seat slots, and formats summaries', () => {
  const res = validateRouting({
    judge: [{ agent: 'codex' }],
    reviewers: [
      [{ agent: 'codex', model: undefined }],
      [
        { agent: 'antigravity' },
        { agent: 'claude', model: 'opus', effort: 'high' },
      ],
    ],
  })
  assert.equal(res.ok, true)
  assert.deepEqual(res.routing, {
    judge: [{ agent: 'codex' }],
    reviewers: [
      { agent: 'codex' },
      [
        { agent: 'antigravity' },
        { agent: 'claude', model: 'opus', effort: 'high' },
      ],
    ],
  })
  assert.equal('model' in res.routing.reviewers[0], false)
  assert.equal(
    formatRoutingSummary(res.routing),
    'reviewers=codex,antigravity>claude/opus/high | judge=codex | others default'
  )
  assert.deepEqual(reviewerSlots(res.routing.reviewers), [
    [{ agent: 'codex' }],
    [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus', effort: 'high' }],
  ])
  assert.deepEqual(reviewerSlots(undefined), [])
})

test('selectReviewerPanel evaluates each slot independently without launching slot backups simultaneously', () => {
  const reviewersConfig = [
    { agent: 'codex' },
    [{ agent: 'antigravity' }, { agent: 'claude' }],
  ]

  const allReady = selectReviewerPanel({
    reviewersConfig,
    installedAgents: ['codex', 'antigravity', 'claude'],
  })
  assert.equal(allReady.ok, true)
  assert.equal(allReady.mode, 'configured')
  assert.deepEqual(allReady.seats, [{ agent: 'codex' }, { agent: 'antigravity' }])
  assert.deepEqual(allReady.fallbacks, [])
  assert.deepEqual(allReady.skippedSlots, [])

  const notInstalled = selectReviewerPanel({
    reviewersConfig,
    installedAgents: ['codex', 'claude'],
  })
  assert.equal(notInstalled.ok, true)
  assert.deepEqual(notInstalled.seats, [{ agent: 'codex' }, { agent: 'claude' }])
  assert.equal(notInstalled.fallbacks.length, 1)
  assert.equal(notInstalled.fallbacks[0].slot, 1)
  assert.deepEqual(notInstalled.fallbacks[0].skipped, [{ seat: { agent: 'antigravity' }, reason: 'not_installed' }])

  const quotaOrUnconfigured = selectReviewerPanel({
    reviewersConfig,
    installedAgents: ['codex', 'antigravity', 'claude'],
    unavailable: (seat) => (seat.agent === 'antigravity' ? 'quota_exhausted' : null),
  })
  assert.equal(quotaOrUnconfigured.ok, true)
  assert.deepEqual(quotaOrUnconfigured.seats, [{ agent: 'codex' }, { agent: 'claude' }])
  assert.match(quotaOrUnconfigured.reasons[0], /slot 2: fell back to claude.*antigravity: quota_exhausted/)

  const slotExhausted = selectReviewerPanel({
    reviewersConfig,
    installedAgents: ['codex', 'antigravity', 'claude'],
    unavailable: { antigravity: 'agent_unconfigured', claude: 'rate_limited' },
  })
  assert.equal(slotExhausted.ok, true)
  assert.equal(slotExhausted.mode, 'configured')
  assert.deepEqual(slotExhausted.seats, [{ agent: 'codex' }])
  assert.equal(slotExhausted.skippedSlots.length, 1)
  assert.equal(slotExhausted.skippedSlots[0].slot, 1)

  const allSlotsFailed = selectReviewerPanel({
    reviewersConfig: [[{ agent: 'antigravity' }, { agent: 'claude' }]],
    installedAgents: ['codex', 'antigravity', 'claude'],
    unavailable: new Set(['antigravity', 'claude']),
    leadAgent: 'claude',
  })
  assert.equal(allSlotsFailed.ok, true)
  assert.equal(allSlotsFailed.mode, 'auto-fallback')
  assert.deepEqual(allSlotsFailed.seats, [{ agent: 'codex' }])

  const autoDefault = selectReviewerPanel({
    reviewersConfig: undefined,
    installedAgents: ['claude', 'codex', 'antigravity'],
    leadAgent: 'codex',
  })
  assert.equal(autoDefault.ok, true)
  assert.equal(autoDefault.mode, 'auto')
  assert.deepEqual(autoDefault.seats, [{ agent: 'claude' }, { agent: 'antigravity' }])

  const noneAvailable = selectReviewerPanel({
    reviewersConfig: [{ agent: 'codex' }],
    installedAgents: ['codex'],
    unavailable: ['codex'],
    leadAgent: 'codex',
  })
  assert.equal(noneAvailable.ok, false)
  assert.equal(noneAvailable.reason, 'no_available_reviewers')
  assert.deepEqual(noneAvailable.seats, [])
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
