import assert from 'node:assert/strict'
import test from 'node:test'
import { inferModelVendor, resolveCatalogVendor, selectCrossVendorJudge, validateRouting } from '../scripts/routing.mjs'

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
  ],
}

test('inferModelVendor maps known families and rejects unknown models', () => {
  assert.equal(inferModelVendor('claude-opus-5-5'), 'anthropic')
  assert.equal(inferModelVendor('opus'), 'anthropic')
  assert.equal(inferModelVendor('gpt-5.6-luna'), 'openai')
  assert.equal(inferModelVendor('gemini-4-neon'), 'google')
  assert.equal(inferModelVendor('grok-4'), 'xai')
  assert.equal(inferModelVendor('deepseek-r2'), 'deepseek')
  assert.equal(inferModelVendor('mystery-local-model'), null)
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

test('judge: auto stops on same vendor, unknown vendor, or unresolved multi-vendor catalog', () => {
  const sameVendor = selectCrossVendorJudge({
    leadVendor: 'anthropic',
    judgeConfig: 'auto',
    installedAgents: ['claude'],
    catalogs: { claude: claudeLiveCatalog },
  })
  assert.equal(sameVendor.ok, false)
  assert.equal(sameVendor.reason, 'no_cross_vendor_judge')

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

  const explicitSame = selectCrossVendorJudge({
    leadVendor: 'google',
    judgeConfig: 'antigravity',
    installedAgents: ['antigravity'],
    catalogs: { antigravity: agyMultiVendorCatalog },
  })
  assert.equal(explicitSame.ok, false)
  assert.equal(explicitSame.reason, 'same_vendor')
})

test('validateRouting rejects legacy model/effort/budget/fallback keys', () => {
  assert.equal(validateRouting({ worker: 'current', reviewers: [], judge: 'auto', model: 'opus' }).ok, false)
  assert.equal(validateRouting({ worker: 'current', reviewers: [], judge: 'auto', effort: 'high' }).ok, false)
  assert.equal(validateRouting({ worker: 'current', reviewers: [], judge: 'auto', budget: 'large' }).ok, false)
  assert.equal(validateRouting({ worker: 'current', reviewers: [], judge: 'auto', fallback: [] }).ok, false)
})
