import { createHash, randomUUID } from 'node:crypto'
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { executionMode, isPortable, nativeHosts, installedAgents, isAgentId, queryOrca, selfAliases, peerAliases, supportedHosts as hosts, validPortableEntry } from './execution.mjs'
import { officialRules, mapModel } from './shared.mjs'
import { workerPlan, verifyWorker } from './worker.mjs'
import { dispatchWorker } from './dispatch.mjs'
import { acquireLock, assertIdle, journalName } from './lock.mjs'

const activeAliases = [...selfAliases, 'current-cli']
const aliases = [...activeAliases, ...peerAliases]
const reviewTriad = ['codex', 'claude', 'antigravity']
// Pin only where worker-start supports the same model argument in a new child and the current workspace.
const pinnable = new Set([...reviewTriad, 'omp', 'copilot', 'muse', 'pi'])
const fallbackHosts = new Set([...pinnable, 'grok', 'cursor'])
const fallbackKey = /^fallback\/([a-z0-9][a-z0-9.-]*)$/
const panels = ['arena runners', 'arena cross-judge pool', 'interrogate reviewers']
const parallelPanels = panels.filter(label => label !== 'arena cross-judge pool')
const labels = [
  ...panels,
  'feature, refactoring',
  'bug-fix',
  'perf-issue',
  'hillclimb',
  'judgment and prose',
  'swarm workers',
]
const efforts = ['low', 'medium', 'high', 'xhigh']
const budgets = { small: 'medium', medium: 'high', large: 'xhigh' }
const digest = /^[a-f0-9]{64}$/

const source = fileURLToPath(import.meta.url)
const version = dirname(dirname(source))
const release = basename(version)
const root = dirname(dirname(version))
const registry = join(root, '.hosts.json')
const directory = join(root, 'config')
const config = join(directory, 'pstack-models.md')

function check(ok, message) {
  if (!ok) throw new Error(message)
}

function present(path, type = 'file') {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return false
  check(type === 'dir' ? stat.isDirectory() : stat.isFile() && stat.nlink === 1, 'Unsafe path: ' + path)
  return true
}

function registration(writing = false) {
  const entryPath = process.argv[1] ? resolve(process.argv[1]) : ''
  const entryVersion = entryPath ? dirname(dirname(entryPath)) : ''
  const entryRoot = entryVersion ? dirname(dirname(entryVersion)) : ''
  check(
    basename(root) === '.parkth1026-pstack-orca' &&
      digest.test(release) &&
      source === join(root, 'releases', release, 'runtime', 'models.mjs') &&
      Boolean(entryPath) &&
      basename(entryRoot) === '.parkth1026-pstack-orca' &&
      entryPath === join(entryRoot, 'releases', release, 'runtime', 'models.mjs'),
    'Unsafe runtime path',
  )
  for (const path of [root, dirname(version), version, dirname(source)]) {
    check(present(path, 'dir'), 'Missing release directory')
  }
  check(
    [dirname(entryRoot), entryRoot, dirname(entryVersion), entryVersion, dirname(entryPath)].every((d) =>
      present(d, 'dir'),
    ) &&
      present(source) &&
      present(entryPath) &&
      !relative(realpathSync(source), realpathSync(entryPath)),
    'Unsafe runtime path',
  )
  check(present(registry), 'Missing registration')
  if (!writing) assertIdle(root)
  else check(!present(join(root, journalName)), 'Interrupted installation. Retry installation first.')
  const state = JSON.parse(readFileSync(registry, 'utf8'))
  check(
    state.owner === 'parkth1026/pstack-orca' &&
      state.release === release &&
      Array.isArray(state.hosts) &&
      state.hosts.length > 0 &&
      state.hosts.every(id => hosts.includes(id) && (!isPortable(id) ||
        state.schema === 2 && validPortableEntry(id, state.entries?.[id], root, entryRoot))),
    'Invalid registration or inactive release',
  )
  return state.hosts
}

function allowedModel(id) {
  return typeof id === 'string' && /^[\w][\w.:+-]*(\/[\w][\w.:+-]*)*$/.test(id) && !/grok|cursor|x-?ai/i.test(id)
}

function entry(value) {
  if (fallbackKey.test(value)) return value
  const parts = value.split(/\s+/)
  const [target, model, effort] = parts
  check(
    aliases.includes(target)
      ? parts.length === 1
      : (executionMode() === 'orca' ? isAgentId(target) : hosts.includes(target)) &&
          parts.length <= 3 &&
          (!model || allowedModel(model)) &&
          (!effort || efforts.includes(effort)),
    'Invalid role value',
  )
  return parts.join(' ')
}

function fallbackList(raw) {
  const choices = raw.split(',').map(value => entry(value.trim()))
  check(choices.length >= 2 && new Set(choices).size === choices.length, 'Expected distinct fallback choices')
  for (const choice of choices) {
    const [agent, model] = choice.split(' ')
    check(fallbackHosts.has(agent) && model && !['default', 'auto'].includes(model),
      'Fallback requires an explicit agent and model: ' + choice)
  }
  return choices
}

const cooldownDefaultMs = 60_000
const cooldownMaxMs = 14 * 24 * 60 * 60 * 1000
const cooldownFile = join(directory, 'fallback-cooldown.json')
const quotaPatterns = [
  /quota/i,
  /usage limit/i,
  /insufficient[_\s-]?quota/i,
  /out of (?:extra )?credits/i,
  /credit balance/i,
  /hit your limit/i,
  /exceeded your (?:current )?(?:quota|limit)/i,
]
const ratePatterns = [
  /rate[-_\s]?limit/i,
  /too many requests/i,
  /(?:^|[\s(])429(?:[\s).]|$)/,
]

function resetUntil(text, now) {
  const seconds = /retry[- ]after[:\s]+(\d+)/i.exec(text)
  const span = /resets? (?:in|after) (\d+)\s*(second|minute|hour|day)s?/i.exec(text)
  const iso = /until (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)/.exec(text)
  const unit = { second: 1000, minute: 60_000, hour: 3_600_000, day: 86_400_000 }
  let until = now + cooldownDefaultMs
  if (seconds) until = now + Number(seconds[1]) * 1000
  else if (span) until = now + Number(span[1]) * unit[span[2].toLowerCase()]
  else if (iso) until = Date.parse(iso[1])
  if (!Number.isFinite(until) || until <= now) until = now + cooldownDefaultMs
  return Math.min(until, now + cooldownMaxMs)
}

function classifyFailover(text, now) {
  const body = String(text ?? '')
  const quota = quotaPatterns.some(pattern => pattern.test(body))
  const rate = ratePatterns.some(pattern => pattern.test(body))
  if (!quota && !rate) return null
  return { kind: quota ? 'quota' : 'rate_limit', until: resetUntil(body, now) }
}

function loadCooldowns(now) {
  if (!present(cooldownFile)) return []
  let data
  try {
    data = JSON.parse(readFileSync(cooldownFile, 'utf8'))
  } catch {
    throw Error('Invalid cooldown record')
  }
  check(data?.version === 1 && Array.isArray(data.entries), 'Invalid cooldown record')
  const active = []
  for (const entry of data.entries) {
    check(typeof entry?.choice === 'string' && entry.choice && Number.isInteger(entry.until) &&
      (entry.kind === 'quota' || entry.kind === 'rate_limit'), 'Invalid cooldown record')
    if (entry.until > now) active.push({ choice: entry.choice, until: entry.until, kind: entry.kind })
  }
  return active
}

function saveCooldowns(entries) {
  if (!present(directory, 'dir')) mkdirSync(directory, { mode: 0o700 })
  const temp = join(directory, randomUUID() + '.tmp')
  writeFileSync(temp, JSON.stringify({ version: 1, entries }), { flag: 'wx', mode: 0o600 })
  try {
    renameSync(temp, cooldownFile)
  } catch (error) {
    unlinkSync(temp)
    throw error
  }
}

const judgePool = 'arena cross-judge pool'
const official = () => officialRules(dirname(root), labels, budgets)

function role(label, values, strict = true) {
  if (label === judgePool && values.length === 1 && values[0] === 'disabled') return []
  const choices = values.map(entry)
  check(panels.includes(label) || choices.length === 1, 'Invalid role list')
  if (label === 'arena runners') check(choices.length >= 2, 'Invalid runner count')
  if (label === judgePool) {
    check(!choices.some(v => activeAliases.includes(v)), 'Invalid judge')
    if (strict) check(choices.every(v => peerAliases.includes(v) || pinnable.has(v.split(' ')[0])), 'Invalid judge')
  }
  return choices
}

function fromRule(rules, catalog, label, source) {
  const raw = rules.fields[label][source]
  check(raw, 'Missing or invalid field')
  if (label === 'budget') return raw
  if (label === judgePool && raw.trim() === 'disabled') return []
  const values = raw.split(',').map(v => mapModel(source, v.trim(), catalog))
  return role(label, values)
}

function parse(data, shared, strict = true) {
  const markdown = new TextDecoder('utf-8', { fatal: true }).decode(data)
  const roles = {}
  const fallbacks = Object.create(null)
  const sources = {}
  const broken = {}
  const warnings = []
  function linked(label, source) {
    check(shared && ['cursor', 'claude'].includes(source), 'Invalid reference')
    sources[label] = source
    try {
      return fromRule(shared.rules, shared.catalog, label, source)
    } catch (error) {
      broken[label] = true
      warnings.push(source + ' ' + label + ': ' + error.message + '. Run setup-pstack.')
      return label === 'budget' ? 'unavailable' : []
    }
  }
  let budget, defaults
  for (const line of markdown.split(/\r?\n/).map((s) => s.trim())) {
    if (!line) continue
    if (line.startsWith('#')) {
      if (/^#\s*defaults\b/i.test(line)) {
        check(!defaults && line === '# defaults: 3', 'Invalid defaults')
        defaults = true
      } else if (/^#\s*budget\b/i.test(line)) {
        const label = line.split(' ')[2]
        if (line.startsWith('# budget: @')) {
          check(!budget, 'Invalid budget')
          budget = linked('budget', line.slice(11))
          continue
        }
        check(
          !budget && Object.hasOwn(budgets, label) && line === '# budget: ' + label + ' (' + budgets[label] + ')',
          'Invalid budget',
        )
        budget = label
      }
      continue
    }
    const split = line.indexOf(':')
    const label = line.slice(0, split)
    const raw = line.slice(split + 1).trim()
    const name = fallbackKey.exec(label)?.[1]
    if (name && split > 0) {
      check(!fallbacks[name], 'Duplicate fallback: ' + name)
      fallbacks[name] = fallbackList(raw)
      continue
    }
    check(split > 0 && labels.includes(label) && !roles[label], 'Invalid or duplicate role')
    roles[label] = raw.startsWith('@')
      ? linked(label, raw.slice(1))
      : role(label, raw.split(',').map(value => value.trim()), strict)
  }
  check(defaults && budget && labels.every((label) => roles[label]), 'Invalid or incomplete settings')
  for (const [label, choices] of Object.entries(roles)) {
    for (const choice of choices) {
      const name = fallbackKey.exec(choice)?.[1]
      if (name) check(label !== judgePool && fallbacks[name], 'Invalid or unknown fallback: ' + choice)
    }
  }
  const hash = createHash('sha256').update(data)
  const settings = { markdown, budget, roles }
  if (Object.keys(fallbacks).length) settings.fallbacks = fallbacks
  if (Object.keys(sources).length) {
    hash.update(JSON.stringify([budget, roles]))
    Object.assign(settings, { sources, broken, warnings })
  }
  return { sha256: hash.digest('hex'), ...settings }
}

function read() {
  if (!present(directory, 'dir') || !present(config)) return { sha256: 'missing', markdown: null }
  const data = readFileSync(config)
  if (!data.includes('@cursor') && !data.includes('@claude')) return parse(data, undefined, false)
  return parse(data, { rules: official(), catalog: discovery(registration(true)) }, false)
}

function write(expected, data, registered, shared) {
  const next = parse(data, shared)
  const unlock = acquireLock(root)
  const temp = join(directory, randomUUID() + '.tmp')
  try {
    const current = registration(true)
    if (registered) check(current.join() === registered.join(), 'Registration changed. Preview again.')
    if (!present(directory, 'dir')) mkdirSync(directory, { mode: 0o700 })
    writeFileSync(temp, data, { flag: 'wx', mode: 0o600 })
    try {
      if (shared) check(official().revision === shared.rules.revision, 'Configuration changed. Preview again.')
      check(read().sha256 === expected, 'Configuration changed. Read again.')
      renameSync(temp, config)
    } catch (error) {
      unlinkSync(temp)
      throw error
    }
    return next
  } finally {
    unlock()
  }
}

function discovery(registered, actual) {
  const installed = installedAgents()
  const targets = executionMode(actual) === 'orca' ? installed : hosts.filter(id => registered.includes(id) && installed.includes(id))
  if (isPortable(actual)) check(executionMode(actual) === 'orca' && targets.includes(actual), 'Host unavailable in Orca: ' + actual)
  const cache = new Map()
  const failures = new Map()
  function candidates(agent, explicitFallback = false) {
    check(targets.includes(agent), 'Host unavailable in Orca: ' + agent)
    if (!pinnable.has(agent) && !explicitFallback) return []
    if (!cache.has(agent)) {
      try {
        const catalog = queryOrca('models', '--agent', agent)
        check(catalog?.agent === agent && Array.isArray(catalog.models) &&
          catalog.models.every(m => typeof m?.id === 'string' &&
            (m.efforts == null || Array.isArray(m.efforts) && m.efforts.every(e => typeof e?.value === 'string'))),
          'Invalid model catalog')
        check(catalog.models.length, 'Empty model catalog')
        cache.set(agent, catalog.models)
      } catch (error) {
        failures.set(agent, agent + ': ' + error.message)
        cache.set(agent, [])
      }
    }
    return cache.get(agent)
  }
  function models(agent, explicitFallback = false) {
    const result = candidates(agent, explicitFallback)
    check(!failures.has(agent), failures.get(agent))
    return result
  }
  function healthyAgents() {
    const agents = []
    for (const agent of targets) {
      if (!pinnable.has(agent)) {
        if (!['grok', 'cursor'].includes(agent) || actual === agent) agents.push(agent)
        continue
      }
      const list = candidates(agent)
      if (!list.length) continue
      if (list.some(m => allowedModel(m.id)) && list.every(m => !m.isDefault || allowedModel(m.id)))
        agents.push(agent)
    }
    return agents
  }
  function resolvePeer(slot, forJudge = false) {
    const index = peerAliases.indexOf(slot)
    const available = forJudge ? healthyAgents().filter(id => pinnable.has(id)) : healthyAgents()
    if (!available.length) {
      check(!forJudge, slot + ': No cross-host judge available')
      return actual ?? targets[0] ?? 'codex'
    }
    const triadPeers = reviewTriad.filter(id => id !== actual && available.includes(id))
    const extraPeers = available.filter(id => id !== actual && !reviewTriad.includes(id))
    if (forJudge) {
      const peers = [...triadPeers, ...extraPeers]
      check(peers.length > 0, slot + ': No cross-host judge available')
      return peers[index] ?? peers[0]
    }
    const selfFallback = available.filter(id => id === actual)
    const ordered = [...triadPeers, ...extraPeers, ...selfFallback]
    return ordered[index] ?? ordered[0]
  }
  function resolveAgent(target, forJudge = false) {
    if (target === 'current-cli') return actual
    if (peerAliases.includes(target)) return resolvePeer(target, forJudge)
    if (selfAliases.includes(target)) {
      if (targets.includes(actual)) return actual
      return healthyAgents()[0] ?? actual
    }
    return target
  }
  function resolveChoice(choice, label = null, explicitFallback = false) {
    const [target, model = null, effort = null] = choice.split(' ')
    const isJudge = label === judgePool
    if (isJudge) check(!activeAliases.includes(target), choice + ': Invalid judge')
    const agent = resolveAgent(target, isJudge)
    if (!pinnable.has(agent) && !explicitFallback) {
      check(!isJudge, choice + ': Only catalog-backed hosts can judge')
      check(targets.includes(agent), 'Host unavailable in Orca: ' + agent)
      check(!model, agent + ': Only the host default is supported')
      return { agent, model: null, effort: null }
    }
    const list = models(agent, explicitFallback)
    if (!model) {
      check(
        list.some(m => allowedModel(m.id)) && list.every(m => !m.isDefault || allowedModel(m.id)),
        choice + ': Model unavailable or invalid default',
      )
      return isJudge
        ? { agent, model: null, effort: null, judge: classifyJudge(choice, agent, list) }
        : { agent, model: null, effort: null }
    }
    const matches = list.filter(m => m.id === model)
    check(matches.length === 1 && allowedModel(matches[0].id), choice + ': Model unavailable or invalid default')
    const judge = isJudge ? classifyJudge(choice, agent, list, matches[0]) : undefined
    if (effort) check(matches[0].efforts?.some(e => e.value === effort), choice + ': Unsupported effort')
    return isJudge
      ? { agent, model: matches[0].id, effort, judge }
      : { agent, model: matches[0].id, effort }
  }
  function resolveFallback(name, settings) {
    check(executionMode(actual) === 'orca', 'Fallback requires Orca')
    const list = settings.fallbacks?.[name]
    check(Array.isArray(list), 'Unknown fallback: ' + name)
    const skipped = []
    const cooled = new Map(loadCooldowns(Date.now()).map(item => [item.choice, item]))
    for (const choice of list) {
      const cool = cooled.get(choice)
      if (cool) {
        skipped.push({
          choice,
          reason: 'Cooling down until ' + new Date(cool.until).toISOString() + ' (' + cool.kind + ')',
        })
        continue
      }
      try {
        const selected = resolveChoice(choice, null, true)
        return { ...selected, fallback: { name, skipped, choice } }
      } catch (error) {
        skipped.push({ choice, reason: error.message })
      }
    }
    throw Error('No available route for ' + name + ': ' + skipped.map(s => s.choice + ' (' + s.reason + ')').join(', '))
  }
  return { targets, models, candidates, healthyAgents, resolveChoice, resolveFallback, failures }
}

function runnerReplacements(catalog, settings, actual) {
  const runners = settings.roles['arena runners']
  if (executionMode(actual) !== 'orca' || settings.sources?.['arena runners'] ||
      runners.length !== 2 || !runners.every(isAgentId)) return {}
  const missing = [...new Set(runners.filter(id => !catalog.targets.includes(id)))]
  if (!missing.length) return {}
  const spare = catalog.healthyAgents().filter(id => !runners.includes(id))
  return Object.fromEntries(missing.slice(0, spare.length).map((id, i) => [id, spare[i]]))
}

function route(registered, actual, label, settings, target, model = null, effort = null, parent = null) {
  const choice = [target, model, effort].filter(v => v !== null).join(' ')
  if (label === '--fallback') {
    check(fallbackKey.test(choice), 'Invalid fallback name')
  } else if (label) {
    check(settings.roles[label]?.includes(choice), 'Route not configured for ' + label)
  } else {
    check(isAgentId(target), 'Invalid named host: ' + target)
    if (executionMode(actual) !== 'orca') {
      check(hosts.includes(target), 'Invalid named host: ' + target)
      check(!['grok', 'cursor'].includes(target) || actual === target, 'Disallowed target host: ' + target)
    }
  }
  const catalog = discovery(registered, actual)
  const name = fallbackKey.exec(choice)?.[1]
  const replacements = label === 'arena runners' ? runnerReplacements(catalog, settings, actual) : {}
  const replace = Object.hasOwn(replacements, choice)
  let result
  if (parent) {
    check(selfAliases.includes(choice) && parent.agent === actual && pinnable.has(actual) &&
      allowedModel(parent.model), 'Expected a supported parent host and exact model')
    result = catalog.resolveChoice(actual + ' ' + parent.model, label)
  } else {
    result = name ? catalog.resolveFallback(name, settings)
      : catalog.resolveChoice(replace ? replacements[choice] : choice, label)
  }
  if (replace) result.skipped = choice
  const current = registration()
  check(current.includes(actual) && (executionMode(actual) === 'orca' || current.includes(result.agent)) &&
    read().sha256 === settings.sha256, 'Configuration changed')
  return { ...result, release, sha256: settings.sha256 }
}

const legacyRecommendedJudges = Object.freeze({
  codex: 'gpt-6.3-astra',
  claude: 'claude-sonnet-5-5',
  antigravity: 'gemini-4-neon',
  omp: 'deepseek/deepseek-flash',
})

function singleCatalogVendor(list, agent) {
  if (!list.length) return null
  const vendors = new Set(list.map(m => vendor(m.id, agent, m.resolvedModel)))
  return vendors.size === 1 && !vendors.has(null) ? [...vendors][0] : null
}

function classifyJudge(choice, agent, list, pinnedModel = null) {
  if (pinnedModel) {
    const resolved = vendor(pinnedModel.id, agent, pinnedModel.resolvedModel)
    check(Boolean(resolved), choice + ': Unknown judge vendor')
    return { kind: 'static', vendor: resolved }
  }
  const resolved = singleCatalogVendor(list, agent)
  return resolved ? { kind: 'static', vendor: resolved } : { kind: 'dynamic', vendor: null }
}

function vendor(id, agent = null, resolvedModel = null) {
  const effective = resolvedModel || id
  if (!effective) return null
  const name = effective.split('/').at(-1)
  if (/^gpt-|^o[134](?:-|$)/.test(name)) return 'OpenAI'
  if (/^claude-/.test(name) || (agent === 'claude' && /^(?:opus|sonnet|haiku|fable)$/.test(name))) return 'Anthropic'
  if (/^gemini-/.test(name)) return 'Google'
  if (/^deepseek-/.test(name)) return 'DeepSeek'
  if (/^glm-/.test(name)) return 'Zhipu'
  if (/^kimi-/.test(name)) return 'Moonshot'
  if (/^qwen/.test(name)) return 'Alibaba'
  if (/^minimax/.test(name)) return 'MiniMax'
  return null
}

function level(model, ceiling) {
  if (!model.efforts?.length) return null
  return efforts.slice(0, efforts.indexOf(ceiling) + 1).findLast(v => model.efforts.some(e => e.value === v))
}

function passthroughFor(catalog) {
  return catalog.healthyAgents()
}

function optionsFor(catalog, core, parallel) {
  const options = []
  for (const agent of catalog.targets) {
    const list = catalog.candidates(agent)
    const matches = list.filter(m => m.isDefault === true)
    if (matches.length !== 1 || !allowedModel(matches[0].id) ||
        list.filter(m => m.id === matches[0].id).length !== 1) continue
    const model = matches[0]
    const primary = level(model, core)
    const worker = level(model, parallel)
    if (primary === undefined) continue
    const base = agent + ' ' + model.id
    const coreChoice = primary ? base + ' ' + primary : base
    const parallelChoice = worker ? base + ' ' + worker : (worker === null ? base : null)
    options.push({
      agent, vendor: vendor(model.id, agent, model.resolvedModel),
      core: coreChoice,
      parallel: parallelChoice,
    })
  }
  return { options }
}

function recommend(catalog) {
  const agents = passthroughFor(catalog)
  check(
    agents.length,
    ['No supported model or host available. Check installation or choose custom.',
      ...catalog.failures.values()].join(' '),
  )
  const ordinary = executionMode() === 'orca' ? 'current-cli' : 'inherit-parent'
  const primary = agents[0]
  const runners = agents.length >= 2 ? agents.slice(0, 2) : [primary, primary]
  const reviewers = agents.length >= 2 ? ['peer-1', 'peer-2'] : [primary]
  const judgeHosts = agents.filter(id => pinnable.has(id))
  const judges = judgeHosts.length >= 2 ? ['peer-1', 'peer-2'] : judgeHosts
  return {
    'feature, refactoring': [ordinary],
    'bug-fix': [ordinary],
    'perf-issue': [ordinary],
    hillclimb: [ordinary],
    'judgment and prose': [ordinary],
    'arena runners': runners,
    'arena cross-judge pool': judges,
    'swarm workers': [ordinary],
    'interrogate reviewers': reviewers,
  }
}

function scaleChoice(catalog, label, choice, core, parallel) {
  const [agent, id, effort] = choice.split(' ')
  if (!effort) return choice
  const ceiling = ['swarm workers', 'arena runners', 'interrogate reviewers'].includes(label) ? parallel : core
  const model = catalog.models(agent).find(m => m.id === id)
  check(model, choice + ': Model unavailable')
  const next = level(model, ceiling)
  check(next, choice + ': No supported effort for this budget')
  return agent + ' ' + id + ' ' + next
}

function proposal(catalog, current, mode, customText) {
  if (mode === 'custom') {
    const parsed = parse(customText == null ? readFileSync(0) : Buffer.from(customText), undefined, true)
    for (const choice of parsed.roles[judgePool]) catalog.resolveChoice(choice, judgePool)
    return parsed
  }
  const budget = mode ?? current.budget ?? 'medium'
  check(Object.hasOwn(budgets, budget), 'Invalid budget')
  if (budget === current.budget) return current
  const core = budgets[budget]
  const parallel = efforts[efforts.indexOf(core) - 1]
  if (!current.roles) {
    const roles = recommend(catalog)
    const lines = Object.entries(roles).map(([label, choices]) => label + ': ' + (choices.join(', ') || 'disabled'))
    return parse(Buffer.from(['# defaults: 3', '# budget: ' + budget + ' (' + core + ')', ...lines, ''].join('\n')), undefined, true)
  }
  const text = current.markdown.replace(/[^\r\n]+/g, line => {
    if (line.trim().startsWith('# budget:')) return '# budget: ' + budget + ' (' + core + ')'
    if (!line.trim() || line.trim().startsWith('#')) return line
    const label = line.slice(0, line.indexOf(':')).trim()
    if (fallbackKey.test(label)) return line
    const values = current.roles[label].map(choice => scaleChoice(catalog, label, choice, core, parallel))
    return label + ': ' + (values.join(', ') || 'disabled')
  })
  return parse(Buffer.from(text), undefined, false)
}

function plan(shared, current, mode, customText) {
  const { rules, catalog } = shared
  const warnings = [...rules.warnings]
  const differences = []
  const conflicts = []
  const sources = {}
  const refs = {}
  const preferredSource = ['cursor', 'claude'].includes(mode) ? mode : null
  const custom = mode === 'custom'
  const budget = preferredSource || custom ? undefined : mode
  if (budget) check(Object.hasOwn(budgets, budget), 'Invalid budget')
  const repair = !!current.warnings?.length
  for (const [label, values] of Object.entries(rules.fields)) {
    const existing = label === 'budget' ? current.budget : current.roles?.[label]
    const linked = current.sources?.[label]
    if (existing && !linked) {
      sources[label] = 'orca'
      if (Object.values(values).some(raw => raw !== (label === 'budget' ? existing : existing.join(', '))))
        differences.push(label)
      continue
    }
    if (!current.roles && executionMode() === 'orca' && label !== 'budget' && !panels.includes(label) &&
        !values[preferredSource]) {
      if (Object.keys(values).length) differences.push(label)
      continue
    }
    if (!linked && !preferredSource && !custom && new Set(Object.values(values)).size > 1) {
      conflicts.push(label)
      continue
    }
    const source = linked || (values[preferredSource] ? preferredSource : Object.keys(values)[0])
    if (!source) continue
    try {
      const value = fromRule(rules, catalog, label, source)
      if (label !== 'budget') {
        for (const choice of value) catalog.resolveChoice(choice, label)
      }
      if (label === 'budget' && budget && value !== budget) continue
      refs[label] = { source, value }
      sources[label] = source
    } catch (error) {
      warnings.push(source + ' ' + label + ': ' + (values[source] ?? 'missing') + ' (' + error.message + '). Review replacement.')
    }
  }
  if (conflicts.length) return { state: 'choose-source', conflicts, choices: Object.fromEntries(
    conflicts.map(label => [label, rules.fields[label]])), warnings }
  const selected = budget ?? refs.budget?.value ?? (current.budget === 'unavailable' ? 'medium' : current.budget)
  const base = custom ? proposal(catalog, current, 'custom', customText)
    : proposal(catalog, repair ? {} : current, selected)
  const info = { sources, differences, warnings }
  if (base === current && !repair) return { ...info, next: current }
  const lines = ['# defaults: 3']
  const nextCore = budgets[base.budget]
  const nextParallel = efforts[efforts.indexOf(nextCore) - 1]
  for (const label of ['budget', ...labels]) {
    const ref = refs[label]
    const isBudget = label === 'budget'
    let value = isBudget ? base.budget : base.roles[label]
    const changing = custom || (current.roles && budget && budget !== current.budget)
    if (repair && !custom) {
      if (isBudget) {
        if (sources.budget === 'orca' && !budget) value = current.budget
      } else if (!current.broken?.[label] && Array.isArray(current.roles[label])) {
        value = changing
          ? current.roles[label].map(choice => scaleChoice(catalog, label, choice, nextCore, nextParallel))
          : current.roles[label]
      }
    }
    if (ref && (!changing || JSON.stringify(ref.value) === JSON.stringify(value))) {
      lines.push((isBudget ? '# ' : '') + label + ': @' + ref.source)
    } else {
      sources[label] = custom || sources[label] === 'orca' ? 'orca' : 'recommendation'
      lines.push(isBudget ? '# budget: ' + value + ' (' + budgets[value] + ')'
        : label + ': ' + (value.join(', ') || 'disabled'))
    }
  }
  for (const [name, list] of Object.entries((repair && !custom ? current : base).fallbacks ?? {}))
    lines.push('fallback/' + name + ': ' + list.join(', '))
  const next = !Object.keys(refs).length && !repair ? base : parse(Buffer.from(lines.join('\n') + '\n'), shared, !current.roles || custom)
  return { ...info, next }
}

function inspectSeats(catalog, next, recheck, actual) {
  const resolved = new Map()
  const judgeResolved = new Map()
  const unavailable = []
  let passthrough, pinned
  for (const [label, choices] of Object.entries(next.roles)) {
    const isJudge = label === judgePool
    const store = isJudge ? judgeResolved : resolved
    for (const [index, choice] of choices.entries()) {
      if (store.has(choice)) continue
      try {
        const name = fallbackKey.exec(choice)?.[1]
        const route = name ? catalog.resolveFallback(name, next) : catalog.resolveChoice(choice, label)
        store.set(choice, route)
      } catch (error) {
        if (!recheck) throw error
        const core = budgets[next.budget]
        passthrough ??= passthroughFor(catalog)
        pinned ??= optionsFor(catalog, core, efforts[efforts.indexOf(core) - 1]).options
        const parallel = parallelPanels.includes(label) || label === 'swarm workers'
        const judgePassthrough = passthrough.filter(id => pinnable.has(id))
        const judgePeers = judgePassthrough.some(id => id !== actual) ? peerAliases : []
        const candidates = isJudge
          ? [...judgePeers, ...judgePassthrough, ...pinned.filter(o => o.vendor).map(o => o.core)]
          : [...passthrough, ...pinned.map(o => parallel ? o.parallel : o.core).filter(Boolean)]
        const alternatives = [...new Set(candidates)].filter(c => !choices.includes(c))
        unavailable.push({ label, seat: index + 1, choice, reason: error.message, alternatives })
      }
    }
  }
  return { resolved, judgeResolved, unavailable }
}

function collectRoutes(resolved, judgeResolved) {
  const seen = new Set()
  const routes = []
  for (const { agent, model, effort } of [...resolved.values(), ...judgeResolved.values()]) {
    const key = `${agent}\0${model ?? ''}\0${effort ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    routes.push({ agent, model, effort })
  }
  return routes
}

function isLegacyPinnedJudgePool(choices) {
  return choices.length > 0 && choices.every(choice => {
    const [agent, model] = choice.split(' ')
    return Boolean(model) && legacyRecommendedJudges[agent] === model
  })
}

function setup(registered, actual, mode, flag, confirm, customText) {
  check(flag === undefined || (flag === '--confirm' && digest.test(confirm)), 'Invalid confirmation')
  const current = read()
  const catalog = discovery(registered, actual)
  const shared = { catalog, rules: official() }
  const proposed = plan(shared, current, mode, customText)
  if (proposed.conflicts) {
    check(!confirm, 'Proposal changed. Preview again.')
    return proposed
  }
  const { next, sources, differences, warnings } = proposed
  check(!next.warnings?.length, 'Shared roles changed. Preview again.')
  const replacements = runnerReplacements(catalog, next, actual)
  const roles = { ...next.roles }
  roles['arena runners'] = roles['arena runners'].map(id => Object.hasOwn(replacements, id) ? replacements[id] : id)
  for (const [id, other] of Object.entries(replacements))
    warnings.push(`Arena skipped ${id} absent from Orca and selected ${other} for this run. Saved preferences remain unchanged.`)
  const choices = Object.values(roles).flat()
  const recheck = mode !== 'custom' && next === current && !confirm
  const { resolved, judgeResolved, unavailable } = inspectSeats(catalog, { ...next, roles }, recheck, actual)
  const fallbackRoutes = Object.create(null)
  for (const name of Object.keys(next.fallbacks ?? {})) {
    const key = 'fallback/' + name
    if (unavailable.some(u => u.choice === key)) continue
    try {
      const route = resolved.get(key) ?? catalog.resolveFallback(name, next)
      fallbackRoutes[name] = route
      for (const { choice, reason } of route.fallback.skipped)
        warnings.push(`${key} skipped ${choice} (${reason}). Selected ${route.agent} ${route.model}.`)
    } catch (error) {
      if (!recheck) throw error
      warnings.push(error.message)
    }
  }
  for (const failure of catalog.failures.values())
    warnings.push(failure + '. Check the provider connection and retry setup.')
  const routes = collectRoutes(resolved, judgeResolved)
  const staticVendors = new Set(
    next.roles[judgePool]
      .map(c => judgeResolved.get(c)?.judge)
      .filter(j => j?.kind === 'static' && j.vendor)
      .map(j => j.vendor),
  )
  const actualStaticVendor = pinnable.has(actual) && catalog.targets.includes(actual) && !catalog.failures.has(actual)
    ? singleCatalogVendor(catalog.candidates(actual), actual)
    : null
  const arenaReady = actualStaticVendor
    ? [...staticVendors].some(v => v !== actualStaticVendor)
    : staticVendors.size >= 2
  const strictInheritance = executionMode(actual) === 'orca' && choices.some(v => selfAliases.includes(v))
  if (strictInheritance) {
    const reason = !catalog.targets.includes(actual) ? 'is not installed' :
      !pinnable.has(actual) ? 'cannot pin a model' : null
    warnings.push(reason
      ? `${actual} ${reason}. Inherited worker plans stop. Select a bare host explicitly to use its default.`
      : 'Orca worker plans require the exact parent model for auto and inherit-parent. Route previews do not pin it.')
  } else if (choices.some(v => selfAliases.includes(v)) && actual && !catalog.targets.includes(actual)) {
    const fallback = passthroughFor(catalog)[0]
    if (fallback) warnings.push(`${actual} is not installed on the execution host; auto and inherit-parent fall back to ${fallback}.`)
  }
  const defaultsOnly = catalog.targets.filter(agent => !fallbackHosts.has(agent))
  if (defaultsOnly.length) warnings.push('Agent defaults only (no model pins or judging): ' + defaultsOnly.join(', '))
  if (!arenaReady)
    warnings.push('Check Arena before fan-out. A judge must have a known vendor different from the parent.')
  const legacyPinned = sources[judgePool] === 'orca' && isLegacyPinnedJudgePool(next.roles[judgePool]) ? [judgePool] : []
  if (legacyPinned.length)
    warnings.push(`arena cross-judge pool pins legacy recommended models (${next.roles[judgePool].join(', ')}) that override Orca Settings > Agents. Choose Customize to switch to peer-1, peer-2 host defaults.`)
  if (routes.some(r => !r.model || !r.effort))
    warnings.push('current-cli, bare hosts and peer aliases use the host defaults configured in Orca Settings > Agents (or the agent CLI).')
  for (const label of parallelPanels) {
    const grouped = new Map()
    for (const choice of roles[label]) {
      const route = resolved.get(choice)
      if (!route) continue
      const key = strictInheritance && selfAliases.includes(choice) ? actual + ' (parent model)' :
        route.model ? route.agent + ' ' + route.model : route.agent + ' (host default)'
      grouped.set(key, (grouped.get(key) ?? 0) + 1)
    }
    for (const [model, count] of grouped) if (count > 1)
      warnings.push(`${label}: ${count} parallel seats use ${model}. Choose Customize to use different models.`)
  }
  const budgetAffects = choices.filter(c => !aliases.includes(c) && c.split(' ').length === 3).length
  const expected = current.sha256
  check(registration().join() === registered.join() && read().sha256 === expected, 'Configuration changed. Preview again.')
  const summary = {
    release, actual, targets: catalog.targets, expected, sha256: next.sha256, budget: next.budget, budgetAffects,
    roles: next.roles, seats: choices.length, routes, sources, differences, legacyPinned, warnings, mode: mode ?? next.budget,
    ...(Object.keys(replacements).length && { runnerReplacements: replacements }),
    ...(next.fallbacks && { fallbacks: next.fallbacks, fallbackRoutes }),
  }
  if (unavailable.length) return { ...summary, state: 'needs-attention', unavailable }
  const token = createHash('sha256').update(JSON.stringify([release, actual, registered, expected, next.sha256, routes, replacements, fallbackRoutes, shared.rules.revision])).digest('hex')
  if (confirm) check(confirm === token, 'Proposal changed. Preview again.')
  if (expected === next.sha256) return { ...summary, state: 'unchanged' }
  if (!confirm) return { ...summary, state: 'preview', confirm: token }
  write(expected, Buffer.from(next.markdown), registered, shared)
  registration()
  check(read().sha256 === next.sha256, 'Readback changed. Check configuration.')
  return { ...summary, state: 'saved' }
}

function fallbackLine(line) {
  const label = line.trim().slice(0, line.indexOf(':')).trim()
  return fallbackKey.test(label)
}

function withFallbacks(markdown, lists) {
  check(Array.isArray(lists), 'Invalid fallback lists')
  const names = new Set()
  const next = []
  for (const list of lists) {
    check(list && typeof list.name === 'string' && fallbackKey.test('fallback/' + list.name), 'Invalid fallback name')
    check(!names.has(list.name), 'Duplicate fallback: ' + list.name)
    names.add(list.name)
    check(Array.isArray(list.order) && list.order.length >= 2 &&
      list.order.every(choice => typeof choice === 'string' && choice && !choice.includes(',')),
      'Expected distinct fallback choices')
    next.push('fallback/' + list.name + ': ' + list.order.join(', '))
  }
  const rawLines = markdown.split(/\r?\n/)
  const existing = rawLines.map(line => line.trim()).filter(fallbackLine)
  if (existing.length === next.length && existing.every((line, index) => line === next[index])) return markdown
  const kept = rawLines.filter(line => !fallbackLine(line))
  while (kept.length && kept.at(-1) === '') kept.pop()
  return [...kept, ...next, ''].join('\n')
}

function fallbackSummary(preview) {
  const lines = []
  for (const [name, route] of Object.entries(preview.fallbackRoutes ?? {})) {
    lines.push(name + ' -> ' + [route.agent, route.model, route.effort].filter(Boolean).join(' '))
    for (const skip of route.fallback?.skipped ?? []) lines.push('skip ' + skip.choice + ': ' + skip.reason)
  }
  if (!lines.length) lines.push('No fallback list remains.')
  return lines.join('\n')
}

function fallbackBoard(registered, actual) {
  const settings = read()
  check(settings.markdown, 'Run setup-pstack before editing fallback lists')
  const catalog = discovery(registered, actual)
  const lists = []
  for (const [name, order] of Object.entries(settings.fallbacks ?? {})) {
    let selected = null
    let skipped = []
    let error = ''
    try {
      const route = catalog.resolveFallback(name, settings)
      selected = route.fallback.choice
      skipped = route.fallback.skipped
    } catch (failure) {
      error = failure.message
    }
    const reasons = new Map(skipped.map(item => [item.choice, item.reason]))
    lists.push({
      name, order, selected, error,
      rows: order.map(choice => ({
        choice,
        state: choice === selected ? 'selected' : reasons.has(choice) ? 'skipped' : 'waiting',
        reason: reasons.get(choice) ?? '',
      })),
    })
  }
  const seen = new Set()
  const options = []
  for (const agent of [...fallbackHosts].filter(id => catalog.targets.includes(id))) {
    let catalogModels
    try {
      catalogModels = catalog.models(agent, true)
    } catch {
      continue
    }
    for (const model of catalogModels) {
      if (!allowedModel(model.id)) continue
      const levels = (model.efforts ?? []).map(item => item.value).filter(value => efforts.includes(value))
      for (const effort of levels.length ? [null, ...levels] : [null]) {
        const choice = [agent, model.id, effort].filter(Boolean).join(' ')
        if (seen.has(choice)) continue
        seen.add(choice)
        options.push({ value: choice, label: choice })
      }
    }
  }
  return { lists, options }
}

function previewFallbacks(registered, actual, lists) {
  const current = read()
  check(current.markdown, 'Run setup-pstack before editing fallback lists')
  const markdown = withFallbacks(current.markdown, lists)
  const preview = setup(registered, actual, 'custom', undefined, undefined, markdown)
  return { ...preview, markdown, summary: fallbackSummary(preview) }
}

function readReport(message) {
  try {
    return JSON.parse(readFileSync(0, 'utf8'))
  } catch {
    throw Error(message)
  }
}

function failover(registered, actual, name, payload) {
  check(executionMode(actual) === 'orca', 'Fallback requires Orca')
  let body
  try {
    body = JSON.parse(payload)
  } catch {
    throw Error('Invalid failover report')
  }
  check(typeof body?.choice === 'string' && body.choice && typeof body?.error === 'string', 'Invalid failover report')
  const settings = read()
  check(settings.roles, 'Run setup-pstack before dispatch')
  const list = settings.fallbacks?.[name]
  check(Array.isArray(list), 'Unknown fallback: ' + name)
  check(list.includes(body.choice), 'Choice is not in fallback ' + name)
  const now = Date.now()
  const classified = classifyFailover(body.error, now)
  check(classified, 'Not a quota failure')
  const entries = loadCooldowns(now).filter(item => item.choice !== body.choice)
  entries.push({ choice: body.choice, until: classified.until, kind: classified.kind })
  saveCooldowns(entries)
  const selected = route(registered, actual, '--fallback', settings, 'fallback/' + name)
  selected.fallback.cooled = {
    choice: body.choice,
    until: new Date(classified.until).toISOString(),
    kind: classified.kind,
  }
  return selected
}

const usage = 'Usage: read | plan-worker <actual> | start-worker <actual> | inspect-worker <actual> | verify-worker <actual> (worker JSON on stdin) | setup <actual> [small|medium|large|cursor|claude|custom] [--confirm <token>] | write --expected <sha256|missing> | route <actual> (--role <label> <target> [model [effort]] | --named <agent> | --fallback <name>) | failover <actual> --fallback <name> | fallback-board <actual> | fallback-preview <actual>'

function main(command, ...args) {
  const registered = registration()
  const [agent] = args
  const mode = executionMode(agent)
  if (['plan-worker', 'verify-worker', 'start-worker', 'inspect-worker'].includes(command)) {
    check(args.length === 1 && mode === 'orca' && registered.includes(agent), 'Expected registered Orca coordinator')
    const input = readReport('Expected worker JSON on stdin')
    const settings = read()
    check(settings.roles, 'Run setup-pstack before dispatch')
    const request = command === 'plan-worker' ? input : input?.request
    const plan = workerPlan(request, {
      agent, version, release, settings,
      resolve: (label, choice, parent) => {
        const [target, model, effort] = choice.split(' ')
        return route(registered, agent, label, settings, target, model, effort, parent)
      },
    })
    if (command === 'plan-worker') return plan
    if (command === 'verify-worker') return verifyWorker(plan, input)
    registration()
    check(read().sha256 === settings.sha256, 'Worker configuration changed')
    return dispatchWorker(command, plan, input)
  }
  if (['setup', 'route', 'failover', 'fallback-board', 'fallback-preview'].includes(command))
    check(registered.includes(agent), 'Source host unavailable (not registered): ' + agent)
  if (['setup', 'route'].includes(command) && mode.endsWith('-native')) {
    const native = { mode, agent, model: null, effort: null, policy: 'inherit-parent', release }
    if (command === 'setup' && args.length === 1) return { ...native, state: 'native' }
    if (command === 'route' && args.length === 2 && args[1] === native.policy) return native
    throw Error(`Standalone ${nativeHosts[agent]} inherits its session model. Use route ${agent} inherit-parent. Open an Orca session for configured budgets or cross-host routes.`)
  }
  if (command === 'read' && !args.length) return read()
  if (
    command === 'write' &&
    args.length === 2 &&
    args[0] === '--expected' &&
    (args[1] === 'missing' || digest.test(args[1]))
  )
    return write(args[1], readFileSync(0))
  if (command === 'setup' && [1, 2, 4].includes(args.length)) return setup(registered, ...args)
  if (command === 'fallback-board' && args.length === 1) return fallbackBoard(registered, agent)
  if (command === 'fallback-preview' && args.length === 1) {
    const report = readReport('Invalid fallback lists')
    return previewFallbacks(registered, agent, report?.lists)
  }
  if (command === 'failover' && args.length === 3 && args[1] === '--fallback' && args[2] && !/\s/.test(args[2]))
    return failover(registered, agent, args[2], readFileSync(0, 'utf8'))
  if (command === 'route' && args.length >= 2 && agent && !/\s/.test(agent)) {
    const settings = read()
    check(settings.roles, 'Run setup-pstack before dispatch')
    if (args[1] === '--fallback' && args.length === 3)
      return route(registered, agent, '--fallback', settings, 'fallback/' + args[2])
    if (args[1] === '--named' && args.length === 3 && args[2] && !/\s/.test(args[2]))
      return route(registered, agent, null, settings, args[2])
    if (args[1] === '--role') {
      const label = args[2]
      check(labels.includes(label), 'Invalid role')
      const rest = args.slice(3)
      if (rest.length >= 1 && rest.length <= 3 && rest.every(v => v && !/\s/.test(v)))
        return route(registered, agent, label, settings, ...rest)
    }
    if (args.every(v => v && !/\s/.test(v)))
      throw new Error('Role required: pass --role <label> or --named <agent>. ' + usage)
  }
  throw new Error(usage)
}

try {
  const result = main(...process.argv.slice(2))
  if (process.argv[2] !== 'write' && result.state !== 'saved') registration()
  console.log(JSON.stringify(result))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
