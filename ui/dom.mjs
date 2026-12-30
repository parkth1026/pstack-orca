export const $ = (id) => document.getElementById(id)

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
export const esc = (value) => String(value).replace(/[&<>"]/g, (char) => ENTITIES[char])

export const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`

export const findKey = (root, key) => [...root.querySelectorAll('[data-key]')].find((el) => el.dataset.key === key && !el.disabled)

const painted = new WeakMap()
const displaced = new WeakMap()

function keyChain(from, root) {
  const keys = []
  for (let el = from; el && el !== root; el = el.parentElement) if (el.dataset.key) keys.push(el.dataset.key)
  return keys
}

export function paint(root, html) {
  if (painted.get(root) === html) return false
  const active = root.contains(document.activeElement) ? document.activeElement : null
  const held = displaced.get(root)
  const keys = active && (held?.at === active ? held.keys : keyChain(active, root))
  const scroller = root.closest('[data-scroll]')
  const top = scroller?.scrollTop
  root.innerHTML = html
  painted.set(root, html)
  if (scroller) scroller.scrollTop = top
  displaced.delete(root)
  if (active) {
    const found = keys.map((key) => findKey(root, key))
    const at = found.find(Boolean) ?? root
    if (!found[0]) displaced.set(root, { at, keys })
    at.focus({ preventScroll: true })
  }
  return true
}

export function keepVisible(scroller, el) {
  if (!el) return
  const view = scroller.getBoundingClientRect()
  const box = el.getBoundingClientRect()
  if (box.top < view.top) scroller.scrollTop += box.top - view.top
  else if (box.bottom > view.bottom) scroller.scrollTop += Math.min(box.bottom - view.bottom, box.top - view.top)
}

export function selectContents(el, { collapse = false } = {}) {
  el.focus({ preventScroll: true })
  const range = document.createRange()
  range.selectNodeContents(el)
  if (collapse) range.collapse(false)
  const selection = getSelection()
  selection.removeAllRanges()
  selection.addRange(range)
}
