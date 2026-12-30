import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PANEL_FILE = process.env.PANEL_FILE || join(ROOT, 'ui', 'panel.html')
const { version } = JSON.parse(readFileSync(join(ROOT, 'orca-plugin.json'), 'utf8'))
const PANEL_URL = 'https://panel.test/'

// The two policies Orca 1.4.326 puts on an HTML panel.
const GUEST_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
const PARENT_CSP = "default-src 'none'; connect-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'"

export const EFFORTS = ['low', 'medium', 'high', 'xhigh']
export const AGENTS = [
  { id: 'claude', name: 'Claude' },
  { id: 'codex', name: 'Codex' },
  { id: 'antigravity', name: 'Antigravity' },
  { id: 'opencode', name: 'OpenCode' },
]
export const MODELS = {
  claude: [
    { id: 'opus', label: 'Opus', isDefault: true, efforts: EFFORTS },
    { id: 'fable', label: 'Fable', isDefault: false, efforts: EFFORTS },
  ],
  codex: [{ id: 'gpt-5.4', label: 'GPT-5.4', isDefault: true, efforts: EFFORTS }],
  antigravity: [{ id: 'gemini-4-neon', label: 'Gemini 4 Neon', isDefault: false, efforts: EFFORTS }],
  opencode: [],
}

const HOSTS = [
  { id: 'codex', skillsDir: '~/.agents/skills', agentsDir: '~/.codex/agents', files: 237 },
  { id: 'antigravity', skillsDir: '~/.agents/skills', agentsDir: '~/.gemini/config/agents', files: 180 },
  { id: 'claude', skillsDir: '~/.claude/skills', agentsDir: '~/.claude/agents', files: 180 },
]

export function fakeHost({
  installed = ['codex', 'antigravity'], agents = AGENTS, models = MODELS, routing = {}, routingError, legacyPaths = [], skipped = [], answers = {},
} = {}) {
  const state = { installed: new Set(installed), agents, models, routing, routingError, legacyPaths }
  const calls = []
  const gates = []
  const handlers = {
    'open-guide': ({ action }) => (action ? { ok: true, copied: true } : { ok: true, url: 'http://127.0.0.1/' }),
    status: () => ({
      ok: true,
      version,
      agents: state.agents,
      firstClassHosts: HOSTS.map(({ files, ...host }) => ({ ...host, installed: state.installed.has(host.id), fileCount: state.installed.has(host.id) ? files : 0 })),
      routing: state.routing,
      ...(state.routingError ? { routingError: state.routingError } : {}),
      legacy: { detected: state.legacyPaths.length > 0, paths: state.legacyPaths },
    }),
    'agent-models': ({ agent }) => ({ ok: true, agent, models: state.models[agent] ?? [] }),
    'save-routing': ({ routing: next }) => {
      state.routing = next
      state.routingError = undefined
      return { ok: true, routing: next }
    },
    sync: ({ hosts }) => {
      for (const id of hosts) state.installed.add(id)
      return { ok: true, synced: hosts, writtenFiles: 12, skipped }
    },
    remove: ({ hosts }) => {
      for (const id of hosts) state.installed.delete(id)
      return { ok: true, removed: hosts, deletedFiles: 59, keptSharedFiles: 178, keptModified: [] }
    },
    'cleanup-legacy': () => {
      const removedPaths = state.legacyPaths
      state.legacyPaths = []
      return { ok: true, removedPaths, skipped: [] }
    },
  }

  async function handle(name, input = {}) {
    calls.push({ name, input })
    const gate = gates.find((entry) => entry.name === name && entry.holding)
    if (gate) await new Promise((release) => gate.waiting.push(release))
    return (answers[name] ?? handlers[name])(input, handlers[name])
  }

  function hold(name) {
    const gate = { name, holding: true, waiting: [] }
    gates.push(gate)
    return {
      get waiting() { return gate.waiting.length },
      next: () => gate.waiting.shift()(),
      open() {
        gate.holding = false
        for (const release of gate.waiting.splice(0)) release()
      },
    }
  }

  const inputs = (name) => calls.filter((call) => call.name === name).map((call) => call.input)
  return {
    state, answers, calls, handle, hold, inputs,
    copies: () => inputs('open-guide').filter(({ action }) => action === 'copy-command').map(({ command }) => command),
    guides: () => inputs('open-guide').filter(({ action }) => !action),
    saves: () => inputs('save-routing').map((input) => input.routing),
  }
}

function orcaStub(hello) {
  const listeners = new Set()
  let locale = navigator.language
  const refuse = (what) => {
    console.error(`${what} was touched`)
    throw new Error(`${what} is not available in a panel`)
  }
  Object.defineProperty(navigator, 'clipboard', { get: () => refuse('navigator.clipboard') })
  document.execCommand = () => refuse('document.execCommand')
  document.addEventListener('click', (event) => { if (event.target.closest?.('a[href]')) event.preventDefault() }, true)
  const waiting = []
  const askParent = (name, input) => new Promise((resolve, reject) => {
    parent.postMessage({ id: waiting.push({ resolve, reject }) - 1, name, input }, '*')
  })
  addEventListener('message', ({ data: { id, answer, error } }) => (error ? waiting[id].reject(new Error(error)) : waiting[id].resolve(answer)))
  window.hostMessage = ({ theme, locale: next }) => {
    document.documentElement.classList.remove('light', 'dark')
    document.documentElement.classList.add(theme)
    locale = next
    for (const listener of listeners) listener({ theme })
  }
  window.orca = Object.freeze({
    get locale() { return locale },
    on(event, listener) {
      if (event === 'theme') listeners.add(listener)
      return () => listeners.delete(listener)
    },
    plugin: Object.freeze({ request: window === parent ? (name, input) => window.panelRequest(name, input) : askParent }),
  })
  if (hello) setTimeout(() => window.hostMessage(hello))
}

function relay() {
  const frame = document.querySelector('iframe')
  addEventListener('message', async ({ data: { id, name, input } }) => {
    const reply = await window.panelRequest(name, input).then((answer) => ({ answer }), (err) => ({ error: err.message }))
    frame.contentWindow.postMessage({ id, ...reply }, '*')
  })
}

const inline = (value) => JSON.stringify(value).replaceAll('<', '\\u003c')

function wrapPanel(shell, hello, file) {
  const meta = shell === 'parent' ? `<meta http-equiv="Content-Security-Policy" content="${PARENT_CSP}">` : ''
  return `<!doctype html><html class="dark"><head><meta charset="utf-8">${meta}<script>(${orcaStub})(${inline(hello)})</script></head>\n${readFileSync(file, 'utf8')}`
}

export async function openPanel(browser, {
  host = fakeHost(), shell = 'guest', width = 420, height = 915, theme = 'light', locale = 'en', navigatorLocale = 'en-US', hello = { theme, locale }, scale = 1, file = PANEL_FILE,
} = {}) {
  const context = await browser.newContext({ viewport: { width, height }, locale: navigatorLocale, deviceScaleFactor: scale, reducedMotion: 'reduce' })
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', (err) => problems.push(`page error: ${err.message}`))
  page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`) })
  page.on('request', (request) => { if (request.url() !== PANEL_URL && !request.url().startsWith('about:')) problems.push(`request: ${request.url()}`) })
  await page.exposeFunction('panelRequest', host.handle)
  const panel = wrapPanel(shell, hello, file)
  await page.route('**/*', (route) => {
    if (route.request().url() !== PANEL_URL) return route.abort()
    return route.fulfill(shell === 'guest'
      ? { contentType: 'text/html; charset=utf-8', headers: { 'Content-Security-Policy': GUEST_CSP }, body: panel }
      : {
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><style>html,body,iframe{display:block;margin:0;border:0;width:100%;height:100%}</style><iframe sandbox="allow-scripts"></iframe><script>(${relay})();document.querySelector('iframe').srcdoc = ${inline(panel)}</script>`,
      })
  })
  const load = async (go) => {
    await go()
    if (shell === 'guest') return page.mainFrame()
    const frame = await (await page.waitForSelector('iframe')).contentFrame()
    await frame.waitForSelector('main', { state: 'attached' })
    return frame
  }
  const opened = {
    page, host, problems, context,
    ui: await load(() => page.goto(PANEL_URL)),
    async reload() { opened.ui = await load(() => page.reload()) },
    send: (message) => opened.ui.evaluate((value) => window.hostMessage(value), message),
    close: () => context.close(),
  }
  return opened
}
