import { esc, icon } from './dom.mjs'
import {
  FIRST_CLASS, PRESET_AGENTS, PRESET_TIERS, ROLES, allSeatsOf, evaluatePreset, isListRole, isSlotRole, reviewerSlotsOf, seatProblem, seatsOf,
} from './routing.mjs'

export const HOST_NAMES = { claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' }

const button = (label, { act, arg = '', index, sub, key = `${act}:${arg}`, look = '', disabled = false, name = '', expanded }) =>
  `<button class="btn ${look}" data-key="${esc(key)}" data-do="${act}" data-arg="${esc(arg)}"${index === undefined ? '' : ` data-index="${index}"`}`
  + `${sub === undefined ? '' : ` data-sub="${sub}"`}${name ? ` aria-label="${esc(name)}"` : ''}${expanded === undefined ? '' : ` aria-expanded="${expanded}"`}${disabled ? ' disabled' : ''}>${label}</button>`

const callout = (tone, title, body) => `<div class="callout ${tone}">${title ? `<b>${esc(title)}</b>` : ''}${body}</div>`
const paths = (list) => list.map((path) => `<code>${esc(path)}</code>`).join('')

export const failuresOf = ({ errors }) => [...new Set(Object.values(errors))].filter(Boolean)
export const needsSetup = (status) => status.legacy.detected || Boolean(status.routingError) || !status.firstClassHosts.some((host) => host.installed)

export function issuesHtml({ s, state, quick }) {
  const failed = failuresOf(state)
  const { status, skipped, notice } = state
  if (!quick) {
    return (failed.length ? callout('danger', s.failed, `${failed.map((text) => `<p>${esc(text)}</p>`).join('')}<div class="acts">${button(s.retry, { act: 'retry' })}</div>`) : '')
      + (notice ? callout('ok', '', `<p>${esc(notice(s))}</p>`) : '')
  }
  const noHosts = Boolean(status) && !status.firstClassHosts.some((host) => host.installed)
  const issues = [
    ...failed.map((text) => s.failed + s.colon + text),
    status?.legacy.detected && s.legacyTitle,
    status?.routingError && s.routingErrorTitle,
    skipped.length > 0 && s.skipped(skipped.length),
    noHosts && s.noHosts,
  ].filter(Boolean)
  if (!issues.length) return ''
  const label = noHosts && issues.length === 1 ? s.goInstall : s.goSetup
  return `<div class="callout row-callout ${failed.length ? 'danger' : 'warning'}"><div>${issues.map((text) => `<p>${esc(text)}</p>`).join('')}</div>${button(label, { act: 'go-setup' })}</div>`
}

export function calloutsHtml({ s, state }) {
  const { status, skipped, busy } = state
  const advisories = status?.legacy?.advisoryPaths ?? []
  return (status?.legacy.detected
    ? callout('warning', s.legacyTitle, `<p>${s.legacyBody}</p>${paths(status.legacy.paths)}<div class="acts">${button(s.cleanup, { act: 'cleanup', look: 'risky', disabled: Boolean(busy) })}</div>`)
    : '')
    + (advisories.length
      ? callout('warning', s.legacyAdvisoryTitle, `<p>${s.legacyAdvisoryBody}</p>${paths(advisories)}`)
      : '')
    + (skipped.length ? callout('warning', s.skipped(skipped.length), `<p>${s.skippedBody}</p>${paths(skipped.slice(0, 20).map(({ path }) => path))}`) : '')
}

function hostRow(host, { s, state, lookup, blocked }) {
  const name = HOST_NAMES[host.id]
  const disabled = blocked || Boolean(state.busy)
  const facts = `<span class="${host.installed ? 'yes' : ''}">${host.installed ? s.installed : s.notYet}</span> · ${lookup.isInstalled(host.id) ? s.detected : s.notDetected}`
  const label = host.installed ? s.update : s.install
  return `<div class="item line" data-key="host:${host.id}" tabindex="-1"><div><b>${name}</b><small>${facts}</small></div>`
    + button(label, { act: 'install', arg: host.id, look: host.installed ? '' : 'fill', disabled, name: `${label} ${name}` })
    + (host.installed ? button(s.uninstall, { act: 'remove-host', arg: host.id, look: 'bare', disabled, name: `${s.uninstall} ${name}` }) : '')
    + '</div>'
}

export function installBatch({ firstClassHosts }, isInstalled) {
  const detected = firstClassHosts.filter((host) => isInstalled(host.id))
  const waiting = detected.filter((host) => !host.installed)
  const batch = waiting.length ? detected : detected.length ? firstClassHosts.filter((host) => host.installed) : []
  return { waiting, hosts: batch.map((host) => host.id) }
}

export function installHtml(view) {
  const { s, state, lookup } = view
  const { status, busy } = state
  const host = (id) => status.firstClassHosts.find((entry) => entry.id === id)
  const blocked = status.legacy.detected
  const { waiting, hosts } = installBatch(status, lookup.isInstalled)
  const others = status.agents.filter((agent) => !FIRST_CLASS.includes(agent.id))
  const rows = (ids) => ids.map((id) => hostRow(host(id), { ...view, blocked })).join('')
  const group = (title, body, ids) => `<div class="group"><h3>${title}</h3><small class="path">${esc(host(ids[0]).skillsDir)}</small><small>${body}</small></div>${rows(ids)}`
  const waitingNames = waiting.length && status.firstClassHosts.some((entry) => entry.installed)
    ? `<p>${s.waiting(waiting.map((entry) => HOST_NAMES[entry.id]).join(s.and))}</p>` : ''
  return `<div class="sec"><h2>${s.stepInstall}</h2><small>pstack v${esc(status.version)}</small></div><p>${s.installIntro}</p>${waitingNames}`
    + (hosts.length ? `<div class="acts">${button(waiting.length ? s.installDetected : s.updateAll, { act: 'install-batch', look: waiting.length ? 'fill' : '', disabled: blocked || Boolean(busy) })}</div>` : '')
    + (busy.startsWith('install:') ? `<p class="spin">${s.syncing}</p>` : '')
    + group(s.sharedTitle, s.sharedBody, ['codex', 'antigravity'])
    + group(s.claudeTitle, s.claudeBody, ['claude'])
    + (others.length ? `<div class="group"><h3>${s.otherCliTitle}</h3><div class="val on">${esc(others.map((agent) => agent.name).join(' · '))}</div><small>${s.otherCliBody}</small></div>` : '')
}

export function rolesHeadHtml({ s, state }) {
  const saving = state.saveState && `<span class="saving">${state.saveState === 'saving' ? s.saving : s.saved}</span>`
  const reset = Object.keys(state.routing).length ? button(s.resetAll, { act: 'reset-all', look: 'bare' }) : ''
  return `<div class="sec"><h2>Role Overrides</h2><span class="grow"></span>${saving}${reset}</div>`
}

export function rolesIntroHtml({ s, state }) {
  const count = Object.keys(state.routing).length
  const { routingError, firstClassHosts } = state.status
  return (routingError ? callout('warning', s.routingErrorTitle, `<code>${esc(routingError)}</code><p>${s.routingErrorHint}</p>`) : '')
    + `<p>${count ? s.rolesCount(count) : s.rolesDefault}</p><p>${s.sharedRouting}</p>`
    + (firstClassHosts.some((host) => host.installed) ? '' : `<p class="warn">${s.rolesNeedInstall}</p>`)
}

export const roleGroupHtml = (title, body) => `<div class="group"><h3>${title}</h3><small>${body}</small></div>`

const reasonText = (reason, seat, { s, agentName }) =>
  ({ 'not-installed': () => s.notInstalled(agentName(seat.agent)), 'model-gone': () => s.modelGone(agentName(seat.agent), seat.model) })[reason]?.() ?? ''

function seatSummary({ agent, model, effort }, { s, agentName, lookup }) {
  const label = lookup.modelsOf(agent)?.find(({ id }) => id === model)?.label ?? model
  return [agentName(agent), label ?? s.orcaDefault, effort].filter(Boolean).join(' · ')
}

function select({ label, name, field, role, index, sub, value, options }) {
  const key = sub === undefined ? `seat:${role}:${index}:${field}` : `seat:${role}:${index}:${sub}:${field}`
  return `<label>${label}<select aria-label="${esc(`${name} ${label}`)}" data-key="${key}" data-field="${field}" data-role="${role}" data-index="${index}"${sub === undefined ? '' : ` data-sub="${sub}"`}>`
    + options.map(([id, text]) => `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(text)}</option>`).join('') + '</select></label>'
}

function seatFields(role, index, seat, name, view, sub) {
  const { s, state, lookup, agentName } = view
  const at = { role, index, sub, name }
  const agents = (state.status?.agents ?? []).map((agent) => [agent.id, agent.name])
  if (seat && !lookup.isInstalled(seat.agent)) agents.unshift([seat.agent, s.notInstalled(agentName(seat.agent))])
  if (!isListRole(role) && seatsOf(state.routing, role).length <= 1) agents.unshift(['', s.followLead])

  const catalog = seat && state.catalogs[seat.agent]
  const models = Array.isArray(catalog) ? catalog : []
  const current = models.find(({ id }) => id === seat?.model)
  const orcaModel = models.find(({ isDefault }) => isDefault)
  const modelOptions = [['', orcaModel ? s.orcaDefaultNow(orcaModel.label) : s.orcaDefault], ...models.map(({ id, label }) => [id, label])]
  if (seat?.model && !current) modelOptions.push([seat.model, seat.model])
  const efforts = [...new Set([...(current?.efforts ?? []), ...(seat?.effort ? [seat.effort] : [])])]

  return '<div class="seat">'
    + select({ ...at, label: s.cli, field: 'agent', value: seat?.agent ?? '', options: agents })
    + (seat && (models.length || seat.model) ? select({ ...at, label: s.model, field: 'model', value: seat.model ?? '', options: modelOptions }) : '')
    + (seat?.model && efforts.length ? select({ ...at, label: s.effort, field: 'effort', value: seat.effort ?? '', options: [['', s.orcaDefault], ...efforts.map((id) => [id, id])] }) : '')
    + '</div>'
    + (catalog === 'loading' ? `<p class="spin">${s.loadingModels}</p>` : '')
    + (catalog === 'failed' ? `<p>${s.noModels}</p>` : '')
    + (Array.isArray(catalog) && !catalog.length ? `<p>${s.noModelChoice}</p>` : '')
}

function seatBox(role, index, seat, view) {
  const { s } = view
  const list = isListRole(role)
  const label = list ? s.entry(index + 1) : index ? s.backupSeat(index) : s.primarySeat
  const name = `${role} ${label}`
  const tool = (act, text, glyph) => button(icon(glyph), { act, arg: role, index, key: `${act}:${role}:${index}`, look: 'bare tool', name: `${text} ${name}` })
  return `<div class="seat-box" role="group" aria-label="${esc(name)}" data-key="seat:${role}:${index}" tabindex="-1"><div class="line"><small>${label}</small>`
    + (index > 0 ? tool('move-up', s.moveUp, 'up') : '') + tool('remove-seat', s.remove, 'x')
    + `</div>${seatFields(role, index, seat, name, view)}</div>`
}

function reviewerSlotBox(slotIndex, slot, view) {
  const { s } = view
  const slotLabel = s.slot(slotIndex + 1)
  const slotName = `reviewers ${slotLabel}`
  const tool = (act, text, glyph, sub, targetName) => button(icon(glyph), {
    act, arg: 'reviewers', index: slotIndex, sub, key: `${act}:reviewers:${slotIndex}:${sub}`, look: 'bare tool', name: `${text} ${targetName}`,
  })
  const footer = `<div class="slot-foot">${button(s.addBackup, {
    act: 'add-backup', arg: 'reviewers', index: slotIndex, key: `add-backup:reviewers:${slotIndex}`, look: 'bare', name: `${s.addBackup} ${slotName}`,
  })}</div>`
  if (slot.length === 1) {
    return `<div class="seat-box" role="group" aria-label="${esc(slotName)}" data-key="slot:reviewers:${slotIndex}" tabindex="-1">`
      + `<div class="line"><small>${slotLabel}</small>${tool('remove-seat', s.remove, 'x', 0, slotName)}</div>`
      + seatFields('reviewers', slotIndex, slot[0], slotName, view, 0)
      + footer + '</div>'
  }
  const body = slot.map((seat, sub) => {
    const candLabel = sub ? s.backupSeat(sub) : s.primarySeat
    const candName = `${slotName} ${candLabel}`
    return `<div class="slot-seat" role="group" aria-label="${esc(candName)}" data-key="seat:reviewers:${slotIndex}:${sub}" tabindex="-1">`
      + `<div class="line"><small>${candLabel}</small>`
      + (sub > 0 ? tool('move-up', s.moveUp, 'up', sub, candName) : '')
      + tool('remove-seat', s.remove, 'x', sub, candName)
      + `</div>${seatFields('reviewers', slotIndex, seat, candName, view, sub)}</div>`
  }).join('')
  return `<div class="seat-box" role="group" aria-label="${esc(slotName)}" data-key="slot:reviewers:${slotIndex}" tabindex="-1">`
    + `<div class="line"><small>${slotLabel}</small><span class="slot-meta">${esc(s.slotFallbackBadge)}</span></div>`
    + body + footer + '</div>'
}

function roleEditor(role, view) {
  const { s, state } = view
  if (isSlotRole(role)) {
    const slots = reviewerSlotsOf(state.routing)
    if (!slots.length) return `<div class="acts">${button(s.customize, { act: 'customize', arg: role })}</div>`
    return slots.map((slot, index) => reviewerSlotBox(index, slot, view)).join('')
      + `<div class="acts">${button(s.addSlot, { act: 'add-seat', arg: role })}${button(s.reset, { act: 'reset-role', arg: role, look: 'bare' })}</div>`
  }
  const seats = seatsOf(state.routing, role)
  const list = isListRole(role)
  if (list && !seats.length) return `<div class="acts">${button(s.customize, { act: 'customize', arg: role })}</div>`
  const body = !list && seats.length <= 1 ? seatFields(role, 0, seats[0], role, view) : seats.map((seat, index) => seatBox(role, index, seat, view)).join('')
  return body + (seats.length
    ? `<div class="acts">${button(list ? s.add : s.addBackup, { act: 'add-seat', arg: role })}${button(s.reset, { act: 'reset-role', arg: role, look: 'bare' })}</div>` : '')
}

function defaultLine(role, { s, lookup, agentName }) {
  if (role === 'judge') return s.roles.judge.auto
  if (role !== 'reviewers') return s.defaultSingle
  const names = FIRST_CLASS.filter(lookup.isInstalled).map(agentName)
  return names.length ? s.defaultReviewers(names.join(s.and)) : s.defaultReviewersNone
}

export function roleHtml(role, view) {
  const { s, state, lookup } = view
  const { name, hint } = s.roles[role]
  const slotRole = isSlotRole(role)
  const slots = slotRole ? reviewerSlotsOf(state.routing) : []
  const seats = slotRole ? allSeatsOf(state.routing, role) : seatsOf(state.routing, role)
  const open = state.editing === role
  const list = isListRole(role)
  const summaryLines = slotRole
    ? slots.map((slot, index) => {
      const lead = slots.length <= 1 ? '' : `${index + 1}. `
      return `<div class="val on">${esc(lead + slot.map((seat) => seatSummary(seat, view)).join(' → '))}</div>`
    }).join('')
    : seats.map((seat, index) => {
      const lead = seats.length <= 1 ? '' : list ? `${index + 1}. ` : (index ? s.backupShort(index) : s.primaryShort) + s.colon
      return `<div class="val on">${esc(lead + seatSummary(seat, view))}</div>`
    }).join('')
  const hasOverrides = slotRole ? slots.length > 0 : seats.length > 0
  const values = open ? '' : hasOverrides ? summaryLines : `<div class="val">${esc(defaultLine(role, view))}</div>`
  const problems = [...new Set(seats.map((seat) => reasonText(seatProblem(seat, lookup), seat, view)).filter(Boolean))]
  const fallback = slotRole
    ? (slots.some((slot) => slot.length > 1) ? s.fallbackReviewerSlots : s.fallbackList)
    : list ? s.fallbackList : seats.length > 1 ? s.fallbackChain : s.fallbackSingle
  return `<div class="item"><div class="line"><div><b>${esc(name)}</b>${hasOverrides ? ` <span class="badge">${s.changed}</span>` : ''}<small>${esc(hint)}</small></div>`
    + button(open ? s.done : s.edit, { act: 'edit-role', arg: role, look: 'bare', name: `${open ? s.done : s.edit} ${role}`, expanded: open })
    + `</div>${values}${open ? roleEditor(role, view) : ''}${problems.length ? callout('warning', problems.join(s.comma), `<p>${fallback}</p>`) : ''}</div>`
}

export function presetHtml(view) {
  const { s, state, lookup, agentName } = view
  if (!state.presetOpen) return `<div class="acts">${button(s.preset, { act: 'open-preset' })}</div>`
  const { tier } = state
  const count = Object.keys(state.routing).length
  const { rows, missingAgents, empty } = evaluatePreset(tier, lookup)
  const loading = PRESET_AGENTS.some((agent) => state.catalogs[agent] === 'loading')
  const seatLine = ({ seat, skip }) => (skip
    ? `<div class="muted">${esc(seatSummary(seat, view))} <span class="badge warn">${esc(skip === 'not-installed' ? s.presetSkip : reasonText(skip, seat, view))}</span></div>`
    : `<div>${esc(seatSummary(seat, view))}</div>`)
  const warning = empty
    ? callout('warning', '', `<p>${esc(missingAgents.length ? s.presetNone(missingAgents.map(agentName).join(s.and)) : s.presetNoSeats)}</p>`)
    : count || state.status.routingError ? `<p class="warn">${s.presetReplaces(count)}</p>` : ''
  return `<div class="preset"><h3>${s.presetTitle}</h3><p>${s.presetBody}</p><div class="seg" role="group" aria-label="${s.presetTitle}">`
    + PRESET_TIERS.map((name) => `<button data-key="tier:${name}" data-do="tier" data-arg="${name}" aria-pressed="${tier === name}">${name}</button>`).join('')
    + `</div><p>${s.presetTierDesc[tier]}</p><dl>${ROLES.map((role) => `<dt>${role}</dt><dd>${rows[role].map(seatLine).join('')}</dd>`).join('')}</dl>`
    + (loading ? `<p class="spin">${s.loadingModels}</p>` : '') + warning
    + `<div class="acts">${button(s.presetApply(tier), { act: 'apply-preset', look: 'fill', disabled: empty || loading })}${button(s.cancel, { act: 'close-preset', look: 'bare' })}</div></div>`
}
