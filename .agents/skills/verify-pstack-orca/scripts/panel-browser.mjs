#!/usr/bin/env node
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const PLUGIN_VERSION = JSON.parse(readFileSync(join(ROOT, 'orca-plugin.json'), 'utf8')).version
const load = (...path) => import(pathToFileURL(join(ROOT, ...path)))
const { launchHeadlessShell, runChecks } = await load('scripts', 'browser.mjs')
const { AGENTS, EFFORTS, MODELS, fakeHost, openPanel } = await load('test', 'panel-fixture.mjs')
const { quickStartIndex } = await load('ui', 'catalog.mjs')

const outIndex = process.argv.indexOf('--out')
const outDir = outIndex === -1 ? null : resolve(process.argv[outIndex + 1])
if (outDir) mkdirSync(outDir, { recursive: true })

const browser = await launchHeadlessShell()

const WORDS = {
  en: {
    copy: 'Copy', copied: 'Copied', command: 'Command to copy', search: 'What do you want to do?', clear: 'Clear search', guide: 'Full guide',
    quick: 'Quick Start', setup: 'Setup', kinds: { example: 'Tasks', skill: 'Skills', principle: 'Principles' }, request: 'Optional: add your request',
    failed: 'Clipboard failed. The command is selected, press Ctrl/⌘+C to copy it.', back: 'Back to editing', long: 'Over 1024 characters. Shorten what you filled in.',
    edit: 'Edit', presets: 'pstack presets', merge: 'Merge a stack', bug: 'Fix a bug', symptom: 'symptom',
  },
  zh: {
    copy: '复制', copied: '已复制', command: '要复制的命令', search: '想做什么？试试“修bug”或“换会话”', clear: '清空搜索', guide: '完整指南',
    quick: '速查', setup: '设置', kinds: { example: '场景', skill: '技能', principle: '原则' }, request: '可选：补一句你的要求',
    failed: '没能写入剪贴板。命令已选中，按 Ctrl/⌘+C 复制。', back: '继续填写', long: '命令超过 1024 个字符，请缩短填写的内容。',
    edit: '修改', presets: 'pstack 推荐组合', merge: '合并队列', bug: '修复缺陷', symptom: '现象',
  },
}
const LANGS = ['zh', 'en']
const LIGHT = 'rgb(248, 249, 251)'
const DARK = 'rgb(16, 16, 20)'
const LANG_SWITCH = { en: 'Switch to Chinese', zh: '切换到英文' }

const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const starts = (text) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)

async function eventually(read, expected, message = '') {
  const deadline = Date.now() + 5000
  let actual = await read()
  while (!isDeepStrictEqual(actual, expected) && Date.now() < deadline) {
    await wait(15)
    actual = await read()
  }
  assert.deepEqual(actual, expected, message || undefined)
}

const holds = (test, message) => eventually(async () => Boolean(await test()), true, message)

class Panel {
  constructor(opened, lang) {
    const { page, context, host, problems, send, reload, close } = opened
    Object.assign(this, { opened, page, context, host, problems, send, reload, close })
    this.w = WORDS[lang]
    this.page.setDefaultTimeout(5000)
  }

  get ui() { return this.opened.ui }
  by(role, name, exact = true) { return this.ui.getByRole(role, { name, exact }) }
  button(name) { return this.by('button', name) }
  tab(name) { return this.by('tab', name) }
  kind(id) { return this.ui.getByRole('tab', { name: new RegExp(`^${this.w.kinds[id]} \\d+$`) }) }
  row(name) { return this.ui.getByRole('option', { name: starts(name) }) }
  get search() { return this.by('combobox', this.w.search) }
  get copyButton() { return this.ui.getByRole('button', { name: new RegExp(`^(${this.w.copy}|${this.w.copied})$`) }) }
  blank(name) { return this.by('textbox', name) }
  get raw() { return this.by('textbox', this.w.command) }

  text() {
    return this.ui.evaluate(() => [...document.querySelector('main').children]
      .filter((el) => el.getAttribute('role') !== 'status' && el.checkVisibility()).map((el) => el.innerText).join('\n').replace(/\s+/g, ' '))
  }

  async shows(...wanted) {
    for (const text of wanted) await holds(async () => (text instanceof RegExp ? text.test(await this.text()) : (await this.text()).includes(text)), `not on screen: ${text}`)
  }

  async lacks(...unwanted) {
    for (const text of unwanted) await holds(async () => !(await this.text()).includes(text), `still on screen: ${text}`)
  }

  announced() { return this.ui.getByRole('status').textContent() }
  sentence() { return this.by('group', this.w.command).evaluate((el) => [...el.childNodes].map((node) => (node.getAttribute?.('role') === 'textbox' ? node.textContent || `<${node.getAttribute('aria-label')}>` : node.textContent)).join('')) }
  rows() { return this.ui.getByRole('option').evaluateAll((all) => all.map((el) => el.innerText.split('\n')[0])) }
  selected() { return this.ui.getByRole('option', { selected: true }).evaluateAll((all) => all.map((el) => el.innerText.split('\n')[0])) }
  counts() { return this.ui.getByRole('tablist').last().getByRole('tab').allInnerTexts() }
  focused(locator) { return locator.evaluate((el) => el === document.activeElement) }

  async settle() {
    await this.ui.evaluate(() => new Promise((done) => setTimeout(done, 60)))
  }

  async noReceipt() {
    await this.settle()
    assert.equal(await this.copyButton.innerText(), this.w.copy)
    assert.equal(await this.announced(), '')
    assert.equal(await this.raw.count(), 0)
    assert.doesNotMatch(await this.text(), /Copied|已复制|Clipboard failed|没能写入剪贴板/)
  }

  async copied() {
    await eventually(() => this.copyButton.innerText(), this.w.copied)
  }

  async pendingRefresh() {
    const gate = this.host.hold('status')
    await this.tab(this.w.setup).click()
    await this.ui.getByRole('button', { name: /^(Retry|重试)$/ }).click()
    await eventually(() => gate.waiting, 1)
    await this.tab(this.w.quick).click()
    return gate
  }

  async openRole(role) {
    await this.ui.getByRole('button', { name: `${this.w.edit} ${role}`, exact: true }).click()
  }

  async shot(name) {
    if (outDir) await this.page.screenshot({ path: join(outDir, `${name}.png`) })
  }
}

function withPanels(check) {
  return async (t) => {
    const panels = []
    const open = async ({ lang = 'en', shell, width, height, theme, navigatorLocale, hello, ...options } = {}) => {
      const host = fakeHost(options)
      const panel = new Panel(await openPanel(browser, { host, shell, width, height, theme, navigatorLocale, hello, locale: lang === 'zh' ? 'zh-CN' : 'en-US' }), lang)
      panels.push(panel)
      t.after(() => panel.close())
      if (hello === undefined) await eventually(() => panel.ui.locator('html').getAttribute('lang'), lang === 'zh' ? 'zh-CN' : 'en')
      return panel
    }
    const openQuick = async (options) => {
      const panel = await open(options)
      await panel.search.waitFor()
      return panel
    }
    const openSetup = async (options) => {
      const panel = await open(options)
      await panel.tab(panel.w.setup).click()
      await panel.shows('Role Overrides')
      return panel
    }
    try {
      await check({ open, openQuick, openSetup })
    } catch (err) {
      err.stack += `\nPanel problems: ${JSON.stringify(panels.flatMap((panel) => panel.problems))}`
      throw err
    }
    for (const panel of panels) assert.deepEqual(panel.problems, [])
  }
}

const itemsOf = (lang, prefix, kind = 'all', query = '') => quickStartIndex(query, lang, prefix, kind).groups.flatMap((group) => group.items)
const BUG = {
  en: (symptom = '<symptom>', prefix = '/') => `${prefix}poteto-mode Fix ${symptom}. Reproduce it first, use ${prefix}tdd if a local test fits, and show before and after output.`,
  zh: (symptom = '<现象>', prefix = '/') => `${prefix}poteto-mode 修复 ${symptom}。先复现，有本地单测就用 ${prefix}tdd，给出修复前后的输出。`,
}

const inView = (locator) => locator.evaluate((el) => {
  const box = el.getBoundingClientRect()
  const inside = box.top >= 0 && box.left >= 0 && box.bottom <= innerHeight && box.right <= innerWidth
  const points = [[box.left + 4, box.top + 4], [box.left + box.width / 2, box.top + box.height / 2], [box.right - 4, box.bottom - 4]]
  return inside && points.every(([x, y]) => el.contains(document.elementFromPoint(x, y)))
})

function layoutFaults() {
  const faults = []
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = (color) => {
    canvas.clearRect(0, 0, 1, 1)
    canvas.fillStyle = color
    canvas.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const over = ([r, g, b, a], under) => [r, g, b].map((channel, i) => channel * a + under[i] * (1 - a))
  const backdrop = (el) => {
    if (!el) return [255, 255, 255]
    const color = rgba(getComputedStyle(el).backgroundColor)
    return color[3] === 1 ? color.slice(0, 3) : over(color, backdrop(el.parentElement))
  }
  const luminance = (color) => {
    const [r, g, b] = color.map((channel) => channel / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const checkText = (el, color, text) => {
    const under = backdrop(el)
    const [hi, lo] = [luminance(over(rgba(color), under)), luminance(under)].sort((a, b) => b - a)
    const ratio = (hi + 0.05) / (lo + 0.05)
    if (ratio < 4.5) faults.push(`contrast ${ratio.toFixed(2)}: ${text}`)
  }
  const root = document.documentElement
  if (root.scrollWidth > root.clientWidth) faults.push(`document is ${root.scrollWidth - root.clientWidth}px too wide`)
  for (const el of document.querySelectorAll('main, main *')) {
    const box = el.getBoundingClientRect()
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || box.width <= 1 || !box.height) continue
    const label = `${el.tagName.toLowerCase()} "${(el.innerText ?? '').slice(0, 40)}"`
    const style = getComputedStyle(el)
    if (box.left < -0.5 || box.right > innerWidth + 0.5) faults.push(`outside the panel: ${label}`)
    if (/auto|scroll/.test(style.overflowY) && el.scrollWidth > el.clientWidth) faults.push(`scrolls sideways: ${label}`)
    if (el.matches('button') && el.scrollWidth > el.clientWidth + 1) faults.push(`text leaves its button: ${label}`)
    if (el.closest(':disabled')) continue
    if ([...el.childNodes].some((node) => node.nodeType === 3 && node.data.trim())) checkText(el, style.color, label)
    const before = getComputedStyle(el, '::before')
    if (/^["']?.*\w/.test(before.content) && before.content !== 'none') checkText(el, before.color, `placeholder ${before.content}`)
    if (el.matches('input') && !el.value) checkText(el, getComputedStyle(el, '::placeholder').color, 'search placeholder')
  }
  return faults
}

async function measure(open, name, options, prepare) {
  await Promise.all(LANGS.map(async (lang) => {
    const panel = await open({ lang, ...options })
    await prepare(panel)
    for (const width of [360, 420]) {
      await panel.page.setViewportSize({ width, height: 915 })
      for (const theme of ['light', 'dark']) {
        await panel.send({ theme, locale: lang === 'zh' ? 'zh-CN' : 'en-US' })
        await panel.settle()
        const id = `${name}-${width}-${theme}-${lang}`
        await panel.shot(id)
        assert.deepEqual(await panel.ui.evaluate(layoutFaults), [], id)
      }
    }
  }))
}

const LONG_MODEL = { id: 'anthropic/claude-opus-5-6-20261130-extended-thinking-preview-with-1m-context-window', label: 'ClaudeOpus56ExtendedThinkingPreviewWith1MContextWindow_NoBreaksAnywhere', isDefault: true, efforts: EFFORTS }
const LONG_MODELS = { ...MODELS, claude: [LONG_MODEL, ...MODELS.claude.slice(1)] }
const LONG_PATHS = ['~/.pstack-orca', '~/.codex/skills/poteto-mode/an-unusually-long-directory-name-without-any-break-opportunity-inside-it/SKILL.md']
const OVERRIDES = {
  code: [{ agent: 'claude', model: LONG_MODEL.id, effort: 'xhigh' }, { agent: 'codex', model: 'gpt-5.4', effort: 'high' }],
  judgment: { agent: 'claude', model: 'gone-model-that-no-longer-exists-in-the-catalog' },
  swarm: { agent: 'copilot' },
  reviewers: [{ agent: 'codex' }, [{ agent: 'antigravity', model: 'gemini-4-neon', effort: 'xhigh' }, { agent: 'claude', model: LONG_MODEL.id, effort: 'high' }]],
  judge: [{ agent: 'codex' }, { agent: 'antigravity' }],
}

const press = (panel, keys) => keys.reduce((done, key) => done.then(() => panel.page.keyboard.press(key)), Promise.resolve())

const GUIDE_FROM_SEARCH = [
  { before: 'example', query: 'tdd', picked: 'skill', sections: { before: 'prompts', picked: 'catalog' } },
  { before: 'skill', query: 'pr', picked: 'example', sections: { before: 'catalog', picked: 'prompts' } },
]

const guideFromSearch = ({ before, query, picked, sections }, lang) => async ({ openQuick }) => {
  const panel = await openQuick({ lang })
  const expected = []
  const opens = async (section) => {
    await panel.button(panel.w.guide).click()
    expected.push({ section, lang })
    await eventually(() => panel.host.guides(), expected)
    await eventually(() => panel.button(panel.w.guide).getAttribute('aria-busy'), 'false')
  }
  const isSelected = async (kind) => assert.equal(await panel.kind(kind).getAttribute('aria-selected'), 'true')

  await panel.kind(before).click()
  await panel.search.fill(query)
  await opens(sections.before)
  await panel.kind(picked).click()
  await isSelected(picked)
  await opens(sections.picked)
  await panel.button(panel.w.clear).click()
  await isSelected(before)
  await opens(sections.before)
}

const checks = {
  'shells: the host message sets language and theme, and a reload keeps the picked language where storage exists': async ({ open }) => {
    await Promise.all(['guest', 'parent'].map(async (shell) => {
      const panel = await open({ shell, lang: 'zh', hello: null })
      const background = () => panel.ui.evaluate(() => getComputedStyle(document.body).backgroundColor)
      await panel.shows('Quick Start', 'Fix a bug')
      assert.equal(await background(), DARK)
      await panel.send({ theme: 'light', locale: 'zh-CN' })
      await panel.shows('速查', '修复缺陷')
      assert.equal(await panel.ui.locator('html').getAttribute('lang'), 'zh-CN')
      assert.equal(await background(), LIGHT)
      await panel.send({ theme: 'dark', locale: 'zh-CN' })
      assert.equal(await background(), DARK)

      await panel.button(LANG_SWITCH.zh).click()
      await panel.shows('Quick Start', 'Fix a bug')
      await panel.send({ theme: 'light', locale: 'zh-CN' })
      await panel.shows('Quick Start', 'Fix a bug')
      assert.equal(await panel.ui.evaluate(() => { try { return typeof localStorage.length } catch { return 'blocked' } }), shell === 'guest' ? 'number' : 'blocked')
      await panel.reload()
      await panel.send({ theme: 'light', locale: 'zh-CN' })
      await panel.shows(shell === 'guest' ? 'Fix a bug' : '修复缺陷')
    }))
  },

  'shells: a copy, a failed copy and a saved route work in the sandboxed frame': async ({ openQuick }) => {
    const panel = await openQuick({ shell: 'parent' })
    await panel.blank('symptom').fill('login fails')
    await panel.copyButton.click()
    await panel.copied()
    assert.deepEqual(panel.host.copies(), [BUG.en('login fails')])
    panel.host.answers['open-guide'] = () => ({ ok: false, message: 'blocked' })
    await panel.copyButton.click()
    await panel.shows(panel.w.failed)
    await panel.tab('Setup').click()
    await panel.openRole('code')
    await panel.by('combobox', 'code CLI').selectOption('codex')
    await eventually(() => panel.host.saves(), [{ code: { agent: 'codex' } }])
  },

  'copy: all 78 items give their exact command in both languages and prefixes': async ({ openQuick }) => {
    const skills = join(ROOT, 'tree', 'skills')
    const names = readdirSync(skills).filter((name) => existsSync(join(skills, name, 'SKILL.md'))).sort()
    assert.equal(names.length, 64)
    await Promise.all(LANGS.flatMap((lang) => ['/', '$'].map(async (prefix) => {
      const panel = await openQuick({ lang })
      await panel.by('radio', starts(prefix), false).click()
      const shown = await panel.ui.evaluate(async ({ copy, copied, command }) => {
        const all = (selector, root = document) => [...root.querySelectorAll(selector)].filter((el) => el.checkVisibility())
        const button = () => all('button').find((el) => [copy, copied].includes(el.innerText.trim()))
        const seen = []
        const copyRows = async () => {
          for (const index of all('[role=option]').keys()) {
            all('[role=option]')[index].click()
            button().click()
            while (button().innerText.trim() !== copied) await new Promise((done) => setTimeout(done))
            const sentence = all(`[role=group][aria-label="${command}"]`)[0]
            seen.push([...sentence.childNodes].map((node) => (node.getAttribute?.('role') === 'textbox' ? `<${node.getAttribute('aria-label')}>` : node.textContent)).join('').trim())
          }
        }
        for (const kind of [0, 1, 2]) {
          all('[role=tablist]').at(-1).children[kind].click()
          const folds = all('[aria-expanded]').filter((el) => el.matches('button')).length
          if (!folds) await copyRows()
          for (let i = 0; i < folds; i++) {
            const fold = all('button[aria-expanded]')[i]
            if (fold.getAttribute('aria-expanded') === 'false') fold.click()
            await copyRows()
          }
        }
        return seen
      }, panel.w)
      const commands = panel.host.copies()
      const expected = itemsOf(lang, prefix).map((item) => item.code)
      assert.equal(expected.length, 78)
      assert.deepEqual(commands, expected)
      assert.equal(shown.length, 78)
      const bare = commands.filter((command) => !command.includes(' '))
      assert.deepEqual([...bare].sort(), names.map((name) => prefix + name))
      const examples = commands.filter((command) => command.includes(' '))
      assert.equal(new Set(examples).size, 14)
      assert.deepEqual(shown.slice(0, 14), examples)
      assert.ok(examples.every((command) => command.startsWith(`${prefix}poteto-mode `)))
      assert.equal(examples[0], BUG[lang](undefined, prefix))
      const foreign = prefix === '/' ? /(^|\s)\$[a-z]/ : /(^|\s)\/[a-z]/
      assert.deepEqual(commands.filter((command) => foreign.test(command)), [])
    })))
  },

  'scenarios: 14 rows with their boundary fit without scrolling, and only the merge queue is amber': async ({ openQuick }) => {
    await Promise.all(LANGS.flatMap((lang) => [360, 420].map(async (width) => {
      const panel = await openQuick({ lang, width, height: 915 })
      const rows = panel.ui.getByRole('option')
      assert.equal(await rows.count(), 14)
      for (const row of await rows.all()) assert.ok(await inView(row), `${lang} ${width}: ${await row.innerText()}`)
      const parts = await rows.evaluateAll((all) => all.map((row) => {
        const leaves = [...row.querySelectorAll('*')].filter((el) => !el.children.length && el.textContent.trim())
        return leaves.map((el) => ({ text: el.innerText, color: getComputedStyle(el).color, cut: el.scrollWidth > el.clientWidth }))
      }))
      assert.ok(parts.every((leaves) => leaves.length === 2 && leaves.every(({ text, cut }) => text && !cut)), JSON.stringify(parts))
      const plain = parts[0][1].color
      const amber = parts.filter(([title, boundary]) => boundary.color !== plain || title.color !== parts[0][0].color)
      assert.deepEqual(amber.map(([title]) => title.text), [panel.w.merge])
      const [r, g, b] = amber[0][1].color.match(/\d+/g).map(Number)
      assert.ok(r > g && g > b + 40, amber[0][1].color)
      const heading = (text) => panel.ui.getByRole('heading', { level: 2 }).filter({ hasText: text }).evaluate((el) => getComputedStyle(el.lastElementChild).color)
      const usual = await heading(panel.w.bug)
      await panel.row(panel.w.merge).click()
      assert.equal(await heading(panel.w.merge), amber[0][1].color)
      assert.notEqual(usual, amber[0][1].color)
      await panel.shot(`scenarios-${width}-${lang}`)
    })))
  },

  'accordion: one group is open, closed groups name their items, and every item can be reached': async ({ openQuick }) => {
    const panel = await openQuick()
    for (const [kind, groups, total] of [['skill', 6, 40], ['principle', 5, 24]]) {
      await panel.kind(kind).click()
      const headers = panel.ui.locator('button[aria-expanded]')
      const model = quickStartIndex('', 'en', '/', kind).groups
      const short = (id) => id.replace(/^principle-/, '')
      assert.equal(await headers.count(), groups)
      const reached = []
      for (const [index, group] of model.entries()) {
        if (index) await headers.nth(index).click()
        assert.deepEqual(await headers.evaluateAll((all) => all.map((el) => el.getAttribute('aria-expanded') === 'true')), model.map((_, i) => i === index))
        for (const [other, { items }] of model.entries()) {
          if (other === index) continue
          const text = (await headers.nth(other).innerText()).split(/\s+/)
          assert.ok(items.every(({ id }) => text.includes(short(id))), text.join(' '))
        }
        const names = (await panel.rows()).map((name) => name.replace(/^\//, ''))
        assert.deepEqual(names, group.items.map(({ id }) => short(id)))
        for (const row of await panel.ui.getByRole('option').all()) {
          await row.scrollIntoViewIfNeeded()
          assert.ok(await inView(row))
        }
        reached.push(...names)
      }
      assert.equal(new Set(reached).size, total)
      assert.ok(reached.every((name) => !name.startsWith('principle-')))
      await headers.last().click()
      assert.equal(await panel.ui.getByRole('option').count(), 0)
      await headers.last().click()
    }
    await panel.row('encode-lessons-in-structure').click()
    await panel.copyButton.click()
    await eventually(() => panel.host.copies(), ['/principle-encode-lessons-in-structure'])
  },

  'blanks: typed text goes into the exact command, and the receipt counts what is still empty': async ({ openQuick }) => {
    const panel = await openQuick()
    const copyAndRead = async () => {
      const before = panel.host.copies().length
      await panel.copyButton.click()
      await panel.copied()
      await eventually(() => panel.host.copies().length, before + 1)
      return [panel.host.copies().at(-1), await panel.announced()]
    }
    await panel.row('Add a feature').click()
    const feature = (a = '<feature>', b = '<acceptance criteria>', c = '<existing behavior>') => `/poteto-mode Add ${a}, verify ${b} and preserve ${c}.`
    assert.deepEqual(await copyAndRead(), [feature(), 'Copied. 3 blanks left to fill'])
    await panel.shows('Copied. 3 blanks left to fill')
    await panel.blank('feature').click()
    await panel.page.keyboard.type('dark mode')
    assert.deepEqual(await copyAndRead(), [feature('dark mode'), 'Copied. 2 blanks left to fill'])
    await panel.blank('acceptance criteria').fill('contrast')
    assert.deepEqual(await copyAndRead(), [feature('dark mode', 'contrast'), 'Copied. 1 blank left to fill'])
    await panel.blank('existing behavior').fill('$& <b>bold</b>')
    assert.deepEqual(await copyAndRead(), [feature('dark mode', 'contrast', '$& <b>bold</b>'), 'Copied. Paste it in chat'])
    assert.equal(await panel.sentence(), feature('dark mode', 'contrast', '$& <b>bold</b>'))

    await panel.by('radio', starts('$'), false).click()
    assert.deepEqual(await copyAndRead(), [feature('dark mode', 'contrast', '$& <b>bold</b>').replace('/', '$'), 'Copied. Paste it in chat'])
    await panel.blank('feature').click()
    await press(panel, ['Control+A', 'Delete'])
    assert.equal(await panel.sentence(), feature(undefined, 'contrast', '$& <b>bold</b>').replace('/', '$'))
    assert.deepEqual(await copyAndRead(), [feature(undefined, 'contrast', '$& <b>bold</b>').replace('/', '$'), 'Copied. 1 blank left to fill'])

    await panel.blank('feature').click()
    await panel.page.keyboard.insertText('first line\n  second\u00a0line\n')
    assert.equal((await copyAndRead())[0], feature('first line second line', 'contrast', '$& <b>bold</b>').replace('/', '$'))

    await panel.kind('skill').click()
    await panel.row('$poteto-help').click()
    assert.deepEqual(await copyAndRead(), ['$poteto-help', 'Copied. Paste it in chat'])
    await panel.blank(panel.w.request).fill('which skill reviews a PR?')
    assert.deepEqual(await copyAndRead(), ['$poteto-help which skill reviews a PR?', 'Copied. Paste it in chat'])
    await panel.kind('example').click()
    await panel.row('Open a PR').click()
    assert.deepEqual(await copyAndRead(), ['$poteto-mode open the PR. Include verification output in the description.', 'Copied. Paste it in chat'])
    await holds(async () => (await panel.copyButton.innerText()) === 'Copy', 'the receipt fades')
    await panel.shows('For Codex')
  },

  'blanks: each language keeps its own text, in its own order': async ({ openQuick }) => {
    const panel = await openQuick()
    await panel.row('Speed up a slow operation').click()
    for (const [name, text] of [['operation', 'The build'], ['time', '90 seconds'], ['sample', 'the big repo']]) await panel.blank(name).fill(text)
    await panel.button(LANG_SWITCH.en).click()
    panel.w = WORDS.zh
    assert.equal(await panel.sentence(), '/poteto-mode <操作> 在 <样例> 上耗时 <时间>。先采样定位瓶颈，优化后用同一样例复测。')
    for (const [name, text] of [['操作', '构建'], ['样例', '大仓'], ['时间', '90 秒']]) await panel.blank(name).fill(text)
    await panel.copyButton.click()
    await eventually(() => panel.host.copies(), ['/poteto-mode 构建 在 大仓 上耗时 90 秒。先采样定位瓶颈，优化后用同一样例复测。'])
    await panel.button(LANG_SWITCH.zh).click()
    panel.w = WORDS.en
    await panel.copyButton.click()
    await eventually(() => panel.host.copies().at(-1), '/poteto-mode The build takes 90 seconds on the big repo. Profile it, fix the bottleneck and repeat the measurement.')
  },

  'blanks: a status answer that arrives while typing keeps the text and the caret': async ({ open }) => {
    const panel = await open({ installed: ['codex'], answers: { status: () => ({ ok: false, message: 'config.json is unreadable' }) } })
    await panel.shows('config.json is unreadable')
    delete panel.host.answers.status
    const gate = await panel.pendingRefresh()
    await panel.blank('symptom').click()
    await panel.page.keyboard.type('login fails')
    await press(panel, Array(5).fill('ArrowLeft'))
    gate.open()
    await panel.lacks('config.json is unreadable')
    await eventually(() => panel.sentence(), BUG.en('login fails', '$'), 'the prefix follows the only installed host')
    assert.ok(await panel.focused(panel.blank('symptom')))
    await panel.page.keyboard.type('page ')
    await panel.copyButton.click()
    await eventually(() => panel.host.copies(), [BUG.en('login page fails', '$')])
  },

  'blanks: a command over 1024 characters is refused in the panel': async ({ openQuick }) => {
    const panel = await openQuick()
    const room = 1024 - BUG.en('').length
    await panel.blank('symptom').fill('x'.repeat(room + 1))
    await panel.copyButton.click()
    await panel.shows(panel.w.long)
    assert.equal(await panel.announced(), panel.w.long)
    await panel.settle()
    assert.deepEqual(panel.host.copies(), [])
    await panel.blank('symptom').fill('x'.repeat(room))
    await panel.lacks(panel.w.long)
    await panel.copyButton.click()
    await panel.copied()
    assert.equal(panel.host.copies()[0].length, 1024)
  },

  'failure: every way to fail selects the full command for Ctrl+C and leads back to editing': async ({ openQuick }) => {
    const ways = {
      refused: () => ({ ok: false, code: 'io_error', message: 'blocked' }),
      unconfirmed: () => ({ ok: true }),
      rejected: () => { throw new Error('the worker stopped') },
    }
    await Promise.all(Object.entries(ways).map(async ([way, answer]) => {
      const lang = way === 'refused' ? 'zh' : 'en'
      const panel = await openQuick({ lang, answers: { 'open-guide': answer } })
      await panel.blank(panel.w.symptom).fill('登录 <b>失败</b>')
      await panel.copyButton.click()
      await panel.shows(panel.w.failed)
      assert.equal(await panel.announced(), panel.w.failed)
      assert.equal(await panel.raw.innerText(), BUG[lang]('登录 <b>失败</b>'))
      await panel.ui.evaluate(() => {
        window.taken = []
        document.addEventListener('copy', (event) => {
          event.preventDefault()
          window.taken.push(getSelection().toString())
        })
      })
      await panel.page.keyboard.press('Control+C')
      assert.deepEqual(await panel.ui.evaluate(() => window.taken), [BUG[lang]('登录 <b>失败</b>')])
      assert.equal(await panel.copyButton.innerText(), panel.w.copy)
      assert.doesNotMatch(await panel.text(), /Copied|已复制/)
      await panel.shot(`failure-${way}`)

      await panel.tab(panel.w.setup).click()
      await panel.tab(panel.w.quick).click()
      await panel.shows(panel.w.failed)
      await panel.button(panel.w.back).click()
      assert.equal(await panel.blank(panel.w.symptom).innerText(), '登录 <b>失败</b>')
      await panel.page.keyboard.type('!')
      assert.equal(await panel.sentence(), BUG[lang]('登录 <b>失败</b>!'))
      await panel.lacks(panel.w.failed)

      await panel.search.fill(lang === 'zh' ? 'PR' : 'pull request')
      await panel.copyButton.click()
      await panel.shows(panel.w.failed)
      assert.equal(await panel.button(panel.w.back).count(), 0)
      await panel.page.keyboard.press('ArrowDown')
      await panel.lacks(panel.w.failed)
    }))
  },

  'copies: while one is in flight only the latest click is sent, and only it gets the receipt': async ({ openQuick }) => {
    const panel = await openQuick()
    const gate = panel.host.hold('open-guide')
    for (const name of ['Fix a bug', 'Refactor', 'Open a PR']) {
      await panel.row(name).click()
      await panel.copyButton.click()
    }
    await panel.settle()
    assert.deepEqual(panel.host.copies(), [BUG.en()])
    gate.next()
    await eventually(() => panel.host.copies().length, 2)
    await panel.noReceipt()
    gate.open()
    await panel.copied()
    assert.deepEqual(panel.host.copies(), [BUG.en(), '/poteto-mode open the PR. Include verification output in the description.'])
    await panel.shows('Copied. Paste it in chat')
    assert.deepEqual(await panel.selected(), ['Open a PR'])
  },

  'copies: a late answer shows nothing once the command has changed, even after coming back': async ({ openQuick }) => {
    const changes = {
      selection: [(p) => p.row('Refactor').click(), (p) => p.row('Fix a bug').click()],
      prefix: [(p) => p.by('radio', starts('$'), false).click(), (p) => p.by('radio', starts('/'), false).click()],
      language: [async (p) => { await p.button(LANG_SWITCH.en).click(); p.w = WORDS.zh }, async (p) => { await p.button(LANG_SWITCH.zh).click(); p.w = WORDS.en }],
      blank: [(p) => p.blank('symptom').fill('x'), (p) => p.blank('symptom').fill('')],
      category: [(p) => p.kind('skill').click(), (p) => p.kind('example').click()],
    }
    await Promise.all(Object.entries(changes).flatMap(([name, [away, back]]) => [true, false].map(async (ok) => {
      const panel = await openQuick()
      if (!ok) panel.host.answers['open-guide'] = () => ({ ok: false, message: 'blocked' })
      const early = panel.host.hold('open-guide')
      await panel.copyButton.click()
      await eventually(() => early.waiting, 1)
      await away(panel)
      early.open()
      await panel.noReceipt()
      await back(panel)
      await panel.noReceipt()

      const late = panel.host.hold('open-guide')
      await panel.copyButton.click()
      await eventually(() => late.waiting, 1)
      await away(panel)
      await back(panel)
      late.open()
      await panel.noReceipt()
      assert.deepEqual(panel.host.copies(), [BUG.en(), BUG.en()], name)
    })))
  },

  'copies: a prefix that flips with the installed hosts drops a finished and a pending receipt': async ({ openQuick }) => {
    const installAntigravity = async (panel) => {
      await panel.tab('Setup').click()
      await panel.button('Install Antigravity').click()
      await panel.shows('Antigravity is up to date. 12 files written.')
      await panel.tab('Quick Start').click()
      await eventually(() => panel.sentence(), BUG.en())
    }
    await Promise.all([
      async () => {
        const panel = await openQuick({ installed: ['codex'] })
        await panel.shows('For Codex')
        await panel.copyButton.click()
        await panel.copied()
        await installAntigravity(panel)
        await panel.shows('For Claude Code or Antigravity')
        assert.equal(await panel.copyButton.innerText(), 'Copy')
        await panel.by('radio', starts('$'), false).click()
        assert.equal(await panel.copyButton.innerText(), 'Copy')
        assert.deepEqual(panel.host.copies(), [BUG.en(undefined, '$')])
      },
      ...[true, false].map((ok) => async () => {
        const panel = await openQuick({ installed: ['codex'], answers: ok ? {} : { 'open-guide': () => ({ ok: false, message: 'blocked' }) } })
        const gate = panel.host.hold('open-guide')
        await panel.copyButton.click()
        await installAntigravity(panel)
        gate.open()
        await panel.settle()
        assert.equal(await panel.copyButton.innerText(), 'Copy')
        assert.equal(await panel.raw.count(), 0)
        assert.doesNotMatch(await panel.text(), /Copied|Clipboard failed/)
      }),
    ].map((run) => run()))
  },

  'IME: keys that belong to a composition do nothing in the search box or a blank': async ({ openQuick }) => {
    const panel = await openQuick()
    const send = (locator, key, flags) => locator.evaluate((el, [name, init]) => {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }))
    }, [key, flags])
    await panel.search.fill('修bug')
    await eventually(() => panel.selected(), ['Fix a bug'])
    for (const flags of [{ isComposing: true }, { keyCode: 229 }]) {
      for (const key of ['Enter', 'ArrowDown', 'ArrowUp', 'Escape', '/']) await send(panel.search, key, flags)
      await panel.noReceipt()
      assert.deepEqual([await panel.search.inputValue(), await panel.selected(), panel.host.copies()], ['修bug', ['Fix a bug'], []])
      const blank = panel.blank('symptom')
      await blank.click()
      for (const key of ['Enter', 'Escape', '/']) await send(blank, key, flags)
      await panel.noReceipt()
      assert.ok(await panel.focused(blank))
      await panel.row('Fix a bug').click()
      for (const key of ['ArrowDown', '/', 'Enter']) await send(panel.row('Fix a bug'), key, flags)
      await panel.noReceipt()
      assert.ok(await panel.focused(panel.row('Fix a bug')))
      assert.deepEqual(panel.host.copies(), [])
      await panel.search.click()
    }
    await send(panel.search, 'ArrowDown', {})
    assert.deepEqual(await panel.selected(), ['/tdd'], 'the same event without the flags works')
    await send(panel.search, 'Enter', {})
    await eventually(() => panel.host.copies(), ['/tdd'])
    await send(panel.search, 'Escape', {})
    assert.equal(await panel.search.inputValue(), '')
  },

  'IME: a real composition survives a status answer and a language change': async ({ open }) => {
    const panel = await open({ answers: { status: () => ({ ok: false, message: 'config.json is unreadable' }) } })
    await panel.shows('config.json is unreadable')
    const cdp = await panel.context.newCDPSession(panel.page)
    const compose = (text) => cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
    const imeEnter = () => cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229 })

    const searching = await panel.pendingRefresh()
    await panel.search.click()
    await compose('xiu')
    searching.open()
    await compose('xiubug')
    await imeEnter()
    await panel.settle()
    assert.equal(await panel.search.inputValue(), 'xiubug')
    await cdp.send('Input.insertText', { text: '修bug' })
    await eventually(() => panel.selected(), ['Fix a bug'])
    assert.equal(await panel.search.inputValue(), '修bug')
    assert.deepEqual(panel.host.copies(), [])

    const typing = await panel.pendingRefresh()
    delete panel.host.answers.status
    panel.host.state.installed = new Set(['codex'])
    await panel.blank('symptom').click()
    await compose('deng')
    typing.open()
    await panel.settle()
    await compose('denglu')
    await imeEnter()
    await panel.settle()
    assert.equal(await panel.blank('symptom').innerText(), 'denglu')
    await cdp.send('Input.insertText', { text: '登录' })
    await panel.page.keyboard.type(' ok')
    await eventually(() => panel.sentence(), BUG.en('登录 ok', '$'))
    assert.deepEqual(panel.host.copies(), [])
    await panel.page.keyboard.press('Enter')
    await eventually(() => panel.host.copies(), [BUG.en('登录 ok', '$')])

    await compose('ye')
    await panel.send({ theme: 'dark', locale: 'zh-CN' })
    await compose('yemian')
    assert.equal(await panel.sentence(), BUG.en('登录 okyemian', '$'), 'a language change waits for the composition')
    await cdp.send('Input.insertText', { text: '页面' })
    await panel.shows('修复缺陷')
    await panel.button(LANG_SWITCH.zh).click()
    await eventually(() => panel.sentence(), BUG.en('登录 ok页面', '$'))
  },

  'keyboard: search, arrows, Enter and Esc work without the mouse': async ({ openQuick }) => {
    const panel = await openQuick()
    const { keyboard } = panel.page
    const copies = () => panel.host.copies()
    await keyboard.press('/')
    assert.ok(await panel.focused(panel.search))
    assert.equal(await panel.search.inputValue(), '')
    await keyboard.type('修bug')
    await keyboard.press('Enter')
    await eventually(copies, [BUG.en()])
    await panel.copied()
    await keyboard.press('ArrowDown')
    assert.deepEqual(await panel.selected(), ['/tdd'])
    assert.ok(await panel.focused(panel.search))
    await keyboard.press('ArrowDown')
    assert.deepEqual(await panel.selected(), ['/tdd'])
    await keyboard.down('Enter')
    await keyboard.down('Enter')
    await keyboard.down('Enter')
    await keyboard.up('Enter')
    await panel.settle()
    assert.deepEqual(copies(), [BUG.en(), '/tdd'])
    await keyboard.press('ArrowUp')
    assert.deepEqual(await panel.selected(), ['Fix a bug'])
    await keyboard.press('Escape')
    assert.equal(await panel.search.inputValue(), '')
    assert.ok(await panel.focused(panel.search))
    assert.equal((await panel.rows()).length, 14)

    await keyboard.type('nothing-matches-this')
    await panel.shows('No matching commands or examples')
    await press(panel, ['ArrowDown', 'Enter'])
    await panel.settle()
    assert.equal(copies().length, 2)
    await keyboard.press('Escape')

    await panel.row('Add a feature').click()
    await keyboard.press('ArrowDown')
    assert.ok(await panel.focused(panel.row('Refactor')))
    await keyboard.press('Enter')
    await eventually(() => copies().length, 3)
    assert.match(copies()[2], /^\/poteto-mode Refactor <module>/)
    await panel.blank('module').click()
    await keyboard.type('src/a/b')
    await keyboard.press('Enter')
    await eventually(() => copies().at(-1), '/poteto-mode Refactor src/a/b with zero external behavior change. Record baseline output first, then prove the same inputs give identical output.')
    assert.equal(await panel.blank('module').innerText(), 'src/a/b')
    await keyboard.press('Escape')
    assert.ok(await panel.focused(panel.search))

    await panel.kind('example').click()
    await keyboard.press('ArrowRight')
    assert.equal(await panel.kind('skill').getAttribute('aria-selected'), 'true')
    assert.ok(await panel.focused(panel.kind('skill')))
    await press(panel, ['ArrowLeft', 'ArrowLeft'])
    assert.equal(await panel.kind('principle').getAttribute('aria-selected'), 'true')
    await panel.tab('Quick Start').focus()
    await keyboard.press('ArrowRight')
    await panel.shows('Role Overrides')
    assert.ok(await panel.focused(panel.tab('Setup')))
  },

  'search: spoken queries put the intended entry first': async ({ openQuick }) => {
    const panel = await openQuick({ lang: 'zh' })
    const results = async (query) => {
      await panel.search.fill(query)
      return panel.rows()
    }
    const cases = [
      ['修bug', '修复缺陷'], ['修 bug', '修复缺陷'], ['bug fix', '修复缺陷'], ['bug-fix', '修复缺陷'], ['慢', '性能优化'],
      ['睡觉', '过夜运行'], ['im going to bed', '过夜运行'], ["I'm going to bed", '过夜运行'], ['I’m going to bed', '过夜运行'],
      ['写文档', '/technical-writing'], ['换会话', '接手分支'], ['代码审查', '/interrogate'], ['清理工作树', '清理工作树'],
      ['new task', '只读调查 / 换题'], ['新任务', '只读调查 / 换题'], [' /DeSLoP ', '/deslop'], ['$principle-model-the-domain', '/principle-model-the-domain'],
      ['how', '/how'], ['trace how', '/how'], ['合并', '合并队列'],
    ]
    for (const [query, first] of cases) {
      assert.equal((await results(query))[0], first, query)
      assert.deepEqual(await panel.selected(), [first], query)
    }
    assert.deepEqual(await results('不合并'), ['跟进 PR', '自动推进队列'])
    for (const query of ['pr', 'PR', 'Pr ']) {
      const names = await results(query)
      assert.deepEqual(names.slice(0, 3), ['开 PR', '跟进 PR', '合并队列'])
      assert.ok(names.every((name) => !name.startsWith('/principle-')))
    }
    assert.deepEqual(await results('执行路径'), ['/how'])
    assert.deepEqual(await results('Requirements & Code'), ['/in-your-own-words', '/sharpen', '/reframe', '/how', '/why', '/teach', '/bro'])
    assert.deepEqual(await results('委派'), ['/principle-guard-the-context-window', '/principle-never-block-on-the-human'])
  },

  'search: tabs count live hits and filter them, and clearing returns to the earlier tab': async ({ openQuick }) => {
    const panel = await openQuick()
    assert.deepEqual(await panel.counts(), ['Tasks 14', 'Skills 40', 'Principles 24'])
    await panel.kind('principle').click()
    await panel.search.fill('修bug')
    await eventually(() => panel.counts(), ['Tasks 1', 'Skills 1', 'Principles 0'])
    assert.deepEqual(await panel.rows(), ['Fix a bug', '/tdd'])
    await panel.kind('skill').click()
    assert.deepEqual(await panel.rows(), ['/tdd'])
    await panel.kind('skill').click()
    assert.deepEqual(await panel.rows(), ['Fix a bug', '/tdd'])
    await panel.kind('principle').click()
    await panel.shows('No matching commands or examples')
    assert.equal(await panel.copyButton.count(), 0)
    await panel.button('Show 2 results in all categories').click()
    assert.deepEqual(await panel.rows(), ['Fix a bug', '/tdd'])
    await panel.search.fill('autopilot')
    assert.deepEqual(await panel.rows(), ['Autopilot a queue', '/pstack-autopilot'])
    await panel.search.fill('nothing-matches-this')
    await eventually(() => panel.counts(), ['Tasks 0', 'Skills 0', 'Principles 0'])
    await panel.button('Look in the full guide').click()
    await eventually(() => panel.host.guides().length, 1)
    await panel.button('Clear search').last().click()
    assert.equal(await panel.kind('principle').getAttribute('aria-selected'), 'true')
    assert.equal((await panel.rows())[0], 'laziness-protocol')
    assert.deepEqual(await panel.counts(), ['Tasks 14', 'Skills 40', 'Principles 24'])
    assert.ok(await panel.focused(panel.search))
  },

  ...Object.fromEntries(LANGS.flatMap((lang) => GUIDE_FROM_SEARCH.map((route) => [
    `guide: ${route.before}, search ${route.query}, ${route.picked} opens ${route.sections.picked}, and clearing the search opens ${route.sections.before} (${lang})`,
    guideFromSearch(route, lang),
  ]))),

  'guide: the button opens the matching section in the shown language': async ({ openQuick }) => {
    const panel = await openQuick()
    const expected = []
    for (const lang of ['en', 'zh']) {
      if (lang === 'zh') await panel.button(LANG_SWITCH.en).click()
      panel.w = WORDS[lang]
      const steps = [[panel.kind('example'), 'prompts'], [panel.kind('skill'), 'catalog'], [panel.kind('principle'), 'catalog'], [panel.tab(panel.w.setup), 'autonomy']]
      for (const [tab, section] of steps) {
        await tab.click()
        await panel.button(panel.w.guide).click()
        expected.push({ section, lang })
        await eventually(() => panel.host.guides(), expected)
        await eventually(() => panel.button(panel.w.guide).getAttribute('aria-busy'), 'false')
      }
      await panel.tab(panel.w.quick).click()
    }
    panel.host.answers['open-guide'] = () => ({ ok: false, message: '端口被占用' })
    await panel.button(panel.w.guide).click()
    await panel.shows('操作失败：端口被占用')
    assert.equal(await panel.announced(), '端口被占用')
    delete panel.host.answers['open-guide']
    await panel.button(panel.w.guide).click()
    await panel.lacks('端口被占用')
  },

  'guide: opening it never clears a failed status, blocks an install or leaves a spinner': async ({ open }) => {
    const message = 'config.json is unreadable'
    const panel = await open({ answers: { status: () => ({ ok: false, message }) } })
    const statuses = () => panel.host.inputs('status').length
    await panel.shows(message)
    assert.equal(await panel.tab('Setup').getAttribute('aria-selected'), 'true')
    for (const view of ['Quick Start', 'Setup']) {
      await panel.tab(view).click()
      await panel.button('Full guide').click()
      await eventually(() => panel.button('Full guide').getAttribute('aria-busy'), 'false')
      await panel.shows(message)
      await panel.lacks('Loading status')
    }
    assert.equal(await panel.button('Retry').count(), 1)
    assert.equal(statuses(), 1)
    panel.host.answers['open-guide'] = () => { throw new Error('no browser tab') }
    await panel.button('Full guide').click()
    await panel.shows('no browser tab', message)

    const gate = panel.host.hold('status')
    await panel.button('Retry').click()
    await panel.shows('Loading status')
    await panel.button('Retry').click()
    await panel.settle()
    assert.equal(statuses(), 2, 'one status request at a time')
    delete panel.host.answers.status
    gate.open()
    await panel.lacks('Loading status', message)
    await panel.shows('Role Overrides')

    const guide = panel.host.hold('open-guide')
    await panel.button('Full guide').click()
    await eventually(() => guide.waiting, 1)
    await panel.button('Update Codex').click()
    await panel.shows('Codex is up to date. 12 files written.')
    guide.open()
    await panel.shows('no browser tab')
  },

  'landing: a healthy install opens Quick Start, and anything that needs attention opens Setup': async ({ open }) => {
    const cases = [
      [{}, 'Quick Start', 'Fix a bug'],
      [{ installed: [] }, 'Setup', 'Install detected CLIs'],
      [{ legacyPaths: ['~/.pstack-orca'] }, 'Setup', '~/.pstack-orca'],
      [{ routingError: 'Unsupported routing field: worker' }, 'Setup', 'Unsupported routing field: worker'],
      [{ answers: { status: () => ({ ok: false, message: 'disk failure' }) } }, 'Setup', 'disk failure'],
      [{ answers: { status: () => { throw new Error('worker is gone') } } }, 'Setup', 'worker is gone'],
    ]
    await Promise.all(cases.map(async ([options, view, text]) => {
      const panel = await open(options)
      await panel.shows(text)
      assert.equal(await panel.tab(view).getAttribute('aria-selected'), 'true', text)
      const routing = panel.ui.getByText('Unsupported routing field: worker')
      if (options.routingError) assert.ok(await inView(routing), 'the invalid routing notice is on screen')
    }))

    const slow = fakeHost()
    const gate = slow.hold('status')
    const panel = await open({ answers: { status: async (input, answer) => { await slow.handle('status'); return answer(input) } } })
    await panel.shows('Loading status')
    gate.open()
    await panel.shows('Fix a bug')

    const recovered = await open({ answers: { status: () => ({ ok: false, message: 'busy' }) } })
    await recovered.shows('busy')
    delete recovered.host.answers.status
    await recovered.button('Retry').click()
    await recovered.shows('Fix a bug')
  },

  'landing: a tab the user picked survives refreshes, and Quick Start links every problem to Setup': async ({ open }) => {
    const panel = await open({ installed: [] })
    await panel.shows('Install detected CLIs')
    await panel.tab('Quick Start').click()
    await panel.shows('Not installed in any CLI yet')
    await panel.button('Install').click()
    await panel.button('Install detected CLIs').click()
    await panel.shows('Codex, Antigravity, Claude Code is up to date. 12 files written.')
    assert.equal(await panel.tab('Setup').getAttribute('aria-selected'), 'true')
    await panel.button('Remove Codex').click()
    await panel.shows('Removed from Codex. 59 files deleted.')
    assert.equal(await panel.tab('Setup').getAttribute('aria-selected'), 'true')

    const troubled = await open({ routingError: 'Unsupported routing field: worker', legacyPaths: ['~/.pstack-orca'] })
    await troubled.tab('Quick Start').click()
    await troubled.shows('Invalid routing config. Defaults apply for now.', 'Old pstack version found', 'Fix a bug')
    await troubled.button('Fix in Setup').click()
    await troubled.shows('~/.pstack-orca', 'Unsupported routing field: worker')

    const failing = await open({
      routing: { code: { agent: 'codex' } }, skipped: [{ path: '~/.agents/skills/teach/SKILL.md', reason: 'existing_unmanaged_file' }],
      answers: { 'save-routing': () => ({ ok: false, code: 'io_error', message: 'disk full' }) },
    })
    await failing.tab('Setup').click()
    await failing.button('Update Codex').click()
    await failing.shows('1 file was not overwritten')
    await failing.button('Reset all').click()
    await failing.shows('disk full')
    await failing.tab('Quick Start').click()
    await failing.shows('Something went wrong: disk full', '1 file was not overwritten')
    await failing.button('Fix in Setup').click()
    await failing.shows('~/.agents/skills/teach/SKILL.md')
  },

  'setup: hosts are grouped by folder and each one updates or is removed alone': async ({ openSetup }) => {
    const panel = await openSetup({ installed: ['codex', 'antigravity', 'claude'] })
    const text = await panel.text()
    assert.equal(text.split('Removing one leaves the other working.').length, 2)
    assert.ok(text.includes('They share ~/.agents/skills'))
    assert.ok(text.includes('Writes ~/.claude/skills'))
    const actions = () => panel.host.calls.filter(({ name }) => ['sync', 'remove'].includes(name)).map(({ name, input }) => `${name}:${input.hosts}`)
    const expected = []
    for (const [id, name] of [['codex', 'Codex'], ['antigravity', 'Antigravity'], ['claude', 'Claude Code']]) {
      for (const [label, call] of [[`Update ${name}`, 'sync'], [`Remove ${name}`, 'remove'], [`Install ${name}`, 'sync']]) {
        await panel.button(label).click()
        expected.push(`${call}:${id}`)
        await eventually(actions, expected)
        await panel.shows(call === 'sync' ? `${name} is up to date. 12 files written.` : `Removed from ${name}. 59 files deleted.`)
      }
      assert.equal(await panel.ui.getByRole('button', { name: /^Update (Codex|Antigravity|Claude Code)$/ }).count(), 3)
    }
    const gate = panel.host.hold('sync')
    await panel.button('Update all installed').click()
    await panel.shows('Syncing')
    for (const name of ['Update Codex', 'Remove Antigravity', 'Update Claude Code', 'Update all installed']) assert.ok(await panel.button(name).isDisabled(), name)
    gate.open()
    await panel.lacks('Syncing')
    assert.equal(actions().at(-1), 'sync:codex,antigravity,claude')

    panel.host.answers.remove = () => { throw new Error('file is locked') }
    await panel.button('Remove Codex').click()
    await panel.shows('file is locked')
    assert.ok(await panel.button('Remove Codex').isEnabled())
  },

  'setup: it names the version, passthrough CLIs, missing CLIs and every role in both languages': async ({ openSetup }) => {
    const panel = await openSetup({ agents: AGENTS.filter(({ id }) => id !== 'antigravity'), installed: ['codex'] })
    await panel.shows(`pstack v${PLUGIN_VERSION}`, 'OpenCode', 'CLI not detected', 'Also detected, not installed yet: Claude Code.', 'Single roles', 'Panel roles',
      'judge · Blind review and Arena cross-judge', 'judgment and prose', 'swarm workers', 'arena runners, interrogate reviewers',
      /Manual skills.*Bots.*pstack-autopilot.*code for writing.*judge.*one cross-vendor blind reviewer.*Arena judge.*reviewers.*full multi-model panel.*judgment.*read-only lookup/)
    await panel.button(LANG_SWITCH.en).click()
    await panel.shows('安装', 'Single roles', 'Panel roles', 'judge · 单席盲审与 Arena 裁判', 'judgment and prose', 'swarm workers', 'arena runners, interrogate reviewers',
      /手动技能.*项目 Bot.*pstack-autopilot.*code 写.*judge.*单席跨厂商盲审.*Arena 裁判.*reviewers 全员.*多模型群审.*judgment 只读查证/)
  },

  'setup: old files block every install until they are cleaned up, then skipped files are listed': async ({ open }) => {
    const skipped = Array.from({ length: 21 }, (_, i) => ({ path: `~/.agents/skills/mine-${String(i + 1).padStart(2, '0')}/SKILL.md`, reason: 'existing_unmanaged_file' }))
    const panel = await open({ installed: [], legacyPaths: LONG_PATHS, skipped })
    await panel.shows('Old pstack version found', ...LONG_PATHS)
    for (const name of ['Install detected CLIs', 'Install Codex', 'Install Claude Code']) assert.ok(await panel.button(name).isDisabled(), name)
    await panel.button('Clean up old files').click()
    await panel.shows('Cleaned up 2 old paths.')
    await panel.lacks('Old pstack version found')
    assert.deepEqual(panel.host.inputs('cleanup-legacy'), [{ confirm: true }])
    await panel.button('Install detected CLIs').click()
    await panel.shows('21 files were not overwritten', 'mine-01/SKILL.md', 'mine-20/SKILL.md')
    await panel.lacks('mine-21/SKILL.md')
    assert.deepEqual(panel.host.inputs('sync'), [{ hosts: ['codex', 'antigravity', 'claude'] }])
  },

  'roles: a primary seat takes a model, an effort and ordered backups': async ({ openSetup }) => {
    const panel = await openSetup({ routing: { code: { agent: 'claude', model: 'opus', effort: 'xhigh' } } })
    const code = () => panel.host.saves().at(-1)?.code
    await panel.shows('Claude · Opus · xhigh', '1 overridden.')
    await panel.openRole('code')
    await panel.button('Add backup').click()
    await eventually(code, [{ agent: 'claude', model: 'opus', effort: 'xhigh' }, { agent: 'codex' }])
    await panel.shows('Saved')
    await panel.button('Move up code Backup 1').click()
    await eventually(code, [{ agent: 'codex' }, { agent: 'claude', model: 'opus', effort: 'xhigh' }])
    await panel.button('Remove code Primary').click()
    await eventually(code, { agent: 'claude', model: 'opus', effort: 'xhigh' })
    await panel.by('combobox', 'code CLI').selectOption('codex')
    await eventually(code, { agent: 'codex' })
    await panel.by('combobox', 'code Model').selectOption('gpt-5.4')
    await eventually(code, { agent: 'codex', model: 'gpt-5.4' })
    await panel.by('combobox', 'code effort').focus()
    await panel.by('combobox', 'code effort').selectOption('high')
    await eventually(code, { agent: 'codex', model: 'gpt-5.4', effort: 'high' })
    assert.ok(await panel.focused(panel.by('combobox', 'code effort')), 'a save keeps the focus on the select')
    await panel.by('combobox', 'code Model').selectOption('')
    await eventually(code, { agent: 'codex' })
    await panel.button('Reset to default').click()
    await eventually(() => panel.host.saves().at(-1), {})
    await panel.button('Done code').click()
    await panel.shows('Works without any setup.')
  },

  'roles: panel roles add and remove entries, and the judge order can change': async ({ openSetup }) => {
    const panel = await openSetup({ routing: { judge: [{ agent: 'claude' }, { agent: 'antigravity' }] } })
    await panel.openRole('judge')
    await panel.button('Move up judge No. 2').click()
    await eventually(() => panel.host.saves().at(-1)?.judge, [{ agent: 'antigravity' }, { agent: 'claude' }])
    await panel.openRole('reviewers')
    await panel.button('Add seats').click()
    await panel.button('Add slot').click()
    await eventually(() => panel.host.saves().at(-1)?.reviewers, [{ agent: 'claude' }, { agent: 'codex' }])
    assert.equal(await panel.button('Move up reviewers Slot 2').count(), 0, 'reviewer slots run in parallel, so slots have no order')
    await panel.button('Remove reviewers Slot 1').click()
    await eventually(() => panel.host.saves().at(-1)?.reviewers, [{ agent: 'codex' }])
    await panel.button('Reset all').click()
    await eventually(() => panel.host.saves().at(-1), {})
  },

  'roles: reviewers supports per-slot primary + ordered backup fallback chains in EN and ZH': async ({ openSetup }) => {
    const panel = await openSetup({ routing: { judge: [{ agent: 'codex' }] } })
    const savedReviewers = () => panel.host.saves().at(-1)?.reviewers
    await panel.openRole('reviewers')
    await panel.button('Add seats').click()
    await panel.by('combobox', 'reviewers Slot 1 CLI').selectOption('codex')
    await eventually(savedReviewers, [{ agent: 'codex' }])
    await panel.button('Add slot').click()
    await panel.by('combobox', 'reviewers Slot 2 CLI').selectOption('antigravity')
    await eventually(savedReviewers, [{ agent: 'codex' }, { agent: 'antigravity' }])

    await panel.button('Add backup reviewers Slot 2').click()
    await eventually(savedReviewers, [{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: 'claude' }]])
    await panel.shows('fallback chain')

    await panel.by('combobox', 'reviewers Slot 2 Backup 1 Model').selectOption('opus')
    await panel.by('combobox', 'reviewers Slot 2 Backup 1 effort').selectOption('high')
    await eventually(savedReviewers, [
      { agent: 'codex' },
      [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus', effort: 'high' }],
    ])

    await panel.button('Move up reviewers Slot 2 Backup 1').click()
    await eventually(savedReviewers, [
      { agent: 'codex' },
      [{ agent: 'claude', model: 'opus', effort: 'high' }, { agent: 'antigravity' }],
    ])
    await panel.button('Move up reviewers Slot 2 Backup 1').click()
    await eventually(savedReviewers, [
      { agent: 'codex' },
      [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus', effort: 'high' }],
    ])

    await panel.button('Done reviewers').click()
    await panel.shows('1. Codex · Use Orca settings', '2. Antigravity · Use Orca settings → Claude · Opus · high')

    await panel.button(LANG_SWITCH.en).click()
    await panel.shows('1. Codex · 用 Orca 设置', '2. Antigravity · 用 Orca 设置 → Claude · Opus · high')
    await panel.ui.getByRole('button', { name: '修改 reviewers', exact: true }).click()
    await panel.shows('席位 2', '主备顺延', '主席位', '备用 1')

    await panel.button(LANG_SWITCH.zh).click()
    await panel.button('Remove reviewers Slot 2 Primary').click()
    await eventually(savedReviewers, [{ agent: 'codex' }, { agent: 'claude', model: 'opus', effort: 'high' }])

    const unavailablePanel = await openSetup({
      routing: { reviewers: [{ agent: 'codex' }, [{ agent: 'copilot' }, { agent: 'claude' }]] },
    })
    await unavailablePanel.shows('copilot not detected', 'Each slot falls over to its next backup on unavailability or quota failure')
  },

  'roles: unavailable seats say what happens instead, and unreadable model lists say so': async ({ openSetup }) => {
    const panel = await openSetup({
      routing: { code: { agent: 'copilot' }, judgment: { agent: 'claude', model: 'gone' }, swarm: [{ agent: 'copilot' }, { agent: 'codex' }], reviewers: [{ agent: 'copilot' }] },
      answers: { 'agent-models': ({ agent }, answer) => (agent === 'codex' ? { ok: false, message: 'timeout' } : answer({ agent })) },
    })
    await panel.shows('copilot not detected', 'The default is used instead, and the reply says so.', 'Claude has no model gone',
      'Falls over to the next backup on startup or quota failure', 'It is skipped. If none are available')
    await panel.openRole('judge')
    await panel.button('Add seats').click()
    await panel.shows('Primary: copilot')
    await panel.by('combobox', 'judge No. 1 CLI').selectOption('codex')
    await panel.shows('Could not load the model list. Orca settings apply for now.')
    await panel.by('combobox', 'judge No. 1 CLI').selectOption('opencode')
    await panel.shows('This CLI always uses the model from Orca settings.')
  },

  'roles: saving over an invalid routing block replaces it': async ({ open }) => {
    const panel = await open({ routingError: 'Unsupported routing field: worker' })
    await panel.shows('Invalid routing config. Defaults apply for now.', 'Saving any change replaces the invalid routing block in config.json.')
    await panel.openRole('code')
    await panel.by('combobox', 'code CLI').selectOption('codex')
    await eventually(() => panel.host.saves(), [{ code: { agent: 'codex' } }])
    await panel.lacks('Invalid routing config', 'Unsupported routing field: worker')
  },

  'saves: a failed save rolls back and drops the queued saves that were built on it': async ({ openSetup }) => {
    const routing = { code: [{ agent: 'claude' }, { agent: 'codex' }] }
    const panel = await openSetup({ routing })
    const gate = panel.host.hold('save-routing')
    panel.host.answers['save-routing'] = () => ({ ok: false, code: 'io_error', message: 'disk full' })
    await panel.openRole('code')
    await panel.button('Move up code Backup 1').click()
    await panel.button('Remove code Backup 1').click()
    await panel.shows('Saving')
    assert.equal(await panel.by('combobox', 'code CLI').inputValue(), 'codex')
    gate.open()
    await panel.shows('Something went wrong', 'disk full')
    await panel.lacks('Saving')
    await panel.settle()
    assert.deepEqual(panel.host.saves(), [{ code: [{ agent: 'codex' }, { agent: 'claude' }] }])
    assert.equal(await panel.by('combobox', 'code Primary CLI').inputValue(), 'claude')
    assert.equal(await panel.by('combobox', 'code Backup 1 CLI').inputValue(), 'codex')
    assert.equal(panel.host.inputs('status').length, 2, 'a failure reads the status again')

    delete panel.host.answers['save-routing']
    await panel.button('Remove code Primary').click()
    await eventually(() => panel.host.saves().at(-1), { code: { agent: 'codex' } })
    await panel.shows('Saved')
    await panel.lacks('disk full')
  },

  'saves: queued changes are sent in order on top of each other, and a refresh does not undo them': async ({ openSetup }) => {
    const panel = await openSetup()
    const gate = panel.host.hold('save-routing')
    await panel.openRole('code')
    await panel.by('combobox', 'code CLI').selectOption('codex')
    await panel.openRole('swarm')
    await panel.by('combobox', 'swarm CLI').selectOption('claude')
    await panel.button('Update Codex').click()
    await panel.shows('Codex is up to date.')
    assert.equal(await panel.by('combobox', 'swarm CLI').inputValue(), 'claude')
    assert.deepEqual(panel.host.saves(), [{ code: { agent: 'codex' } }])
    gate.open()
    await eventually(() => panel.host.saves(), [{ code: { agent: 'codex' } }, { code: { agent: 'codex' }, swarm: { agent: 'claude' } }])
    await panel.shows('2 overridden.', 'Saved')
  },

  'presets: each tier shows its seats and saves only on Apply': async ({ openSetup }) => {
    const panel = await openSetup({ routing: { code: { agent: 'codex' } } })
    const seat = (model, effort) => ({ agent: 'claude', model, effort })
    const gemini = (effort) => ({ agent: 'antigravity', model: 'gemini-4-neon', effort })
    const tiers = {
      large: { code: seat('opus', 'xhigh'), judgment: seat('opus', 'xhigh'), swarm: seat('opus', 'high'), reviewers: [seat('fable', 'high'), seat('opus', 'high'), gemini('xhigh')], judge: [seat('opus', 'high'), gemini('xhigh')] },
      medium: { code: seat('opus', 'high'), judgment: seat('opus', 'high'), swarm: seat('opus', 'medium'), reviewers: [seat('fable', 'medium'), seat('opus', 'medium'), gemini('high')], judge: [seat('opus', 'medium'), gemini('high')] },
      small: { code: seat('opus', 'medium'), judgment: seat('opus', 'medium'), swarm: seat('opus', 'low'), reviewers: [seat('fable', 'low'), seat('opus', 'low'), gemini('medium')], judge: [seat('opus', 'low'), gemini('medium')] },
    }
    for (const [index, [tier, routing]] of Object.entries(tiers).entries()) {
      await panel.button('pstack presets').click()
      await panel.shows('Nothing is written until you apply.')
      await panel.button(tier).click()
      await panel.shows(`Claude · Opus · ${routing.code.effort}`, `Antigravity · Gemini 4 Neon · ${routing.judge[1].effort}`, index ? 'Replaces your 5 overridden roles.' : 'Replaces your 1 overridden role.')
      assert.equal(panel.host.saves().length, index)
      await panel.button(`Apply ${tier}`).click()
      await eventually(() => panel.host.saves().at(-1), routing)
      await panel.shows('Saved')
    }
    await panel.button('pstack presets').click()
    await panel.button('Cancel').click()
    await panel.lacks('Nothing is written until you apply.')
    assert.equal(panel.host.saves().length, 3)
  },

  'presets: missing CLIs and models are skipped, efforts are clamped, and Apply waits for the model lists': async ({ openSetup }) => {
    const panel = await openSetup({
      agents: AGENTS.filter(({ id }) => ['claude', 'antigravity'].includes(id)),
      models: { claude: [{ ...MODELS.claude[0], efforts: ['low', 'medium', 'high'] }], antigravity: [{ ...MODELS.antigravity[0], efforts: ['high'] }] },
      routing: { code: { agent: 'claude' } },
    })
    const gate = panel.host.hold('agent-models')
    await panel.button('pstack presets').click()
    await panel.shows('Loading models')
    assert.ok(await panel.button('Apply large').isDisabled())
    gate.next()
    await panel.settle()
    assert.ok(await panel.button('Apply large').isDisabled(), 'one list is still loading')
    gate.open()
    await panel.lacks('Loading models')
    await panel.shows('Claude has no model fable')
    await panel.button('Apply large').click()
    const opus = { agent: 'claude', model: 'opus', effort: 'high' }
    const neon = { agent: 'antigravity', model: 'gemini-4-neon', effort: 'high' }
    await eventually(() => panel.host.saves(), [{ code: opus, judgment: opus, swarm: opus, reviewers: [opus, neon], judge: [opus, neon] }])
    await panel.shows('Applied pstack large preset. Unavailable seats were skipped.')

    const bare = await openSetup({ agents: [{ id: 'codex', name: 'Codex' }], routing: { code: { agent: 'codex' } } })
    await bare.button('pstack presets').click()
    await bare.shows('Claude, Antigravity not detected, so this cannot be applied. Current settings stay.')
    assert.ok(await bare.button('Apply large').isDisabled())
    const partial = await openSetup({ agents: AGENTS.filter(({ id }) => id !== 'antigravity') })
    await partial.button('pstack presets').click()
    await partial.lacks('Loading models')
    await partial.button('Apply large').click()
    await partial.shows('Applied pstack large preset. Skipped Antigravity: not detected.')
  },

  'contrast: hovering a filled button changes its color and keeps its text readable': async ({ open, openQuick }) => {
    for (const theme of ['light', 'dark']) {
      const fresh = await open({ installed: [], theme })
      const quick = await openQuick({ theme })
      for (const [panel, button] of [[quick, quick.copyButton], [fresh, fresh.ui.locator('.btn.fill:enabled').first()]]) {
        const fill = () => button.evaluate((el) => getComputedStyle(el).backgroundColor)
        const resting = await fill()
        await button.hover()
        assert.notEqual(await fill(), resting, theme)
        assert.deepEqual(await panel.ui.evaluate(layoutFaults), [], theme)
      }
    }
  },

  'layout: Quick Start keeps its width and contrast in every state': async ({ openQuick }) => {
    const kind = (id) => (panel) => panel.kind(id).click()
    const refused = { 'open-guide': () => ({ ok: false, message: 'blocked' }) }
    await measure(openQuick, 'quick-tasks', {}, (panel) => panel.row(panel.w.merge).click())
    await measure(openQuick, 'quick-skills', {}, kind('skill'))
    await measure(openQuick, 'quick-principles', {}, kind('principle'))
    await measure(openQuick, 'quick-search', {}, (panel) => panel.search.fill('pr'))
    await measure(openQuick, 'quick-empty', {}, async (panel) => {
      await panel.search.fill('修bug')
      await panel.kind('principle').click()
    })
    await measure(openQuick, 'quick-copied', {}, async (panel) => {
      const settle = panel.settle
      panel.settle = async () => { await panel.copyButton.click(); await panel.copied(); return settle.call(panel) }
    })
    await measure(openQuick, 'quick-failure', { answers: refused }, async (panel) => {
      await panel.blank(panel.w.symptom).fill('x'.repeat(90))
      await panel.copyButton.click()
      await panel.shows(panel.w.failed)
    })
    await measure(openQuick, 'quick-long', {}, async (panel) => {
      await panel.blank(panel.w.symptom).fill('x'.repeat(1100))
      await panel.copyButton.click()
      await panel.shows(panel.w.long)
    })
  },

  'layout: Setup keeps its width and contrast in every state': async ({ open, openSetup }) => {
    const settled = (panel) => panel.shows('Role Overrides')
    const preset = (tier) => async (panel) => {
      await panel.button(panel.w.presets).click()
      await panel.button(tier).click()
    }
    const roles = { routing: OVERRIDES, models: LONG_MODELS }
    await measure(open, 'setup-fresh', { installed: [] }, settled)
    await measure(open, 'setup-legacy', { installed: [], legacyPaths: LONG_PATHS, routingError: `Unsupported routing field: ${'worker'.repeat(12)}` }, settled)
    await measure(open, 'quick-issues', { installed: [], legacyPaths: LONG_PATHS, routingError: 'Unsupported routing field: worker' }, (panel) => panel.tab(panel.w.quick).click())
    await measure(open, 'setup-routing-error', { routingError: 'Unsupported routing field: worker' }, settled)
    await measure(open, 'setup-failed', { answers: { status: () => ({ ok: false, message: `EACCES: ${LONG_PATHS[1]}` }) } }, (panel) => panel.shows('EACCES'))
    await measure(openSetup, 'setup-overrides', roles, (panel) => panel.by('button', `${panel.w.edit} swarm`).scrollIntoViewIfNeeded())
    for (const role of ['code', 'reviewers']) {
      await measure(openSetup, `setup-edit-${role}`, roles, async (panel) => {
        await panel.openRole(role)
        await panel.ui.getByRole('combobox', { name: new RegExp(`^${role} .*effort$`) }).last().scrollIntoViewIfNeeded()
      })
    }
    await measure(openSetup, 'setup-preset', roles, preset('medium'))
    await measure(openSetup, 'setup-synced', { skipped: [{ path: LONG_PATHS[1], reason: 'x' }] }, async (panel) => {
      await panel.ui.getByRole('button', { name: /^(Update|更新) Codex$/ }).click()
      await panel.shows('SKILL.md')
    })
  },

  'layout: a short panel keeps the command, Copy and a usable list': async ({ openQuick }) => {
    await Promise.all(LANGS.flatMap((lang) => [360, 420].map(async (width) => {
      const panel = await openQuick({ lang, width, height: 480 })
      const roomy = async (state, rows) => {
        const list = panel.ui.getByRole('option').first()
        const height = await list.evaluate((el) => {
          let box = el.parentElement
          while (!/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement
          return box.clientHeight
        })
        assert.ok(height >= rows * 33, `${state} ${lang} ${width}: the list is ${height}px high`)
        assert.ok(await inView(panel.copyButton), `${state} ${lang} ${width}: Copy is cut off`)
      }
      for (const name of [panel.w.bug, panel.w.merge]) {
        await panel.row(name).click()
        await roomy(name, 4)
        assert.ok(await inView(panel.by('group', panel.w.command)))
        assert.ok(await inView(panel.row(name)), 'the selected row stays in view')
      }
      await panel.shot(`short-${width}-${lang}`)
      panel.host.answers['open-guide'] = () => ({ ok: false, message: 'blocked' })
      await panel.copyButton.click()
      await panel.shows(panel.w.failed)
      await roomy('failure', 3)
      assert.ok(await inView(panel.raw))
      await panel.shot(`short-failure-${width}-${lang}`)
    })))
  },
}

const failed = await runChecks(browser, Object.fromEntries(Object.entries(checks).map(([name, check]) => [name, withPanels(check)])), process.env.PANEL_CHECK)
await browser.close()
process.exit(failed ? 1 : 0)
