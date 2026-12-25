import { readFileSync } from 'node:fs'
import { setImmediate as nextTick } from 'node:timers/promises'
import vm from 'node:vm'

// Runs guide/index.html without a browser dependency. Anything this DOM does not model throws, so a page change cannot pass unnoticed.
const VOID_TAGS = new Set(['br', 'hr', 'img', 'input', 'link', 'meta'])
const TAG_RE = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>"/]+(?:="[^"]*")?)*)\s*(\/?)>/y
const ATTR_RE = /([^\s=>"/]+)(?:="([^"]*)")?/g
const SELECTOR_RE = /^(?:#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]|([a-z][a-z0-9]*))$/
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

function decode(text) {
  return text.replace(/&(?:#?\w+);/g, (entity) => {
    if (!(entity in ENTITIES)) throw new Error(`guide-dom: unsupported entity ${entity}`)
    return ENTITIES[entity]
  })
}

function matcher(selector) {
  const m = SELECTOR_RE.exec(selector)
  if (!m) throw new Error(`guide-dom: unsupported selector ${selector}`)
  const [, id, cls, attr, value, tag] = m
  if (id) return (el) => el.attrs.id === id
  if (cls) return (el) => el.classList.contains(cls)
  if (tag) return (el) => el.tag === tag
  return (el) => attr in el.attrs && (value === undefined || el.attrs[attr] === value)
}

class Element {
  constructor(tag, attrs = {}) {
    Object.assign(this, { tag, attrs, children: [], parent: null, style: {}, listeners: {} })
    this.value = attrs.value ?? ''
    this.checked = 'checked' in attrs
    const attrName = (key) => `data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`
    this.dataset = new Proxy({}, {
      get: (_, key) => attrs[attrName(key)],
      set: (_, key, val) => { attrs[attrName(key)] = String(val); return true },
    })
    const classes = () => (attrs.class ?? '').split(/\s+/).filter(Boolean)
    this.classList = {
      contains: (name) => classes().includes(name),
      add: (name) => this.classList.toggle(name, true),
      remove: (name) => this.classList.toggle(name, false),
      toggle: (name, on) => { attrs.class = [...classes().filter((c) => c !== name), ...(on ? [name] : [])].join(' ') },
    }
  }
  set className(value) { this.attrs.class = value }
  set placeholder(value) { this.attrs.placeholder = value }
  set lang(value) { this.attrs.lang = value }
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('') }
  set textContent(value) { this.children = [String(value)] }
  set innerHTML(html) {
    this.children = []
    parseInto(this, html)
  }
  * descendants() {
    for (const child of this.children) {
      if (typeof child === 'string') continue
      yield child
      yield* child.descendants()
    }
  }
  matches(selector) { return matcher(selector)(this) }
  closest(selector) {
    const test = matcher(selector)
    for (let el = this; el; el = el.parent) if (test(el)) return el
    return null
  }
  querySelectorAll(selector) { return [...this.descendants()].filter(matcher(selector)) }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn) }
  scrollIntoView() {}
  fire(type) {
    for (let el = this; el; el = el.parent) for (const fn of el.listeners[type] ?? []) fn({ target: this })
  }
}

function parseInto(root, html) {
  let parent = root
  let pos = 0
  while (pos < html.length) {
    if (html.startsWith('<!', pos)) {
      pos = html.indexOf('>', pos) + 1
      continue
    }
    if (html[pos] !== '<') {
      const end = html.indexOf('<', pos)
      const stop = end === -1 ? html.length : end
      parent.children.push(decode(html.slice(pos, stop)))
      pos = stop
      continue
    }
    TAG_RE.lastIndex = pos
    const m = TAG_RE.exec(html)
    if (!m) throw new Error(`guide-dom: cannot parse ${html.slice(pos, pos + 80)}`)
    pos = TAG_RE.lastIndex
    const [, closing, name, rawAttrs, selfClosing] = m
    const tag = name.toLowerCase()
    if (closing) {
      if (parent === root || parent.tag !== tag) throw new Error(`guide-dom: </${tag}> closes <${parent.tag}>`)
      parent = parent.parent
      continue
    }
    const el = new Element(tag, Object.fromEntries([...rawAttrs.matchAll(ATTR_RE)].map(([, k, v]) => [k, decode(v ?? '')])))
    el.parent = parent
    parent.children.push(el)
    if (tag === 'script' || tag === 'style') {
      const end = html.indexOf(`</${tag}>`, pos)
      el.children.push(html.slice(pos, end))
      pos = end + tag.length + 3
    } else if (!selfClosing && !VOID_TAGS.has(tag)) {
      parent = el
    }
  }
  if (parent !== root) throw new Error(`guide-dom: <${parent.tag}> is never closed`)
}

// Pass `server` to load the page the way Orca does. Omit it to load the files from disk without an API token.
export async function openGuidePage({ server, hash = '', language = 'en-US', storage = {}, clipboardWorks = true } = {}) {
  const base = new URL('../guide/', import.meta.url)
  const load = async (path) => (server ? (await fetch(new URL(path, server.url))).text() : readFileSync(new URL(path, base), 'utf8'))
  const document = new Element('#document')
  parseInto(document, await load(server ? '' : 'index.html'))
  document.getElementById = (id) => document.querySelector(`#${id}`)
  document.documentElement = document.querySelector('html')

  const clipboard = []
  const pending = new Set()
  const settle = async () => {
    do {
      await Promise.allSettled(pending)
      await nextTick()
    } while (pending.size > 0)
  }
  const location = { hash }
  const windowListeners = []
  const context = vm.createContext({
    document,
    URLSearchParams,
    clearTimeout,
    setTimeout: (fn, ms) => setTimeout(fn, ms).unref(),
    CSS: { escape: String },
    location,
    history: { replaceState: (_state, _title, url) => { location.hash = url } },
    addEventListener: (type, fn) => windowListeners.push({ type, fn }),
    localStorage: { getItem: (key) => storage[key] ?? null, setItem: (key, value) => { storage[key] = String(value) } },
    navigator: {
      language,
      clipboard: {
        writeText: async (text) => {
          if (!clipboardWorks) throw new Error('clipboard blocked')
          clipboard.push(text)
        },
      },
    },
    fetch: (path, options) => {
      const request = fetch(new URL(path, server.url), options).then(async (res) => {
        const body = await res.text()
        return { json: async () => JSON.parse(body) }
      })
      pending.add(request)
      const done = () => pending.delete(request)
      request.then(done, done)
      return request
    },
  })
  context.window = context
  for (const script of document.querySelectorAll('script')) {
    vm.runInContext(script.attrs.src ? await load(script.attrs.src) : script.textContent, context)
  }
  await settle()

  const byId = (id) => document.getElementById(id)
  return {
    byId,
    clipboard,
    storage,
    // Like a browser, an unchanged hash fires nothing.
    navigate: async (next) => {
      if (next === location.hash) return
      location.hash = next
      for (const l of windowListeners) if (l.type === 'hashchange') l.fn()
      await settle()
    },
    click: async (el) => { el.fire('click'); await settle() },
    type: async (el, value) => { el.value = value; el.fire('input'); await settle() },
    check: async (el, checked) => { el.checked = checked; el.fire('change'); await settle() },
    selectTarget: async (value) => {
      const select = byId('targetSelect')
      if (!select.querySelectorAll('option').some((o) => o.value === value)) throw new Error(`No target option ${value}`)
      select.value = value
      select.fire('change')
      await settle()
    },
  }
}
