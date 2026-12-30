import { quickStartIndex } from './catalog.mjs'
import { MAX_COMMAND, blanksLeft, cleanFill, commandParts, composeCommand } from './command.mjs'
import { $, esc, findKey, icon, keepVisible, paint, selectContents } from './dom.mjs'
import { cardHtml, kindsHtml, listHtml, noteHtml, prefixHtml } from './quick-view.mjs'
import {
  FIRST_CLASS, PRESET_AGENTS, ROLES, addReviewerSlot, addSeat, addSlotBackup, allSeatsOf, evaluatePreset, isSlotRole, moveSeatUp, moveSlotSeatUp, removeSeat, removeSlotSeat, replaceSeat, replaceSlotSeat, reviewerSlotsOf, seatsOf, withSeats,
} from './routing.mjs'
import {
  HOST_NAMES, calloutsHtml, failuresOf, installBatch, installHtml, issuesHtml, needsSetup, presetHtml, roleGroupHtml, roleHtml, rolesHeadHtml, rolesIntroHtml,
} from './setup-view.mjs'
import { strings } from './strings.mjs'

const orca = window.orca
const LANG_KEY = 'pstack-setup.lang'
const RECEIPT_MS = 4000
const KNOWN_NAMES = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' }

function storedLang() {
  try {
    return localStorage.getItem(LANG_KEY)
  } catch {
    return null
  }
}

const state = {
  lang: storedLang(),
  pickedView: '',
  landing: '',
  status: null,
  statusLoading: false,
  errors: { status: '', action: '', guide: '' },
  guideBusy: false,
  busy: '',
  notice: null,
  skipped: [],
  routing: {},
  catalogs: {},
  editing: '',
  saveState: '',
  presetOpen: false,
  tier: 'large',
  query: '',
  filter: '',
  found: '',
  kind: 'example',
  chosen: { example: 'bug-fix', skill: 'poteto-mode', principle: 'principle-laziness-protocol' },
  folds: { skill: 'skill-start', principle: 'principle-core' },
  prefixChoice: '',
  fills: {},
  receipt: null,
}

const lang = () => (Object.hasOwn(strings, state.lang ?? '') ? state.lang : String(orca.locale ?? '').toLowerCase().startsWith('zh') ? 'zh' : 'en')
const view = () => state.pickedView || state.landing
const isInstalled = (id) => state.status?.agents.some((agent) => agent.id === id) ?? true
const modelsOf = (agent) => (Array.isArray(state.catalogs[agent]) ? state.catalogs[agent] : null)
const agentName = (id) => state.status?.agents.find((agent) => agent.id === id)?.name ?? KNOWN_NAMES[id] ?? id
const lookup = { isInstalled, modelsOf }

const messageOf = (err) => err?.message || String(err)

async function ask(name, input, options) {
  const res = await orca.plugin.request(name, input, options)
  if (!res?.ok) throw new Error(res?.message || `${name} failed`)
  return res
}

function prefix() {
  const installed = state.status?.firstClassHosts.filter((host) => host.installed) ?? []
  return state.prefixChoice || (installed.length === 1 && installed[0].id === 'codex' ? '$' : '/')
}

function quick() {
  const query = quickStartIndex(state.query, lang(), prefix(), state.filter || 'all')
  const index = query.searching ? query : quickStartIndex('', lang(), prefix(), state.kind)
  const items = index.groups.flatMap((group) => group.items)
  const wanted = query.searching ? state.found : state.chosen[state.kind]
  const active = query.searching ? state.filter : state.kind
  return { ...index, items, active, item: items.find(({ id }) => id === wanted) ?? items[0] }
}

const fillKeyInLanguage = (item) => `${lang()}:${item.id}`
const commandOf = (item) => composeCommand(item.code, state.fills[fillKeyInLanguage(item)])

let fadeTimer

function dropReceipt() {
  clearTimeout(fadeTimer)
  if (state.receipt) $('live').textContent = ''
  state.receipt = null
}

function dropStaleReceipt(item) {
  const { receipt } = state
  if (receipt && !(receipt.id === item?.id && receipt.code === commandOf(item))) dropReceipt()
}

const announce = (text) => { $('live').textContent = text }

const copiedText = (s, left) => (left ? s.copyLeft(left) : s.copyDone)

let copySeq = 0
let copies = Promise.resolve()

function copy() {
  const { item } = quick()
  if (!item) return
  dropReceipt()
  const code = commandOf(item)
  const seq = ++copySeq
  const receipt = { id: item.id, code, state: code.length > MAX_COMMAND ? 'long' : 'pending' }
  state.receipt = receipt
  render()
  if (receipt.state === 'long') return announce(strings[lang()].copyLong)
  copies = copies.then(async () => {
    if (seq !== copySeq) return
    const copied = await ask('open-guide', { action: 'copy-command', command: code }, { timeoutMs: 15000 }).then((res) => res.copied === true, () => false)
    if (state.receipt !== receipt) return
    receipt.state = copied ? 'copied' : 'failed'
    render()
    const s = strings[lang()]
    const left = blanksLeft(item.code, state.fills[fillKeyInLanguage(item)])
    announce(copied ? copiedText(s, left) : s.copyFailed)
    if (copied) fadeTimer = setTimeout(() => { dropReceipt(); render() }, RECEIPT_MS)
    else selectFailedCommand()
  })
}

function selectFailedCommand() {
  const raw = findKey($('card'), 'raw')
  if (raw && view() === 'quick') selectContents(raw)
}

function setQuery(value) {
  dropReceipt()
  state.query = value
  state.found = ''
  if (!quick().searching) state.filter = ''
  render()
  $('list').scrollTop = 0
  if (!value) showSelected()
}

function clearQuery() {
  $('q').value = ''
  setQuery('')
  $('q').focus()
}

function choose(id) {
  if (quick().searching) state.found = id
  else state.chosen[state.kind] = id
}

const showSelected = () => keepVisible($('list'), document.querySelector('.row[aria-selected=true]'))

function select(id, { focus = false } = {}) {
  choose(id)
  render()
  if (focus) findKey($('list'), `row:${id}`)?.focus({ preventScroll: true })
  showSelected()
}

function move(step, focus) {
  const { item } = quick()
  const ids = [...document.querySelectorAll('.row')].map((row) => row.dataset.arg)
  if (!ids.length) return
  const next = Math.max(0, Math.min(ids.length - 1, ids.indexOf(item.id) + step))
  select(ids[next], { focus })
}

function pickKind(kind) {
  if (quick().searching) state.filter = state.filter === kind ? '' : kind
  else state.kind = kind
  render()
  $('list').scrollTop = 0
  showSelected()
}

function toggleFold(id) {
  const open = state.folds[state.kind] !== id
  state.folds[state.kind] = open ? id : ''
  if (open) choose(quick().groups.find((group) => group.id === id).items[0].id)
  render()
  const header = findKey($('list'), `fold:${id}`)
  if (open) keepVisible($('list'), header.nextElementSibling)
  keepVisible($('list'), header)
}

let confirmedRouting = {}
let settled = false
let statusInFlight = null
let saveSeq = 0
let saveEpoch = 0
let pendingSaves = 0
let saves = Promise.resolve()

function loadStatus() {
  statusInFlight ??= readStatus().finally(() => {
    statusInFlight = null
    state.statusLoading = false
    render()
  })
  return statusInFlight
}

async function loadStatusAfterWrite() {
  await statusInFlight
  return loadStatus()
}

async function readStatus() {
  const seq = saveSeq
  const quiet = pendingSaves === 0
  state.statusLoading = true
  render()
  try {
    const status = await ask('status')
    state.errors.status = ''
    state.status = status
    if (quiet && seq === saveSeq) {
      confirmedRouting = status.routing
      state.routing = status.routing
    }
    if (!settled) {
      settled = true
      land(needsSetup(status) ? 'setup' : 'quick')
    }
    for (const role of ROLES) for (const seat of allSeatsOf(status.routing, role)) if (seat.model) loadModels(seat.agent)
  } catch (err) {
    state.errors.status = messageOf(err)
    if (!state.landing) land('setup')
    announce(state.errors.status)
  }
}

function land(target) {
  state.landing = target
  if (state.pickedView) return
  render()
  if (target === 'setup' && onlyRoutingIsBroken()) keepRolesVisible()
}

const onlyRoutingIsBroken = () => {
  const { status } = state
  return Boolean(status?.routingError) && !status.legacy.detected && status.firstClassHosts.some((host) => host.installed) && !failuresOf(state).length
}

function keepRolesVisible() {
  $('setup').scrollTop += $('roles-intro').getBoundingClientRect().top - $('roles-head').offsetHeight - $('setup').getBoundingClientRect().top
}

async function loadModels(agent) {
  if (!isInstalled(agent) || Array.isArray(state.catalogs[agent]) || state.catalogs[agent] === 'loading') return
  state.catalogs[agent] = 'loading'
  render()
  state.catalogs[agent] = await ask('agent-models', { agent }, { timeoutMs: 60000 }).then((res) => res.models, () => 'failed')
  render()
}

function save(mutate) {
  const optimistic = mutate(state.routing)
  if (optimistic === state.routing) return saves
  const epoch = saveEpoch
  const seq = ++saveSeq
  pendingSaves += 1
  state.routing = optimistic
  state.saveState = 'saving'
  state.notice = null
  render()
  saves = saves.then(async () => {
    if (epoch !== saveEpoch) return false
    const next = mutate(confirmedRouting)
    try {
      const changed = next !== confirmedRouting
      if (changed) {
        confirmedRouting = (await ask('save-routing', { routing: next })).routing
        state.status = { ...state.status, routingError: undefined }
      }
      pendingSaves -= 1
      if (seq === saveSeq) {
        state.routing = confirmedRouting
        state.saveState = changed ? 'saved' : ''
        if (changed) {
          state.errors.action = ''
          announce(strings[lang()].saved)
        }
      }
      render()
      return true
    } catch (err) {
      saveEpoch += 1
      pendingSaves = 0
      state.errors.action = messageOf(err)
      state.saveState = ''
      state.routing = confirmedRouting
      render()
      announce(state.errors.action)
      await loadStatusAfterWrite()
      return false
    }
  })
  return saves
}

const saveSeats = (role, seats) => save((base) => withSeats(base, role, seats))

function editSeat({ role, index, sub, field }, value) {
  const at = Number(index)
  const slotRole = isSlotRole(role)
  const subAt = Number(sub)
  const seat = slotRole ? reviewerSlotsOf(state.routing)[at]?.[subAt] : seatsOf(state.routing, role)[at]
  if (slotRole && !seat) return saves
  if (!slotRole && field === 'agent' && !value) return saveSeats(role, [])
  const { agent, model } = seat ?? {}
  const next = {
    agent: () => ({ agent: value }),
    model: () => (value ? { agent, model: value } : { agent }),
    effort: () => (value ? { agent, model, effort: value } : { agent, model }),
  }[field]()
  loadModels(next.agent)
  return save((base) => (slotRole ? replaceSlotSeat(base, at, subAt, next) : replaceSeat(base, role, at, next)))
}

function addToRole(role) {
  const used = allSeatsOf(state.routing, role)
  const agents = state.status.agents.map((agent) => agent.id)
  const agent = agents.find((id) => !used.some((seat) => seat.agent === id)) ?? used[0]?.agent ?? 'claude'
  loadModels(agent)
  return save((base) => (isSlotRole(role) ? addReviewerSlot(base, { agent }) : addSeat(base, role, { agent })))
}

function addBackupToSlot(role, { index }) {
  if (!isSlotRole(role)) return saves
  const slotIndex = Number(index)
  const slots = reviewerSlotsOf(state.routing)
  const slot = slots[slotIndex]
  if (!slot) return saves
  const inSlot = new Set(slot.map((seat) => seat.agent))
  const usedElsewhere = new Set(slots.flatMap((entry, i) => (i === slotIndex ? [] : entry.map((seat) => seat.agent))))
  const agents = state.status.agents.map((agent) => agent.id)
  const agent = agents.find((id) => !inSlot.has(id) && !usedElsewhere.has(id))
    ?? agents.find((id) => !inSlot.has(id))
    ?? slot[0]?.agent
    ?? 'claude'
  loadModels(agent)
  return save((base) => addSlotBackup(base, slotIndex, { agent }))
}

function customize(role) {
  const agent = FIRST_CLASS.find(isInstalled) ?? state.status.agents[0]?.id ?? 'claude'
  loadModels(agent)
  return saveSeats(role, [{ agent }])
}

async function applyPreset() {
  const { tier } = state
  const { routing, missingAgents, skippedAny } = evaluatePreset(tier, lookup)
  state.presetOpen = false
  if (!await save(() => routing)) return
  if (missingAgents.length) state.notice = (s) => s.presetSkipped(tier, missingAgents.map(agentName).join(s.and))
  else if (skippedAny) state.notice = (s) => s.presetPartial(tier)
  render()
  if (state.notice) announce(state.notice(strings[lang()]))
}

async function run(key, action) {
  if (state.busy) return
  state.busy = key
  state.errors.action = ''
  state.notice = null
  state.skipped = []
  announce('')
  render()
  try {
    const notice = await action()
    await loadStatusAfterWrite()
    state.notice = notice
    announce(notice(strings[lang()]))
  } catch (err) {
    state.errors.action = messageOf(err)
    announce(state.errors.action)
  } finally {
    state.busy = ''
    render()
  }
}

const install = (hosts) => run(`install:${hosts.join()}`, async () => {
  const { skipped, writtenFiles } = await ask('sync', { hosts })
  state.skipped = skipped
  return (s) => s.synced(hosts.map((id) => HOST_NAMES[id]).join(s.and), writtenFiles)
})

const removeHost = (id) => run(`remove:${id}`, async () => {
  const { deletedFiles } = await ask('remove', { hosts: [id] })
  return (s) => s.removed(HOST_NAMES[id], deletedFiles)
})

const cleanup = () => run('cleanup', async () => {
  const { removedPaths, skipped } = await ask('cleanup-legacy', { confirm: true })
  state.skipped = skipped ?? []
  return (s) => s.cleaned(removedPaths.length)
})

async function openGuide() {
  if (state.guideBusy) return
  state.guideBusy = true
  state.errors.guide = ''
  render()
  const section = view() !== 'quick' ? 'autonomy' : (quick().active || state.kind) === 'example' ? 'prompts' : 'catalog'
  try {
    await ask('open-guide', { section, lang: lang() }, { timeoutMs: 30000 })
  } catch (err) {
    state.errors.guide = messageOf(err)
    announce(state.errors.guide)
  } finally {
    state.guideBusy = false
    render()
  }
}

function renderQuick(s) {
  const model = quick()
  const { item, active, counts } = model
  const shared = { s, prefix: prefix(), item }
  $('q').placeholder = s.quickSearch
  $('q').setAttribute('aria-label', s.quickSearch)
  $('clear').setAttribute('aria-label', s.quickClear)
  $('clear').hidden = !state.query
  $('hint').hidden = Boolean(state.query)
  $('kinds').setAttribute('aria-label', s.viewQuick)
  paint($('kinds'), kindsHtml({ s, counts, active }))
  paint($('list'), listHtml({ ...model, ...shared, kind: state.kind, fold: state.folds[state.kind], selected: item?.id }))
  $('q').setAttribute('aria-activedescendant', $(`o-${item?.id}`)?.id ?? '')
  $('dock').hidden = !item
  if (!item) return

  const { receipt } = state
  const fills = state.fills[fillKeyInLanguage(item)] ?? []
  const card = $('card')
  $('dock').setAttribute('aria-label', s.command)
  if (paint(card, cardHtml({ ...shared, fillKey: fillKeyInLanguage(item), failedCommand: receipt?.state === 'failed' ? receipt.code : null }))) {
    for (const slot of card.querySelectorAll('.slot')) slot.textContent = fills[slot.dataset.slot] ?? ''
  }
  for (const el of card.querySelectorAll('.px')) if (el.textContent !== shared.prefix) el.textContent = shared.prefix
  const editable = item.kind !== 'example' || commandParts(item.code).length > 1
  paint($('note'), noteHtml({ s, state: receipt?.state, editable }))
  $('prefix').setAttribute('aria-label', s.prefix)
  paint($('prefix'), prefixHtml(shared))
  const copied = receipt?.state === 'copied'
  const left = blanksLeft(item.code, fills)
  $('dest').className = copied ? 'ok' : ''
  $('dest').textContent = copied ? copiedText(s, left) : s.destination[shared.prefix]
  paint($('copy'), copied ? icon('check') + s.copied : icon('copy') + s.copy)
}

function renderSetup(s) {
  const model = { s, state, lookup, agentName }
  const ready = Boolean(state.status)
  const fill = (id, html) => paint($(id), ready ? html() : '')
  fill('callouts', () => calloutsHtml(model))
  fill('install', () => installHtml(model))
  $('roles-head').hidden = !ready
  fill('roles-head', () => rolesHeadHtml(model))
  fill('roles-intro', () => rolesIntroHtml(model))
  fill('single', () => roleGroupHtml('Single roles', s.singleGroupDesc))
  fill('panel-roles', () => roleGroupHtml('Panel roles', s.panelGroupDesc))
  for (const role of ROLES) fill(`role-${role}`, () => roleHtml(role, model))
  fill('preset', () => presetHtml(model))
}

let composing = false

function render() {
  dropStaleReceipt(quick().item)
  // Replacing a node during an IME composition would cancel it. compositionend renders what was held back.
  if (composing) return
  const s = strings[lang()]
  const current = view()
  document.documentElement.lang = lang() === 'zh' ? 'zh-CN' : 'en'
  paint($('views'), [['quick', s.viewQuick], ['setup', s.viewSetup]].map(([id, label]) => {
    const on = current === id
    return `<button class="view" id="view-${id}" role="tab" data-key="view:${id}" data-do="view" data-arg="${id}" aria-controls="${id}" aria-selected="${on}" tabindex="${on || (!current && id === 'quick') ? 0 : -1}">${label}</button>`
  }).join(''))
  paint($('guide'), icon('book') + s.guide)
  $('guide').title = s.openGuideHint
  $('guide').setAttribute('aria-busy', state.guideBusy)
  $('lang').textContent = s.language
  $('lang').setAttribute('aria-label', s.languageLabel)
  paint($('issues'), current ? issuesHtml({ s, state, quick: current === 'quick' }) : '')
  $('loading').hidden = Boolean(state.status) || !state.statusLoading
  paint($('loading'), `<p class="spin">${esc(s.loading)}</p>`)
  $('quick').hidden = current !== 'quick'
  $('setup').hidden = current !== 'setup'
  if (current === 'quick') renderQuick(s)
  if (current === 'setup') renderSetup(s)
}

const actions = {
  view(id) {
    state.pickedView = id
    render()
    if (id === 'quick') selectFailedCommand()
  },
  guide: openGuide,
  lang() {
    state.lang = lang() === 'zh' ? 'en' : 'zh'
    try {
      localStorage.setItem(LANG_KEY, state.lang)
    } catch {}
    render()
  },
  'go-setup'() {
    state.pickedView = 'setup'
    render()
    if (onlyRoutingIsBroken()) {
      keepRolesVisible()
      $('roles-head').focus({ preventScroll: true })
    } else {
      $('setup').scrollTop = 0
      $('setup').focus({ preventScroll: true })
    }
  },
  retry() {
    state.errors.action = ''
    state.errors.guide = ''
    loadStatus()
  },
  clear: clearQuery,
  'show-all'() {
    state.filter = ''
    render()
    $('q').focus()
  },
  kind: pickKind,
  fold: toggleFold,
  row: (id) => select(id, { focus: true }),
  take(id) {
    select(id, { focus: true })
    copy()
  },
  prefix(choice) {
    state.prefixChoice = choice
    render()
  },
  copy,
  'edit-command'() {
    dropReceipt()
    render()
    const slots = [...$('card').querySelectorAll('.slot')]
    selectContents(slots.find((slot) => !slot.textContent) ?? slots[0], { collapse: true })
  },
  cleanup,
  install: (id) => install([id]),
  'install-batch': () => install(installBatch(state.status, isInstalled).hosts),
  'remove-host': removeHost,
  'edit-role'(role) {
    state.editing = state.editing === role ? '' : role
    render()
    if (state.editing) for (const seat of allSeatsOf(state.routing, role)) loadModels(seat.agent)
  },
  customize,
  'add-seat': addToRole,
  'add-backup': addBackupToSlot,
  'move-up': (role, { index, sub }) => save((base) => (isSlotRole(role) ? moveSlotSeatUp(base, Number(index), Number(sub)) : moveSeatUp(base, role, Number(index)))),
  'remove-seat': (role, { index, sub }) => save((base) => (isSlotRole(role) ? removeSlotSeat(base, Number(index), Number(sub)) : removeSeat(base, role, Number(index)))),
  'reset-role': (role) => saveSeats(role, []),
  'reset-all': () => save(() => ({})),
  'open-preset'() {
    state.presetOpen = true
    state.tier = 'large'
    render()
    PRESET_AGENTS.forEach(loadModels)
    keepVisible($('setup'), $('preset'))
  },
  tier(name) {
    state.tier = name
    render()
  },
  'apply-preset': applyPreset,
  'close-preset'() {
    state.presetOpen = false
    render()
  },
}

document.addEventListener('click', ({ target }) => {
  const el = target.closest('[data-do]')
  if (el) actions[el.dataset.do](el.dataset.arg, el.dataset)
})

document.addEventListener('change', ({ target }) => {
  if (target.dataset.field) editSeat(target.dataset, target.value)
})

$('q').addEventListener('input', () => setQuery($('q').value))

$('card').addEventListener('input', ({ target: slot }) => {
  const fills = state.fills[$('card').querySelector('[data-fills]').dataset.fills] ??= []
  fills[slot.dataset.slot] = cleanFill(slot.innerText)
  dropReceipt()
  render()
})

document.addEventListener('compositionstart', () => { composing = true })
document.addEventListener('compositionend', () => {
  composing = false
  render()
})

$('list').addEventListener('scroll', () => $('kinds').classList.toggle('stuck', $('list').scrollTop > 2))

function stepAcross(from, key) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[key]
  const all = [...from.parentElement.children]
  const next = all[(all.indexOf(from) + step + all.length) % all.length]
  const region = from.parentElement
  next.click()
  findKey(region, next.dataset.key)?.focus()
}

document.addEventListener('keydown', (event) => {
  if (event.isComposing || event.keyCode === 229) return
  const { key, target } = event
  if (key === 'Enter' && event.repeat) return event.preventDefault()
  if (event.ctrlKey || event.metaKey || event.altKey) return

  const role = target.getAttribute('role')
  if ((['tab', 'radio'].includes(role) && ['ArrowLeft', 'ArrowRight'].includes(key)) || (role === 'radio' && ['ArrowUp', 'ArrowDown'].includes(key))) {
    event.preventDefault()
    return stepAcross(target, key)
  }

  if (view() !== 'quick') return
  const search = target === $('q')
  const slot = target.closest('.slot')
  const row = target.closest('.row')
  const raw = target.closest('.raw')
  if (key === 'Enter' && (search || slot || row)) {
    event.preventDefault()
    copy()
  } else if (key === 'Escape' && (slot || raw)) {
    event.preventDefault()
    $('q').focus()
  } else if (key === 'Escape' && state.query) {
    event.preventDefault()
    clearQuery()
  } else if (['ArrowUp', 'ArrowDown'].includes(key) && (search || row || raw)) {
    event.preventDefault()
    move(key === 'ArrowDown' ? 1 : -1, !search)
  } else if (key === '/' && !target.closest('input, select, .slot')) {
    event.preventDefault()
    $('q').focus()
  }
})

orca.on('theme', render)
loadStatus()
