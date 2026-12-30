import { commandParts } from './command.mjs'
import { esc, icon } from './dom.mjs'

export const KINDS = ['example', 'skill', 'principle']

const shortName = (id) => id.replace(/^principle-/, '')
const edge = ({ boundary, merges }) => (boundary ? `<span class="edge${merges ? ' warn' : ''}">${esc(boundary)}</span>` : '')

function row(item, { s, prefix, searching, selected }) {
  const on = item.id === selected
  const plain = item.kind === 'example'
  const kind = searching ? `<span class="edge">${s.quickKinds[item.kind]}</span>` : ''
  const name = searching ? item.id : shortName(item.id)
  const mark = searching || item.kind === 'skill' ? `<i>${prefix}</i>` : ''
  const main = plain
    ? `<div class="t"><span class="name">${esc(item.title)}</span>${edge(item)}</div>`
    : `<div class="t"><span class="name cmd">${mark}${esc(name)}</span>${kind}</div><div class="d">${esc(item.body)}</div>`
  return `<div class="row${plain ? '' : ' two'}" role="option" id="o-${item.id}" data-key="row:${item.id}" data-do="row" data-arg="${item.id}" aria-selected="${on}" tabindex="${on ? 0 : -1}">`
    + `<div class="main">${main}</div><span class="take" data-do="take" data-arg="${item.id}" title="${esc(s.copyName(item.title))}" aria-hidden="true">${icon('copy')}</span></div>`
}

const box = (label, items, view) => `<div role="listbox" aria-label="${esc(label)}">${items.map((item) => row(item, view)).join('')}</div>`

function fold({ id, title, items }, view) {
  const open = view.fold === id
  const label = title.replace(/^.* · /, '')
  const names = open ? '' : `<span class="names">${items.map((item) => `<em>${esc(shortName(item.id))}</em>`).join(' ')}</span>`
  return `<button class="fold" data-key="fold:${id}" data-do="fold" data-arg="${id}" aria-expanded="${open}">`
    + `<span class="t"><b>${esc(label)}</b><span>${items.length}</span>${icon('down')}</span>${names}</button>${open ? box(label, items, view) : ''}`
}

export function kindsHtml({ s, counts, active }) {
  return KINDS.map((kind) => {
    const on = active === kind
    const reachable = on || (!active && kind === KINDS[0])
    return `<button class="kind" role="tab" data-key="kind:${kind}" data-do="kind" data-arg="${kind}" aria-controls="list" aria-selected="${on}" tabindex="${reachable ? 0 : -1}">${s.quickKinds[kind]} <span>${counts[kind]}</span></button>`
  }).join('')
}

export function listHtml(view) {
  const { s, groups, items, counts, searching, kind } = view
  if (searching && !items.length) {
    const showAll = counts.all ? `<button class="link" data-do="show-all">${s.quickShowAll(counts.all)}</button>` : ''
    return `<div class="none"><p>${s.quickEmpty}</p><div>${showAll}<button class="link" data-do="clear">${s.quickClear}</button><button class="link" data-do="guide">${s.guideTry}</button></div></div>`
  }
  if (searching) return box(s.quickHits(items.length), items, view)
  if (kind !== 'example') return groups.map((group) => fold(group, view)).join('')
  return groups.map((group) => `<div class="label" aria-hidden="true">${esc(group.title)}</div>${box(group.title, group.items, view)}`).join('')
}

const blankHtml = (index, name, optional) =>
  `<span class="slot${optional ? ' opt' : ''}" contenteditable="plaintext-only" role="textbox" aria-label="${esc(name)}" data-key="slot:${index}" data-slot="${index}" data-ph="${esc(name)}"></span>`

const inked = (text) => esc(text).replace(/(^|\s)[/$]([a-z][a-z-]*)/g, '$1<span class="c"><i class="px"></i>$2</span>')

export function cardHtml({ s, item, fillKey, failedCommand }) {
  const parts = commandParts(item.code)
  const plain = item.kind === 'example'
  const name = plain ? `<span class="n">${esc(item.title)}</span>` : `<span class="n cmd"><i class="px"></i>${esc(item.id)}</span>`
  const sentence = parts.map(({ text, blank, name: label }) => (blank === undefined ? inked(text) : blankHtml(blank, label, false))).join('')
    + (plain ? '' : ' ' + blankHtml(0, s.optionalBlank, true))
  const slip = failedCommand === null
    ? `<div class="slip" role="group" aria-label="${s.command}">${sentence}</div>`
    : `<div class="slip raw" role="textbox" aria-readonly="true" aria-multiline="true" aria-label="${s.command}" data-key="raw" tabindex="0">${esc(failedCommand)}</div>`
  return `<h2 data-fills="${esc(fillKey)}">${name}${edge(item)}</h2><p class="d">${esc(item.body)}</p>${slip}`
}

export function noteHtml({ s, state, editable }) {
  if (state === 'long') return `<p class="bad">${s.copyLong}</p>`
  if (state !== 'failed') return ''
  return `<p class="bad">${s.copyFailed}</p>${editable ? `<button class="link" data-do="edit-command">${s.backToEdit}</button>` : ''}`
}

export const prefixHtml = ({ s, prefix }) => ['/', '$'].map((choice) =>
  `<button role="radio" data-key="prefix:${choice}" data-do="prefix" data-arg="${choice}" aria-checked="${prefix === choice}" tabindex="${prefix === choice ? 0 : -1}" aria-label="${choice} ${s.destination[choice]}" title="${s.destination[choice]}">${choice}</button>`).join('')
