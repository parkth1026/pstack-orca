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
    Object.assign(this, { tag, tagName: tag.toUpperCase(), attrs, children: [], parent: null, style: {}, listeners: {} })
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
  get id() { return this.attrs.id ?? '' }
  get open() { return 'open' in this.attrs }
  set className(value) { this.attrs.class = value }
  set lang(value) { this.attrs.lang = value }
  getAttribute(name) { return this.attrs[name] ?? null }
  setAttribute(name, value) { this.attrs[name] = String(value) }
  removeAttribute(name) { delete this.attrs[name] }
  get document() { return this.parent ? this.parent.document : this }
  contains(el) { return el === this || (el?.parent ? this.contains(el.parent) : false) }
  focus() { this.document.activeElement = this }
  select() {}
  setSelectionRange(start) { this.selectionStart = start }
  append(el) { el.parent = this; this.children.push(el) }
  remove() { this.parent.children = this.parent.children.filter((c) => c !== this) }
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
  getBoundingClientRect() { return { top: 0 } }
  scrollIntoView() { this.document.scrolledTo = this }
  fire(type, init = {}) {
    const event = { target: this, preventDefault() {}, ...init }
    for (let el = this; el; el = el.parent) for (const fn of el.listeners[type] ?? []) fn(event)
    const details = type === 'click' && this.closest('summary')?.parent
    if (details) details.open ? details.removeAttribute('open') : details.setAttribute('open', '')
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
export async function openGuidePage({ server, hash = '', language = 'en-US', storage = {}, storageWorks = true, clipboardWorks = true, legacyCopyWorks = false } = {}) {
  const document = new Element('#document')
  parseInto(document, server ? await (await fetch(server.url)).text() : readFileSync(new URL('../guide/index.html', import.meta.url), 'utf8'))
  document.getElementById = (id) => [...document.descendants()].find((el) => el.attrs.id === id) ?? null
  document.documentElement = document.querySelector('html')
  document.body = document.activeElement = document.querySelector('body')
  document.createElement = (tag) => new Element(tag)
  const legacyCopies = []
  document.execCommand = () => {
    if (legacyCopyWorks) legacyCopies.push(document.querySelector('textarea').value)
    return legacyCopyWorks
  }
  let selection = null
  let requests = 0

  const clipboard = []
  const pending = new Set()
  const settle = async () => {
    do {
      await Promise.allSettled(pending)
      await nextTick()
    } while (pending.size > 0)
  }
  const location = { hash, protocol: server ? 'http:' : 'file:' }
  const storageAccess = (action) => (...args) => {
    if (!storageWorks) throw new Error('storage blocked')
    return action(...args)
  }
  const windowListeners = []
  const context = vm.createContext({
    document,
    URLSearchParams,
    clearTimeout,
    setTimeout: (fn, ms) => setTimeout(fn, ms).unref(),
    URL,
    scrollY: 0,
    ResizeObserver: class { observe() {} },
    getSelection: () => ({ selectAllChildren: (el) => { selection = el } }),
    location,
    history: { replaceState: (_state, _title, url) => { location.hash = url } },
    addEventListener: (type, fn) => windowListeners.push({ type, fn }),
    localStorage: {
      getItem: storageAccess((key) => storage[key] ?? null),
      setItem: storageAccess((key, value) => { storage[key] = String(value) }),
    },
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
      requests += 1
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
    if (script.attrs.src) throw new Error(`guide-dom: the guide must not load ${script.attrs.src}`)
    if (!script.attrs.type) vm.runInContext(script.textContent, context)
  }
  await settle()

  const byId = (id) => document.getElementById(id)
  return {
    byId,
    document,
    clipboard,
    legacyCopies,
    storage,
    settle,
    get selectedText() { return selection?.textContent ?? null },
    get requests() { return requests },
    // Chrome fires popstate even when the hash is unchanged, and hashchange only when it differs.
    navigate: async (next) => {
      const types = next === location.hash ? ['popstate'] : ['popstate', 'hashchange']
      location.hash = next
      document.scrolledTo = null
      for (const type of types) for (const l of windowListeners) if (l.type === type) l.fn()
      await settle()
    },
    click: async (el) => { el.fire('click'); await settle() },
    press: async (key) => { document.activeElement.fire('keydown', { key }); await settle() },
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
