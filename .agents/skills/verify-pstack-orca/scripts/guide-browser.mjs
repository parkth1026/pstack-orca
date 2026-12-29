#!/usr/bin/env node
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const { startGuideServer } = await import(pathToFileURL(join(ROOT, 'scripts', 'guide-server.mjs')))
const { collectTargets, detectAgents } = await import(pathToFileURL(join(ROOT, 'main.mjs')))
const { BUILTIN_PROMPTS } = await import(pathToFileURL(join(ROOT, 'scripts', 'prompts.mjs')))
const FILE_URL = pathToFileURL(join(ROOT, 'guide', 'index.html')).href
const WIDTHS = [320, 375, 600, 768, 960, 1200]
const SECTIONS = ['autonomy', 'workflows', 'diagrams', 'prompts', 'catalog', 'chapters']
const outIndex = process.argv.indexOf('--out')
const outDir = outIndex === -1 ? null : resolve(process.argv[outIndex + 1])
if (outDir) mkdirSync(outDir, { recursive: true })

function loadPlaywright() {
  const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim()
  const candidates = [process.env.PLAYWRIGHT_CORE, join(globalRoot, 'playwright-core'), join(globalRoot, '@playwright', 'cli', 'node_modules', 'playwright-core')].filter(Boolean)
  for (const dir of candidates) {
    try {
      return createRequire(join(dir, 'package.json'))(dir)
    } catch {}
  }
  console.error('playwright-core not found. Set PLAYWRIGHT_CORE to its package folder. Browser checks were NOT run.')
  process.exit(2)
}

const { chromium } = loadPlaywright()
const browser = await chromium.launch({ channel: process.env.GUIDE_BROWSER_CHANNEL || 'chrome' })

const fakeClipboard = (works) => {
  window.copied = []
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { if (!works) throw new Error('blocked'); window.copied.push(text) } } })
  if (!works) document.execCommand = () => false
}

async function open(url, { width = 1200, height = 900, colorScheme = 'light', clipboard = true, reducedMotion = 'no-preference', hasTouch = false, isMobile = false, init } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion, hasTouch, isMobile })
  const page = await context.newPage()
  page.requests = []
  page.errors = []
  page.on('request', (req) => { if (!req.url().startsWith('data:')) page.requests.push(req.url()) })
  page.on('pageerror', (err) => page.errors.push(err.message))
  page.on('console', (msg) => { if (msg.type() === 'error') page.errors.push(msg.text()) })
  await page.addInitScript(fakeClipboard, clipboard)
  if (init) await page.addInitScript(init)
  await page.goto(url)
  return page
}

const LONG_NAME = 'Codex '.padEnd(100, 'x')
async function serve(t, overrides = {}) {
  const dispatches = []
  const server = await startGuideServer({
    onTargets: async () => ({ ok: true, workspace: { displayName: 'demo' }, terminals: [{ id: 't1', title: LONG_NAME }], chats: [{ id: 'orca_session_id:c1', title: 'Chat' }], agents: [{ id: 'codex', name: 'Codex' }] }),
    onPrompts: async ({ lang }) => ({ ok: true, items: BUILTIN_PROMPTS.map((p) => ({ ...p, ...p[lang], builtin: true, pinned: p.id === 'bug-fix' })) }),
    onDispatch: async (input) => {
      dispatches.push(input)
      return { ok: true, detail: 'Delivered' }
    },
    ...overrides,
  })
  t.after(() => server.close())
  return { server, dispatches }
}

const ready = (page) => page.waitForSelector('#hostBar .pill.ok')
const sectionTop = (page, id) => page.evaluate((s) => document.getElementById(s).getBoundingClientRect().top, id)
const settled = (page) => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)) }))
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const background = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const LIGHT = 'rgb(250, 249, 245)'
const DARK = 'rgb(38, 38, 36)'

async function assertInView(page, id) {
  const top = await sectionTop(page, id)
  assert.ok(top >= 0 && top <= 200, `#${id} is at ${top}`)
}

async function assertThemes(url) {
  const page = await open(url)
  assert.equal(await background(page), LIGHT)
  await page.emulateMedia({ colorScheme: 'dark' })
  assert.equal(await background(page), DARK)
  await page.click('#theme-light')
  assert.equal(await background(page), LIGHT)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.click('#theme-dark')
  assert.equal(await background(page), DARK)
  await page.reload()
  assert.equal(await background(page), DARK)
  assert.equal(await page.getAttribute('#theme-dark', 'aria-pressed'), 'true')
  await page.click('#theme-auto')
  assert.equal(await background(page), LIGHT)
  await page.context().close()
}

const checks = {
  'offline: one file request, no errors, no Orca controls from the first frame on': async () => {
    for (const lang of ['zh', 'en']) {
      const page = await open(`${FILE_URL}#autonomy?lang=${lang}`, { init: () => {
        window.orcaSeen = 0
        new MutationObserver(() => { if (document.querySelector('.host-bar, #targetSelect, #refreshTargetsBtn')) window.orcaSeen += 1 }).observe(document, { childList: true, subtree: true })
      } })
      for (const id of SECTIONS) await page.click(`#nav-${id}`)
      for (const tab of await page.locator('#chapterTabs [role=tab]').all()) await tab.click()
      assert.equal(await page.evaluate(() => window.orcaSeen), 0)
      assert.deepEqual(page.requests.map((url) => url.split('#')[0]), [FILE_URL])
      assert.deepEqual(page.errors, [])
      assert.equal(await page.locator('img').count(), 0)
      assert.doesNotMatch(await page.innerText('body'), /Step 1\/2|左侧|离线浏览|未连接|Offline view|Connected to Orca/)
      await page.context().close()
    }
  },

  'theme: auto, light, and dark, remembered across a reload': () => assertThemes(FILE_URL),

  'theme: the literal colors give the same result without light-dark()': async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'pstack-guide-fallback-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const file = join(dir, 'index.html')
    writeFileSync(file, readFileSync(join(ROOT, 'guide', 'index.html'), 'utf8').replaceAll('(color: light-dark(#fff, #000))', '(color: unsupported(#fff, #000))'))
    await assertThemes(pathToFileURL(file).href)
  },

  'tabs: keyboard navigation, focus ring, and panel links': async () => {
    const page = await open(`${FILE_URL}?lang=en`)
    for (const list of ['promptTabs', 'catalogTabs', 'chapterTabs']) {
      const state = () => page.evaluate((id) => {
        const tabs = [...document.querySelectorAll(`#${id} [role=tab]`)]
        const selected = tabs.filter((tab) => tab.getAttribute('aria-selected') === 'true')
        const panel = document.getElementById(selected[0].getAttribute('aria-controls'))
        return {
          selected: selected.map((tab) => tabs.indexOf(tab)),
          focused: tabs.indexOf(document.activeElement),
          labelled: panel.getAttribute('role') === 'tabpanel' && panel.getAttribute('aria-labelledby') === selected[0].id,
          ring: getComputedStyle(document.activeElement).outlineStyle,
          count: tabs.length,
        }
      }, list)
      await page.focus(`#${list} [aria-selected=true]`)
      const { count } = await state()
      for (const [key, index] of [['ArrowRight', 1], ['End', count - 1], ['ArrowRight', 0], ['ArrowLeft', count - 1], ['Home', 0]]) {
        await page.keyboard.press(key)
        assert.deepEqual(await state(), { selected: [index], focused: index, labelled: true, ring: 'solid', count }, `${list} ${key}`)
      }
    }
    await page.context().close()
  },

  'disclosures: open and close with the mouse and the keyboard': async () => {
    const page = await open(FILE_URL)
    const isOpen = () => page.evaluate(() => document.getElementById('pitfalls').open)
    assert.equal(await isOpen(), false)
    await page.click('#pitfalls summary')
    assert.equal(await isOpen(), true)
    assert.ok(await page.locator('#pitfallTable table').isVisible())
    await page.keyboard.press('Enter')
    assert.equal(await isOpen(), false)
    await page.context().close()
  },

  'offline prompts: all 23 fill, copy, and switch language': async () => {
    const page = await open(`${FILE_URL}#prompts?lang=zh`)
    await assertInView(page, 'prompts')
    for (const [lang, htmlLang] of [['zh', 'zh-CN'], ['en', 'en']]) {
      assert.equal(await page.getAttribute('html', 'lang'), htmlLang)
      await page.evaluate(() => { window.copied = [] })
      for (const card of await page.locator('.prompt-card').all()) await card.locator('[data-act=copy]').click()
      assert.deepEqual(await page.evaluate(() => window.copied), BUILTIN_PROMPTS.map((p) => p[lang].template))
      if (lang === 'zh') await page.click('#langBtn')
    }
    assert.match(page.url(), /#prompts\?lang=en$/)
    await page.locator('.prompt-card input').first().pressSequentially('a $& <b>')
    assert.ok((await page.locator('.prompt-card .code-snippet').first().textContent()).endsWith('a $& <b>'))
    await page.context().close()
  },

  'copy: when every path fails the text is selected and the page says so': async () => {
    const page = await open(`${FILE_URL}#prompts?lang=en`, { clipboard: false })
    const card = page.locator('.prompt-card').first()
    await card.locator('[data-act=copy]').focus()
    await page.keyboard.press('Enter')
    await page.waitForSelector('#toast.show')
    assert.match(await page.textContent('#toast'), /copy it by hand/)
    assert.equal(await page.evaluate(() => getSelection().toString()), await card.locator('.code-snippet').textContent())
    assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'copy')
    await page.context().close()
  },

  'storage: a blocked or corrupted store still renders the whole page': async () => {
    const blocked = () => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked') } })
    const corrupted = () => { for (const key of ['gates', 'lang', 'theme']) localStorage.setItem(`pstack.guide.${key}`, '{broken') }
    for (const init of [blocked, corrupted]) {
      const page = await open(FILE_URL, { init })
      assert.equal(await page.locator('.prompt-card').count(), 23)
      await page.locator('[data-gate]').first().check()
      assert.equal(await page.textContent('#gateStatus'), '1 / 4')
      assert.deepEqual(page.errors, [])
      await page.context().close()
    }
  },

  'chapters: all 11 render in the page language with literal asterisks, three diagrams, and exact section links': async () => {
    const router = { zh: '/poteto-mode 如何选择 playbook', en: 'How /poteto-mode picks a playbook' }
    const target = { zh: '同时并行多个项目', en: 'Run many projects in parallel' }
    await Promise.all([['zh', 'zh-CN'], ['en', 'en']].map(async ([lang, htmlLang]) => {
      const page = await open(`${FILE_URL}#chapters?lang=${lang}`)
      const tabs = await page.locator('#chapterTabs [role=tab]').all()
      assert.equal(tabs.length, 11)
      const diagrams = []
      for (const tab of tabs) {
        await tab.click()
        const name = `${lang} ${await tab.textContent()}`
        assert.deepEqual([await page.getAttribute('#chapterContent', 'lang'), await page.getAttribute('#chapterText', 'lang')], [htmlLang, htmlLang], name)
        const prose = await page.locator('#chapterText > :is(p, h3, h4, h5), #chapterText li').allInnerTexts()
        assert.ok(prose.length > 10, name)
        const chinese = prose.filter((text) => /[\u4e00-\u9fff]/.test(text)).length
        assert.equal(chinese, lang === 'zh' ? prose.length : 0, name)
        diagrams.push(...await page.locator('#chapterText .diagram svg').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label'))))
      }
      assert.equal(diagrams.length, 3)
      assert.equal(diagrams[0], router[lang])
      await page.click('#chapterTabs-09-make-it-yours')
      const codes = await page.locator('#chapterContent code').allTextContents()
      assert.ok(codes.includes('.cursor/rules/**') && codes.includes('.cursor/skills/**'))
      await page.locator('#chapterContent a[data-anchor="run-many-projects-in-parallel"]').first().click()
      assert.deepEqual(await page.evaluate(() => [document.activeElement.id, document.activeElement.textContent]), ['chapter-run-many-projects-in-parallel', target[lang]])
      const top = await sectionTop(page, 'chapter-run-many-projects-in-parallel')
      assert.ok(top >= 0 && top < 300, `anchor is at ${top}`)
      assert.deepEqual(page.errors, [])
      await page.context().close()
    }))
  },

  'chapters: the original and the translation swap in place with the keyboard, and the page language resets them': async () => {
    const page = await open(`${FILE_URL}#chapters?lang=zh`)
    await page.click('#chapterTabs-07-overnight')
    const state = () => page.evaluate(() => [document.getElementById('chapterLangBtn').textContent, document.getElementById('chapterText').lang, document.querySelector('#chapterText h3').textContent])
    const zh = ['zh-CN', '让工作在你睡觉时继续']
    const en = ['en', 'Run work while you sleep']
    assert.deepEqual(await state(), ['查看英文原文', ...zh])
    await page.focus('#chapterLangBtn')
    const before = await sectionTop(page, 'chapterLangBtn')
    await page.keyboard.press('Enter')
    assert.deepEqual(await state(), ['切回中文译文', ...en])
    assert.equal(await page.evaluate(() => document.activeElement.id), 'chapterLangBtn')
    assert.ok(Math.abs(await sectionTop(page, 'chapterLangBtn') - before) < 2)
    await page.keyboard.press('Enter')
    assert.deepEqual(await state(), ['查看英文原文', ...zh])
    await page.click('#langBtn')
    assert.deepEqual(await state(), ['阅读中文译文', ...en])
    await page.click('#chapterLangBtn')
    assert.deepEqual(await state(), ['Back to English original', ...zh])
    await page.click('#langBtn')
    assert.deepEqual(await state(), ['查看英文原文', ...zh])
    await page.context().close()
  },

  'layout: no page overflow and readable diagrams at every width, language, and mode': async (t) => {
    const { server } = await serve(t)
    const jobs = [FILE_URL, server.url].flatMap((url) => ['zh', 'en'].map((lang) => ({ url, lang })))
    await Promise.all(jobs.map(async ({ url, lang }) => {
      const page = await open(`${url}#autonomy?lang=${lang}`)
      if (url === server.url) await ready(page)
      await page.evaluate(() => { for (const el of document.querySelectorAll('details')) el.open = true })
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 })
        const name = `${url === FILE_URL ? 'offline' : 'hosted'}-${lang}-${width}`
        assert.ok(await overflow(page) <= 0, `${name} overflows by ${await overflow(page)}`)
        for (const tab of await page.locator('#chapterTabs [role=tab]').all()) {
          await tab.click()
          assert.ok(await overflow(page) <= 0, `${name} overflows in ${await tab.textContent()}`)
        }
        const text = await page.evaluate(() => [...document.querySelectorAll('.diagram g')].map((g) => {
          const box = g.querySelector('rect').getBoundingClientRect()
          const labels = [...g.querySelectorAll('text')].map((el) => ({ rect: el.getBoundingClientRect(), size: parseFloat(getComputedStyle(el).fontSize) * el.getScreenCTM().a }))
          return {
            label: g.textContent,
            size: Math.min(...labels.map((l) => l.size)),
            inside: labels.every(({ rect }) => rect.left >= box.left && rect.right <= box.right && rect.top >= box.top && rect.bottom <= box.bottom),
          }
        }))
        assert.ok(text.length > 20)
        for (const { label, size, inside } of text) assert.ok(inside && size >= 11, `${name} ${label}: ${size}px, inside=${inside}`)
        if (url === server.url) {
          const select = await page.evaluate(() => { const el = document.getElementById('targetSelect'); return { right: el.getBoundingClientRect().right, title: el.title, name: el.selectedOptions[0].textContent } })
          assert.ok(select.right <= width && select.title.endsWith(LONG_NAME) && select.name.endsWith(LONG_NAME))
        }
        if (outDir) await page.screenshot({ path: join(outDir, `${name}.png`), fullPage: true })
      }
      await page.context().close()
    }))
  },

  'desktop 1280x800: the sidebar footer, first screen, scenes, and catalog show what they promise': async (t) => {
    const { server } = await serve(t)
    await Promise.all([FILE_URL, server.url].flatMap((url) => ['zh', 'en'].map(async (lang) => {
      const name = `${url === FILE_URL ? 'offline' : 'hosted'} ${lang}`
      const page = await open(`${url}#autonomy?lang=${lang}`, { width: 1280, height: 800 })
      if (url === server.url) await ready(page)
      const inView = (selector) => page.locator(selector).evaluateAll((els) => els.filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight }).length)
      await page.evaluate(() => scrollTo(0, 0))
      await settled(page)
      assert.equal(await inView('#langBtn, #themeSeg button'), 4, `${name}: sidebar footer`)
      assert.equal(await inView('.gate'), 4, `${name}: checks`)
      assert.equal(await inView('.stage-card h3'), 2, `${name}: L0 and L1 titles`)
      const nav = await page.evaluate(() => {
        const box = document.querySelector('.side-nav')
        const names = [...document.querySelectorAll('#chapterNav a')]
        box.scrollTop = box.scrollHeight
        return { count: names.length, cut: names.filter((el) => el.scrollWidth > el.clientWidth).length, lastBottom: names.at(-1).getBoundingClientRect().bottom, bottom: box.getBoundingClientRect().bottom, pageMoved: scrollY }
      })
      assert.deepEqual([nav.count, nav.cut, nav.pageMoved], [11, 0, 0], name)
      assert.ok(nav.lastBottom <= nav.bottom, `${name}: the last chapter is out of reach`)
      assert.equal(await inView('#langBtn, #themeSeg button'), 4, `${name}: sidebar footer after scrolling the chapters`)
      await page.click('#nav-workflows')
      const [titles, copies] = [await inView('.scene-card h3'), await inView('#sceneGrid [data-act=copy]')]
      if (url === FILE_URL) assert.ok(titles === 6 && copies >= 4, `${name}: ${titles} scene titles, ${copies} copy buttons`)
      await page.click('#nav-catalog')
      assert.ok(await inView('.entry') >= 15, `${name}: ${await inView('.entry')} entries`)
      const rows = await page.locator('#catalog .toolbar > *').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2 }))
      assert.ok(Math.max(...rows) - Math.min(...rows) < 3, `${name}: toolbar wraps`)
      await page.fill('#catalogSearch', '/reflect')
      await page.click('[data-catalog-jump=skills]')
      assert.equal(await page.inputValue('#catalogSearch'), '/reflect')
      assert.equal(await page.locator('.entry').count(), 1)
      await page.keyboard.press('ArrowLeft')
      assert.equal(await page.getAttribute('#catalogTabs-playbooks', 'aria-selected'), 'true')
      await page.context().close()
    })))
  },

  'chapters: text keeps a 74ch measure while code and charts stay wide': () => Promise.all(['zh', 'en'].map(async (lang) => {
    const page = await open(`${FILE_URL}#chapters?lang=${lang}`, { width: 1280, height: 800 })
    for (const tab of await page.locator('#chapterTabs [role=tab]').all()) {
      await tab.click()
      const { prose, headings, limit, blocks, full } = await page.evaluate(() => {
        const root = document.getElementById('chapterText')
        const ruler = document.createElement('p')
        ruler.style.width = '74ch'
        root.append(ruler)
        const limit = ruler.getBoundingClientRect().width
        ruler.remove()
        const width = (el) => el.getBoundingClientRect().width
        return {
          limit,
          full: width(root),
          prose: [...root.querySelectorAll(':scope > p, :scope > ul, :scope > ol')].map(width),
          headings: [...root.querySelectorAll('h3, h4, h5')].every((el) => getComputedStyle(el).maxWidth !== 'none'),
          blocks: [...root.querySelectorAll('pre, .diagram')].map(width),
        }
      })
      assert.ok(limit < full * 0.75 && prose.length > 0 && Math.max(...prose) <= limit + 1, `${Math.max(...prose)} > ${limit}`)
      assert.ok(headings)
      for (const width of blocks) assert.ok(width >= full - 1, `${width} < ${full}`)
    }
    await page.context().close()
  })),

  'narrow: the target bar is one row, the first copy button is on screen, and mistakes stack without sideways scrolling': async (t) => {
    const { server } = await serve(t)
    await Promise.all([320, 375].flatMap((width) => ['zh', 'en'].map(async (lang) => {
      const name = `${width} ${lang}`
      const page = await open(`${server.url}#autonomy?lang=${lang}`, { width, height: 800 })
      await ready(page)
      await page.click('#nav-prompts')
      const at = await page.evaluate(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON()
        const refresh = document.getElementById('refreshTargetsBtn')
        return { bar: box('.host-bar'), title: box('#prompts h2'), copy: box('#promptGrid [data-act=copy]'), select: box('#targetSelect'), label: refresh.getAttribute('aria-label'), text: refresh.innerText.trim(), side: refresh.getBoundingClientRect().width }
      })
      assert.ok(at.bar.height < 60 && at.side < 50 && at.select.width >= 110, `${name}: ${JSON.stringify(at)}`)
      assert.deepEqual([at.label, at.text], [lang === 'zh' ? '刷新目标' : 'Refresh targets', ''], name)
      assert.ok(at.title.top >= at.bar.bottom, `${name}: the title is covered`)
      if (width === 375) assert.ok(at.copy.bottom <= 800, `${name}: copy ends at ${at.copy.bottom}`)
      await page.evaluate(() => { document.getElementById('pitfalls').open = true })
      const cells = await page.locator('.pitfall-table tbody tr').evaluateAll((rows, w) => rows.map((row) => {
        const boxes = [...row.children].map((cell) => cell.getBoundingClientRect())
        return boxes.length === 3 && boxes.every((r, i) => r.left >= 0 && r.right <= w && (i === 0 || r.top >= boxes[i - 1].bottom - 1)) && [...row.children].every((cell) => getComputedStyle(cell, '::before').content.includes(cell.dataset.label))
      }), width)
      assert.deepEqual(cells, Array(5).fill(true), name)
      assert.equal(await page.locator('.pitfall-table').evaluateAll((els) => els.filter((el) => el.parentElement.scrollWidth > el.parentElement.clientWidth).length), 0, name)
      assert.equal(await page.locator('.swipe-hint').filter({ visible: true }).count(), 3, name)
      await page.context().close()
    })))
  },

  'touch: tapping to the workbench shows the first copy button, and every category stays in reach': async (t) => {
    const { server } = await serve(t)
    await Promise.all(['zh', 'en'].flatMap((lang) => ['light', 'dark'].flatMap((colorScheme) => [false, true].map(async (isMobile) => {
      const name = `${lang} ${colorScheme} isMobile=${isMobile}`
      const page = await open(`${server.url}#autonomy?lang=${lang}`, { width: 375, height: 800, colorScheme, hasTouch: true, isMobile })
      await ready(page)
      await page.tap('#nav-prompts')
      await settled(page)
      const at = await page.evaluate(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON()
        return { coarse: matchMedia('(pointer: coarse)').matches, bar: box('.host-bar'), title: box('#prompts h2'), copy: box('#promptGrid [data-act=copy]'), tabs: [...document.querySelectorAll('#promptTabs button')].map((el) => el.getBoundingClientRect().height) }
      })
      assert.ok(at.coarse, name)
      assert.ok(at.title.top >= at.bar.bottom, `${name}: the title is covered`)
      assert.ok(at.copy.top >= at.bar.bottom && at.copy.bottom <= 800, `${name}: copy ends at ${at.copy.bottom}`)
      assert.ok(Math.min(at.copy.height, ...at.tabs) >= 44, `${name}: ${JSON.stringify(at)}`)
      assert.equal(await overflow(page), 0, name)
      const assertSelected = async (id) => {
        const tab = await page.locator('#promptTabs [aria-selected=true]').evaluate((el) => {
          const { left, right } = el.getBoundingClientRect()
          return { id: el.id, left, right }
        })
        assert.ok(tab.id === id && tab.left >= 0 && tab.right <= 375, `${name} ${id}: ${JSON.stringify(tab)}`)
      }
      for (const id of await page.locator('#promptTabs button').evaluateAll((els) => els.map((el) => el.id))) {
        await page.tap(`#${id}`)
        await assertSelected(id)
      }
      await page.locator('[data-find-prompt]').first().tap()
      await assertSelected('promptTabs-all')
      assert.equal(await overflow(page), 0, name)
      await page.context().close()
    }))))
  },

  'contrast: every visible text reaches 4.5:1 in both themes': async (t) => {
    const { server } = await serve(t)
    for (const colorScheme of ['light', 'dark']) {
      const page = await open(`${server.url}#autonomy?lang=zh`, { colorScheme })
      await ready(page)
      await page.click('#chapterTabs-02-poteto-mode')
      await page.locator('[data-gate]').first().check()
      const low = await page.evaluate(() => {
        for (const el of document.querySelectorAll('details')) el.open = true
        const parse = (color) => color.match(/[\d.]+/g).map(Number)
        const luminance = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
        const isOpaque = (color) => { const [, , , a = 1] = parse(color); return a === 1 }
        const behind = (el) => {
          const svgBox = el.closest('g')?.querySelector('rect')
          if (svgBox) return getComputedStyle(svgBox).fill
          for (let node = el; node; node = node.parentElement) if (isOpaque(getComputedStyle(node).backgroundColor)) return getComputedStyle(node).backgroundColor
          return 'rgb(255, 255, 255)'
        }
        return [...document.querySelectorAll('body *')].flatMap((el) => {
          const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('')
          if (!text || !el.checkVisibility({ checkVisibilityCSS: true }) || el.closest('script, style, noscript, option')) return []
          const style = getComputedStyle(el)
          const [a, b] = [luminance(parse(el.closest('svg') ? style.fill : style.color)), luminance(parse(behind(el)))]
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
          return ratio < 4.5 ? [`${ratio.toFixed(2)} ${el.className?.baseVal ?? el.className} ${text.slice(0, 30)}`] : []
        })
      })
      assert.deepEqual([...new Set(low)], [], colorScheme)
      await page.context().close()
    }
  },

  'motion: reduced motion turns transitions off': async () => {
    const page = await open(FILE_URL, { reducedMotion: 'reduce' })
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.btn')).transitionProperty), 'none')
    await page.context().close()
  },

  'hosted: same-origin requests only, and every prompt is delivered to the chosen target': async (t) => {
    const { server, dispatches } = await serve(t)
    const page = await open(`${server.url}#prompts?lang=en`)
    await ready(page)
    await assertInView(page, 'prompts')
    const cards = await page.locator('.prompt-card').all()
    assert.equal(cards.length, 23)
    const templates = BUILTIN_PROMPTS.map((p) => p.en.template)
    for (const [target, act, expected] of [
      ['terminal::t1', 'fill', { mode: 'fill-terminal', targetId: 't1' }],
      ['chat::orca_session_id:c1', 'send', { mode: 'send-chat', targetId: 'orca_session_id:c1' }],
      ['agent::codex', 'launch', { mode: 'launch-agent', agent: 'codex' }],
    ]) {
      await page.selectOption('#targetSelect', target)
      dispatches.length = 0
      for (const [i, card] of cards.entries()) {
        await card.locator(`[data-act=${act}]`).click()
        while (dispatches.length <= i) await page.waitForTimeout(2)
      }
      assert.deepEqual(dispatches, templates.map((text) => ({ ...expected, text })))
    }
    assert.ok(page.requests.every((url) => url.startsWith(server.url)), page.requests.join('\n'))
    assert.deepEqual(page.errors, [])
    await page.context().close()
  },

  'hosted: a failed refresh removes targets and sending, and retry brings them back': async (t) => {
    let fail = false
    const { server } = await serve(t, { onTargets: async () => (fail ? { ok: false, message: 'Orca is gone' } : { ok: true, terminals: [{ id: 't1', title: 'Codex' }] }) })
    const page = await open(`${server.url}#autonomy?lang=en`)
    await ready(page)
    assert.ok(await page.locator('[data-act=send]').count() > 30)
    fail = true
    await page.focus('#refreshTargetsBtn')
    await page.keyboard.press('Enter')
    await page.waitForSelector('#hostBar .pill.danger')
    assert.equal(await page.locator('[data-act=send], [data-act=fill], [data-act=save], #targetSelect').count(), 0)
    assert.match(await page.innerText('#hostBar'), /Orca is gone/)
    assert.equal(await page.evaluate(() => document.activeElement.id), 'refreshTargetsBtn')
    fail = false
    await page.keyboard.press('Enter')
    await ready(page)
    assert.ok(await page.locator('[data-act=send]').count() > 30)
    await page.context().close()
  },

  'hosted: when every real target source fails the page shows an error with Retry, and an empty Orca stays connected': async (t) => {
    const savedCli = process.env.ORCA_CLI_COMMAND
    process.env.ORCA_CLI_COMMAND = join(tmpdir(), 'pstack-missing-orca.exe')
    t.after(() => { if (savedCli === undefined) delete process.env.ORCA_CLI_COMMAND; else process.env.ORCA_CLI_COMMAND = savedCli })
    let terminals = [{ id: 't1', title: 'Codex' }]
    let down = false
    const orca = {
      log: () => {},
      host: { call: async (method) => {
        if (down) throw new Error(`${method} is down`)
        return method === 'workspace.readContext' ? { displayName: 'demo', terminals } : { agents: [] }
      } },
    }
    const { server } = await serve(t, { onTargets: () => collectTargets(orca, () => detectAgents(orca)) })
    const page = await open(`${server.url}#autonomy?lang=en`)
    await page.waitForSelector('#targetSelect')
    down = true
    await page.click('#refreshTargetsBtn')
    await page.waitForSelector('#hostBar .pill.danger', { timeout: 10000 })
    assert.equal(await page.locator('#targetSelect, [data-act=send], [data-act=fill], [data-act=save]').count(), 0)
    assert.match(await page.innerText('#hostBar'), /workspace\.readContext is down/)
    assert.equal((await page.innerText('#refreshTargetsBtn')).trim(), 'Retry')
    down = false
    terminals = []
    await page.click('#refreshTargetsBtn')
    await ready(page)
    assert.match(await page.innerText('#hostBar'), /No active terminal or chat/)
    assert.equal((await page.innerText('#refreshTargetsBtn')).trim(), 'Refresh targets')
    await page.context().close()
  },

  'hosted: a late Chinese response does not replace the English page': async (t) => {
    let release
    const held = new Promise((done) => { release = done })
    const { server } = await serve(t, { onPrompts: async ({ lang }) => {
      if (lang === 'zh') await held
      return { ok: true, items: [{ ...BUILTIN_PROMPTS[0], ...BUILTIN_PROMPTS[0][lang], title: `Title-${lang}` }] }
    } })
    const page = await open(`${server.url}#autonomy?lang=en`)
    await ready(page)
    await page.click('#langBtn')
    await page.click('#langBtn')
    await page.waitForSelector('text=Title-en')
    const late = page.waitForResponse((res) => res.url().endsWith('lang=zh'))
    release()
    await (await late).finished()
    await page.waitForTimeout(50)
    assert.equal(await page.textContent('.prompt-card h3'), 'Title-en')
    assert.equal(await page.getAttribute('html', 'lang'), 'en')
    await page.context().close()
  },

  'hosted: the target bar stays on screen and never covers a section title': async (t) => {
    const { server } = await serve(t)
    for (const width of [320, 375, 768, 1200]) {
      const page = await open(`${server.url}#autonomy?lang=zh`, { width })
      await ready(page)
      for (const id of ['workflows', 'diagrams', 'prompts', 'catalog', 'chapters']) {
        await page.goto(`${server.url}#${id}`)
        const { bar, title } = await page.evaluate((s) => ({ bar: document.querySelector('.host-bar').getBoundingClientRect(), title: document.querySelector(`#${s} h2`).getBoundingClientRect() }), id)
        assert.ok(bar.top >= 0 && bar.bottom <= title.top && title.bottom < 900, `${width} ${id}: bar ${bar.top}-${bar.bottom}, title ${title.top}`)
        const covered = await page.evaluate(() => { const r = document.querySelector('.host-bar').getBoundingClientRect(); return !document.elementFromPoint(r.left + 20, r.top + 12).closest('.host-bar') })
        assert.equal(covered, false, `${width} ${id}: the header covers the bar`)
      }
      await page.context().close()
    }
  },

  'navigation: clicking a section marks that section as current, at once and after a small scroll': async (t) => {
    const { server } = await serve(t)
    const wrapped = await serve(t, { onTargets: async () => ({ ok: true, workspace: { displayName: 'feature/poteto-worker-102aadc43dd5' }, terminals: [{ id: 't1', title: LONG_NAME }] }) })
    const viewports = [
      { width: 320, height: 800 },
      { width: 375, height: 800 },
      { width: 375, height: 800, hasTouch: true },
      { width: 1200, height: 900 },
      { width: 1200, height: 3000 },
    ]
    const visit = async (url, options) => {
      const page = await open(`${url}#autonomy?lang=en`, options)
      if (url !== FILE_URL) await ready(page)
      const current = () => page.locator('#nav [aria-current]').evaluateAll((links) => links.map((el) => el.id))
      for (const id of ['workflows', 'diagrams', 'prompts', 'catalog', 'chapters', 'prompts', 'autonomy']) {
        const name = `${url === FILE_URL ? 'offline' : 'hosted'} ${JSON.stringify(options)} ${id}`
        await page.click(`#nav-${id}`)
        assert.deepEqual(await current(), [`nav-${id}`], name)
        await settled(page)
        assert.deepEqual(await current(), [`nav-${id}`], `${name} after the scroll`)
        const covered = await page.evaluate((s) => {
          const heading = document.querySelector(`#${s} h1, #${s} h2`).getBoundingClientRect()
          return !document.elementFromPoint(heading.left + 5, heading.top + 2)?.closest('h1, h2')
        }, id)
        assert.equal(covered, false, `${name}: the title is covered`)
        if (options.height > 900) continue
        for (const by of [6, -12]) {
          await page.evaluate((y) => scrollBy(0, y), by)
          await settled(page)
          assert.deepEqual(await current(), [`nav-${id}`], `${name} after scrolling ${by}px`)
        }
      }
      await page.context().close()
    }
    await Promise.all([FILE_URL, server.url, wrapped.server.url].map(async (url) => {
      for (const options of viewports) await visit(url, options)
    }))
  },

  'navigation: a section opened by URL keeps its gap below the target bar when the bar grows': async (t) => {
    const { server } = await serve(t, { onTargets: async () => {
      await new Promise((done) => { setTimeout(done, 100) })
      return { ok: true, workspace: { displayName: 'feature/poteto-worker-102aadc43dd5' }, terminals: [{ id: 't1', title: LONG_NAME }] }
    } })
    await Promise.all([320, 375, 1200].flatMap((width) => ['zh', 'en'].map(async (lang) => {
      const page = await open(`${server.url}#prompts?lang=${lang}`, { width, height: 800 })
      await ready(page)
      await settled(page)
      const gap = await page.evaluate(() => document.getElementById('prompts').getBoundingClientRect().top - document.querySelector('.host-bar').getBoundingClientRect().bottom)
      assert.ok(Math.abs(gap - 16) <= 2, `${width} ${lang}: gap is ${gap}`)
      assert.equal(await page.getAttribute('#nav-prompts', 'aria-current'), 'location')
      await page.context().close()
    })))
  },

  'navigation: goto lands on its section, also when the URL is unchanged': async (t) => {
    const { server } = await serve(t)
    const page = await open(`${server.url}#prompts?lang=zh`)
    await ready(page)
    await assertInView(page, 'prompts')
    for (const hash of ['#autonomy?lang=en', '#catalog?lang=en', '#catalog?lang=en', '#prompts?lang=en', '#diagrams']) {
      await page.evaluate(() => scrollTo(0, 3))
      await page.goto(`${server.url}${hash}`)
      await assertInView(page, hash.slice(1).split('?')[0])
    }
    await page.context().close()
  },
}

const started = Date.now()
const only = process.env.GUIDE_CHECK
let failed = 0
const queue = Object.entries(checks).filter(([name]) => !only || name.includes(only))
const total = queue.length
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length > 0) {
    const [name, check] = queue.shift()
    const cleanups = []
    try {
      await check({ after: (fn) => cleanups.push(fn) })
      console.log(`PASS ${name}`)
    } catch (err) {
      failed += 1
      console.log(`FAIL ${name}\n${err.stack}`)
    } finally {
      for (const cleanup of cleanups) cleanup()
    }
  }
}))
console.log(`${total - failed}/${total} passed in Chromium ${browser.version()}, ${((Date.now() - started) / 1000).toFixed(1)}s`)
await browser.close()
process.exit(failed ? 1 : 0)
