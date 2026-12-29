import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { startGuideServer } from '../scripts/guide-server.mjs'
import { listPrompts, savePrompt } from '../scripts/prompts.mjs'
import { openGuidePage } from './guide-dom.mjs'

const PROMPT = { id: 'fix', category: 'daily', stage: 'L1', skill: '/poteto-mode', title: 'Fix a bug', when: 'Repro first', example: '', template: '/poteto-mode fix <bug> in <file>', builtin: true, pinned: false, placeholders: ['bug', 'file'] }
const OTHER = { ...PROMPT, id: 'review', category: 'verify', title: 'Review', when: 'Before merge', template: '/interrogate this diff', placeholders: [] }
const TARGETS = {
  ok: true,
  workspace: { displayName: 'demo' },
  terminals: [{ id: 't1', title: 'Codex' }],
  chats: [{ id: 'orca_session_id:c1', title: 'Chat' }],
  agents: [{ id: 'codex', name: 'Codex' }],
}

const NO_TARGETS = { ok: true, workspace: null, terminals: [], chats: [], agents: [] }

async function serve(t, { prompts = [PROMPT, OTHER], onTargets = async () => TARGETS, onList, dispatchResult = { ok: true, detail: 'Delivered' } } = {}) {
  const dispatches = []
  const promptRequests = []
  const library = [...prompts]
  const server = await startGuideServer({
    onTargets,
    onPrompts: async (input) => {
      promptRequests.push(input)
      if (input.action === 'save') library.push({ ...OTHER, ...input.item, id: 'saved', builtin: false })
      else if (onList) return onList(input)
      return { ok: true, items: [...library] }
    },
    onDispatch: async (input) => {
      dispatches.push(input)
      return dispatchResult
    },
  })
  t.after(() => server.close())
  return { server, dispatches, promptRequests }
}

const actions = (root) => root.querySelectorAll('[data-act]').map((b) => b.dataset.act)
const button = (root, act) => root.querySelector(`[data-act="${act}"]`)

test('each delivery button sends the visible prompt to the selected target in the mode its label promises', async (t) => {
  const { server, dispatches } = await serve(t)
  const page = await openGuidePage({ server })
  const cases = [
    { target: 'terminal::t1', buttons: { fill: { mode: 'fill-terminal', targetId: 't1' }, send: { mode: 'send-terminal', targetId: 't1' } } },
    { target: 'chat::orca_session_id:c1', buttons: { send: { mode: 'send-chat', targetId: 'orca_session_id:c1' } } },
    { target: 'agent::codex', buttons: { launch: { mode: 'launch-agent', agent: 'codex' } } },
  ]
  const sections = [
    ['ladderGrid', '.stage-card', '.code-snippet'],
    ['sceneGrid', '.scene-card', '.code-snippet'],
    ['promptGrid', '.prompt-card', '.code-snippet'],
  ]
  for (const { target, buttons } of cases) {
    await page.selectTarget(target)
    for (const [section, cardSelector, textSelector] of sections) {
      const card = page.byId(section).querySelector(cardSelector)
      const text = card.querySelector(textSelector).textContent
      assert.ok(text.length > 0)
      assert.deepEqual(actions(card).filter((a) => a !== 'copy' && a !== 'save'), Object.keys(buttons), `${section} for ${target}`)
      for (const [act, expected] of Object.entries(buttons)) {
        dispatches.length = 0
        await page.click(button(card, act))
        assert.deepEqual(dispatches, [{ ...expected, text }], `${act} in ${section} for ${target}`)
        assert.equal(page.byId('toast').textContent, 'Delivered')
      }
    }
  }
})

test('chapter links open the chapter and its code blocks deliver the code they show', async (t) => {
  const { server, dispatches } = await serve(t)
  const page = await openGuidePage({ server })
  const link = page.byId('sceneGrid').querySelector('[data-open-chapter="07-overnight"]')
  await page.click(link)
  const content = page.byId('chapterContent')
  assert.equal(content.querySelector('h3').textContent, 'Run work while you sleep')
  assert.equal(page.byId('chapterTabs-07-overnight').attrs['aria-selected'], 'true')
  const code = content.querySelector('pre').textContent
  await page.click(button(content, 'send'))
  assert.deepEqual(dispatches, [{ mode: 'send-terminal', targetId: 't1', text: code }])
})

test('typing a placeholder updates the preview and the text that is delivered, and blanks stay visible', async (t) => {
  const { server, dispatches } = await serve(t)
  const page = await openGuidePage({ server })
  const card = page.byId('promptGrid').querySelector('.prompt-card')
  const input = card.querySelector('[data-blank="bug"]')
  const value = `"a" < b && 'c'`
  await page.type(input, value)
  const expected = `/poteto-mode fix ${value} in <file>`
  assert.equal(card.querySelector('.code-snippet').textContent, expected)
  await page.click(button(card, 'fill'))
  assert.equal(dispatches[0].text, expected)

  await page.selectTarget('chat::orca_session_id:c1')
  const rerendered = page.byId('promptGrid').querySelector('.prompt-card')
  assert.equal(rerendered.querySelector('[data-blank="bug"]').value, value)
  assert.equal(rerendered.querySelector('.code-snippet').textContent, expected)

  await page.type(rerendered.querySelector('[data-blank="bug"]'), '  ')
  assert.equal(rerendered.querySelector('.code-snippet').textContent, PROMPT.template)
})

test('a rejected delivery shows the server message', async (t) => {
  const { server } = await serve(t, { dispatchResult: { ok: false, code: 'io_error', message: 'Terminal did not accept input' } })
  const page = await openGuidePage({ server })
  await page.click(button(page.byId('promptGrid'), 'send'))
  assert.equal(page.byId('toast').textContent, 'Terminal did not accept input')
})

test('copy uses the browser clipboard and falls back to the worker when the browser blocks it', async (t) => {
  const { server, dispatches } = await serve(t)
  const allowed = await openGuidePage({ server })
  await allowed.click(button(allowed.byId('promptGrid'), 'copy'))
  assert.deepEqual(allowed.clipboard, [PROMPT.template])
  assert.deepEqual(dispatches, [])

  const blocked = await openGuidePage({ server, clipboardWorks: false })
  await blocked.click(button(blocked.byId('promptGrid'), 'copy'))
  assert.deepEqual(blocked.clipboard, [])
  assert.deepEqual(dispatches, [{ mode: 'copy', text: PROMPT.template }])
})

test('without delivery targets or without Orca, only copy is offered and built-in prompts still render', async (t) => {
  const { server } = await serve(t, { onTargets: async () => NO_TARGETS })
  const noTargets = await openGuidePage({ server })
  assert.deepEqual([...new Set(actions(noTargets.byId('promptGrid')))], ['copy'])

  const offline = await openGuidePage()
  assert.equal(offline.byId('promptGrid').querySelectorAll('.prompt-card').length, 23)
  for (const section of ['ladderGrid', 'sceneGrid', 'promptGrid', 'chapterContent']) {
    assert.deepEqual([...new Set(actions(offline.byId(section)))].filter((a) => a !== 'copy'), [], section)
  }
  const card = offline.byId('ladderGrid').querySelector('.stage-card')
  await offline.click(button(card, 'copy'))
  assert.deepEqual(offline.clipboard, [card.querySelector('.code-snippet').textContent])
})

test('saving a guide snippet creates a custom prompt and shows it in the workbench', async (t) => {
  const { server, promptRequests } = await serve(t)
  const page = await openGuidePage({ server })
  const card = page.byId('ladderGrid').querySelector('.stage-card')
  const text = card.querySelector('.code-snippet').textContent
  const title = card.querySelector('h3').textContent
  await page.click(button(card, 'save'))
  const { item } = promptRequests.find((r) => r.action === 'save')
  assert.deepEqual([item.title, item.category, item.template], [title, 'custom', text])
  assert.ok(page.byId('promptGrid').querySelectorAll('h3').some((h) => h.textContent === title))
})

test('a saved snippet is labelled with the skill it runs, and the library filters by that label', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'pstack-guide-save-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const server = await startGuideServer({
    onTargets: async () => TARGETS,
    onPrompts: async ({ action, item, lang }) => (action === 'save' ? savePrompt({ home, item, lang }) : listPrompts({ home, lang })),
  })
  t.after(() => server.close())
  const page = await openGuidePage({ server })
  const savedSkills = () => listPrompts({ home, lang: 'en' }).items.filter((p) => !p.builtin).map((p) => p.skill)
  const listed = () => page.byId('promptGrid').querySelectorAll('h3').map((h) => h.textContent)

  const setup = page.byId('ladderGrid').querySelector('.stage-card')
  await page.click(button(setup, 'save'))
  assert.deepEqual(savedSkills(), ['/create-verification-skill'])
  await page.click(page.byId('promptTabs-custom'))
  assert.equal(page.byId('promptCount').textContent, '1 prompt')
  assert.deepEqual(page.byId('promptGrid').querySelectorAll('.pill').map((el) => el.textContent), ['/create-verification-skill'])
  await page.type(page.byId('promptSearch'), '/create-verification-skill')
  assert.deepEqual(listed(), [setup.querySelector('h3').textContent])
  await page.type(page.byId('promptSearch'), '/poteto-mode')
  assert.deepEqual(listed(), [])
  assert.equal(page.byId('promptCount').textContent, '0 prompts')
  await page.type(page.byId('promptSearch'), '')

  for (const card of page.byId('ladderGrid').querySelectorAll('.stage-card').slice(1)) await page.click(button(card, 'save'))
  assert.deepEqual(savedSkills(), ['/poteto-mode', '/arena', '/poteto-mode', '/create-verification-skill'])
  assert.equal(page.byId('promptCount').textContent, '4 prompts')

  await page.click(page.byId('chapterTabs-02-poteto-mode'))
  const plain = page.byId('chapterContent').querySelectorAll('.snippet').find((el) => el.querySelector('pre').textContent.trim() === 'continue')
  await page.click(button(plain, 'save'))
  assert.equal(savedSkills()[0], '')
})

test('counts use the singular for exactly one item in English and one form in Chinese', async () => {
  const page = await openGuidePage()
  const count = () => page.byId('catalogCount').textContent
  assert.equal(count(), '22 entries')
  await page.type(page.byId('catalogSearch'), 'investigation')
  assert.equal(count(), '1 entry')
  await page.type(page.byId('catalogSearch'), 'no such playbook')
  assert.equal(count(), '0 entries')
  await page.type(page.byId('catalogSearch'), 'investigation')
  await page.type(page.byId('promptSearch'), 'babysit-ship')
  assert.equal(page.byId('promptCount').textContent, '1 prompt')
  await page.click(page.byId('langBtn'))
  assert.equal(count(), '1 条')
  assert.equal(page.byId('promptCount').textContent, '1 条提示词')
})

test('language comes from the URL first, and switching it reloads prompts and is remembered', async (t) => {
  const { server, promptRequests } = await serve(t)
  const page = await openGuidePage({ server, hash: '#autonomy?lang=zh', storage: { 'pstack.guide.lang': 'en' } })
  assert.deepEqual(promptRequests.map((r) => r.lang), ['zh'])
  const zhButton = button(page.byId('promptGrid'), 'send').textContent
  await page.click(page.byId('langBtn'))
  assert.deepEqual(promptRequests.map((r) => r.lang), ['zh', 'en'])
  assert.notEqual(button(page.byId('promptGrid'), 'send').textContent, zhButton)
  assert.equal(page.storage['pstack.guide.lang'], 'en')
})

test('reopening the guide applies the language in the new URL, even after the language button was used', async (t) => {
  const { server } = await serve(t)
  const page = await openGuidePage({ server, hash: '#autonomy?lang=zh' })
  const label = () => button(page.byId('promptGrid'), 'send').textContent
  const zh = label()
  await page.navigate('#autonomy?lang=en')
  const en = label()
  assert.notEqual(en, zh)
  await page.navigate('#prompts')
  assert.equal(label(), en)

  await page.navigate('#autonomy?lang=zh')
  await page.click(page.byId('langBtn'))
  assert.equal(label(), en)
  await page.navigate('#autonomy?lang=zh')
  assert.equal(label(), zh)
})

test('prompt search, category tabs, scene chips, and catalog tabs filter what is listed', async (t) => {
  const { server } = await serve(t)
  const page = await openGuidePage({ server })
  const titles = () => page.byId('promptGrid').querySelectorAll('h3').map((h) => h.textContent)
  await page.type(page.byId('promptSearch'), 'INTERROGATE')
  assert.deepEqual(titles(), ['Review'])
  await page.type(page.byId('promptSearch'), '')
  await page.click(page.byId('promptTabs-daily'))
  assert.deepEqual(titles(), ['Fix a bug'])

  const chip = page.byId('sceneGrid').querySelector('[data-find-prompt]')
  await page.click(chip)
  assert.equal(page.byId('promptSearch').value, chip.textContent)

  const firstName = () => page.byId('catalogList').querySelector('strong').textContent
  const playbook = firstName()
  await page.click(page.byId('catalogTabs-principles'))
  assert.notEqual(firstName(), playbook)
  await page.type(page.byId('catalogSearch'), 'laziness')
  assert.equal(page.byId('catalogList').querySelectorAll('.entry').length, 1)
})

test('the readiness gate opens only when all four checks are ticked, and survives a reload', async () => {
  const storage = {}
  const page = await openGuidePage({ storage })
  const ids = page.byId('gateList').querySelectorAll('[data-gate]').map((el) => el.dataset.gate)
  assert.equal(ids.length, 4)
  for (const [index, id] of ids.entries()) {
    assert.equal(page.byId('gateStatus').textContent, `${index} / 4`)
    await page.check(page.byId('gateList').querySelector(`[data-gate="${id}"]`), true)
  }
  assert.ok(page.byId('gateStatus').classList.contains('ok'))

  const reloaded = await openGuidePage({ storage })
  assert.ok(reloaded.byId('gateStatus').classList.contains('ok'))
  await reloaded.check(reloaded.byId('gateList').querySelector('[data-gate]'), false)
  assert.equal(reloaded.byId('gateStatus').textContent, '3 / 4')
})

test('markup in a saved prompt is shown as text and never becomes an element', async (t) => {
  const hostile = `"><img src=x onerror="alert(1)">`
  const { server, dispatches } = await serve(t, { prompts: [{ ...PROMPT, id: hostile, title: hostile, when: hostile, skill: hostile, template: hostile, placeholders: [] }] })
  const page = await openGuidePage({ server })
  const card = page.byId('promptGrid').querySelector('.prompt-card')
  assert.equal(card.querySelector('h3').textContent, hostile)
  assert.equal(page.byId('promptGrid').querySelector('img'), null)
  await page.click(button(card, 'send'))
  assert.equal(dispatches[0].text, hostile)
})

test('offline, the page makes no request and shows no Orca control, status, or sidebar step in either language', async () => {
  for (const language of ['zh-CN', 'en-US']) {
    const page = await openGuidePage({ language })
    assert.equal(page.requests, 0)
    assert.equal(page.byId('hostBar').children.length, 0)
    assert.equal(page.byId('targetSelect'), null)
    const text = page.document.querySelector('main').textContent + page.document.querySelector('aside').textContent
    assert.doesNotMatch(text, /Step 1\/2|左侧|离线浏览|未连接|Offline view|Connected|pstack prompts/)
    assert.match(page.byId('installHelp').textContent, /orca plugin install parkth1026\/pstack-orca/)
  }
})

test('a late response for the previous language never replaces the current one', async (t) => {
  let releaseZh
  const zhHeld = new Promise((resolve) => { releaseZh = resolve })
  let zhAnswered
  const zhDone = new Promise((resolve) => { zhAnswered = resolve })
  const { server } = await serve(t, {
    onList: async ({ lang }) => {
      if (lang === 'zh') await zhHeld
      if (lang === 'zh') setTimeout(zhAnswered, 0)
      return { ok: true, items: [{ ...PROMPT, title: `Title-${lang}` }] }
    },
  })
  const page = await openGuidePage({ server })
  const title = () => page.byId('promptGrid').querySelector('h3').textContent
  page.byId('langBtn').fire('click')
  page.byId('langBtn').fire('click')
  while (title() !== 'Title-en') await new Promise((resolve) => setTimeout(resolve, 5))
  releaseZh()
  await zhDone
  await page.settle()
  assert.equal(title(), 'Title-en')
  assert.equal(page.document.documentElement.attrs.lang, 'en')
})

test('a failed target refresh clears the old targets and send buttons, and retry restores them', async (t) => {
  let fail = false
  const { server } = await serve(t, { onTargets: async () => (fail ? { ok: false, code: 'io_error', message: 'Orca is gone' } : TARGETS) })
  const page = await openGuidePage({ server })
  assert.deepEqual([...new Set(actions(page.byId('promptGrid')))], ['fill', 'send', 'copy'])
  fail = true
  await page.click(page.byId('refreshTargetsBtn'))
  assert.equal(page.byId('targetSelect'), null)
  assert.match(page.byId('hostBar').textContent, /Orca is gone/)
  for (const section of ['ladderGrid', 'sceneGrid', 'promptGrid', 'chapterContent']) {
    assert.deepEqual([...new Set(actions(page.byId(section)))], ['copy'], section)
  }
  fail = false
  await page.click(page.byId('refreshTargetsBtn'))
  assert.ok(page.byId('targetSelect'))
  assert.deepEqual([...new Set(actions(page.byId('promptGrid')))], ['fill', 'send', 'copy'])
})

test('an unreadable prompt library falls back to the built-in prompts and keeps sending available', async (t) => {
  const { server } = await serve(t, { onList: async () => ({ ok: false, code: 'invalid_config', message: 'prompts.json is broken' }) })
  const page = await openGuidePage({ server })
  assert.equal(page.byId('promptGrid').querySelectorAll('.prompt-card').length, 23)
  assert.match(page.byId('promptNotice').textContent, /prompts\.json is broken/)
  assert.ok(button(page.byId('promptGrid'), 'send'))
})

test('blocked or corrupted storage falls back to defaults, and choices still work for the session', async () => {
  const cases = [
    { storageWorks: false },
    { storage: { 'pstack.guide.gates': '{broken', 'pstack.guide.lang': 'fr', 'pstack.guide.theme': 'neon' } },
    { storage: { 'pstack.guide.gates': '[true]' } },
    { storage: { 'pstack.guide.gates': 'null' } },
  ]
  for (const options of cases) {
    const page = await openGuidePage(options)
    assert.equal(page.byId('promptGrid').querySelectorAll('.prompt-card').length, 23)
    assert.equal(page.document.documentElement.attrs['data-theme'], 'auto')
    assert.equal(page.byId('gateStatus').textContent, '0 / 4')
    await page.check(page.byId('gateList').querySelector('[data-gate]'), true)
    assert.equal(page.byId('gateStatus').textContent, '1 / 4')
    await page.click(page.byId('theme-dark'))
    assert.equal(page.document.documentElement.attrs['data-theme'], 'dark')
    assert.equal(page.byId('theme-dark').attrs['aria-pressed'], 'true')
    await page.click(page.byId('langBtn'))
    assert.equal(page.document.documentElement.attrs.lang, 'zh-CN')
  }
})

test('copy tries the legacy command, and when every path fails it selects the text and says so', async (t) => {
  const legacy = await openGuidePage({ clipboardWorks: false, legacyCopyWorks: true })
  const first = legacy.byId('ladderGrid').querySelector('.stage-card')
  await legacy.click(button(first, 'copy'))
  assert.deepEqual(legacy.legacyCopies, [first.querySelector('.code-snippet').textContent])
  assert.equal(legacy.byId('toast').textContent, 'Copied to clipboard')

  const { server } = await serve(t, { dispatchResult: { ok: false, code: 'io_error', message: 'no clipboard tool' } })
  for (const page of [await openGuidePage({ clipboardWorks: false }), await openGuidePage({ server, clipboardWorks: false })]) {
    const copy = button(page.byId('promptGrid'), 'copy')
    copy.focus()
    await page.click(copy)
    assert.match(page.byId('toast').textContent, /copy it by hand/)
    assert.equal(page.selectedText, page.byId('promptGrid').querySelector('.code-snippet').textContent)
    assert.equal(page.document.activeElement.id, copy.id)
  }
})

test('the URL scrolls to its section with or without a language, even when nothing else changes', async (t) => {
  const { server } = await serve(t)
  const page = await openGuidePage({ server, hash: '#prompts?lang=zh' })
  const at = () => page.document.scrolledTo?.id
  assert.equal(at(), 'prompts')
  for (const [hash, section] of [['#autonomy?lang=en', 'autonomy'], ['#catalog?lang=en', 'catalog'], ['#catalog?lang=en', 'catalog'], ['#prompts', 'prompts']]) {
    await page.navigate(hash)
    assert.equal(at(), section, hash)
  }
  await page.navigate('#nowhere')
  assert.equal(at(), undefined)
})

test('tabs expose their state and follow the arrow, Home, and End keys', async () => {
  const page = await openGuidePage()
  for (const name of ['promptTabs', 'catalogTabs', 'chapterTabs']) {
    const tabs = () => page.byId(name).querySelectorAll('[role="tab"]')
    const selected = () => tabs().filter((tab) => tab.attrs['aria-selected'] === 'true')
    const ids = tabs().map((tab) => tab.id)
    assert.equal(selected()[0].id, ids[0])
    selected()[0].focus()
    for (const [key, id] of [['ArrowRight', ids[1]], ['ArrowLeft', ids[0]], ['ArrowLeft', ids.at(-1)], ['ArrowRight', ids[0]], ['End', ids.at(-1)], ['Home', ids[0]]]) {
      await page.press(key)
      assert.deepEqual(selected().map((tab) => tab.id), [id], `${name} ${key}`)
      assert.deepEqual(tabs().filter((tab) => tab.attrs.tabindex === '0').map((tab) => tab.id), [id])
      assert.equal(page.document.activeElement.id, id)
      const panel = page.byId(selected()[0].attrs['aria-controls'])
      assert.equal(panel.attrs.role, 'tabpanel')
      assert.equal(panel.attrs['aria-labelledby'], id)
    }
  }
})

test('every chapter renders its text without lost characters, images, or unmapped diagrams', async () => {
  const expected = {
    'zh-CN': ['/poteto-mode 如何选择 playbook', '/arena 多候选竞争与跨厂商裁判', '过夜自治循环'],
    en: ['How /poteto-mode picks a playbook', '/arena candidates and the cross-vendor judge', 'The overnight loop'],
  }
  for (const [language, titles] of Object.entries(expected)) {
    const page = await openGuidePage({ language })
    const content = page.byId('chapterContent')
    assert.equal(content.attrs.lang, language)
    const diagrams = {}
    const tabs = page.byId('chapterTabs').querySelectorAll('[role="tab"]').map((tab) => tab.id)
    assert.equal(tabs.length, 11)
    for (const id of tabs) {
      await page.click(page.byId(id))
      assert.ok(content.querySelector('h3'), id)
      assert.equal(page.document.querySelector('img'), null)
      assert.doesNotMatch(content.textContent, /[\uE000-\uF8FF]|undefined/, id)
      const drawn = content.querySelectorAll('svg').filter((svg) => svg.attrs.role === 'img').map((svg) => svg.attrs['aria-label'])
      if (drawn.length) diagrams[id] = drawn
    }
    assert.deepEqual(diagrams, {
      'chapterTabs-02-poteto-mode': [titles[0]],
      'chapterTabs-04-design': [titles[1]],
      'chapterTabs-07-overnight': [titles[2]],
    })
    await page.click(page.byId('chapterTabs-09-make-it-yours'))
    const codes = content.querySelectorAll('code').map((el) => el.textContent)
    assert.ok(codes.includes('.cursor/rules/**') && codes.includes('.cursor/skills/**'))
    await page.click(page.byId('chapterTabs-08-principles'))
    assert.ok(content.querySelector('a').attrs.href.startsWith('https://github.com/cursor/plugins/blob/'))
  }
})

test('every scene chip finds at least one built-in prompt in both languages', async () => {
  for (const language of ['zh-CN', 'en-US']) {
    const page = await openGuidePage({ language })
    for (const chip of page.byId('sceneGrid').querySelectorAll('[data-find-prompt]')) {
      await page.click(chip)
      assert.ok(page.byId('promptGrid').querySelector('.prompt-card'), `${language} ${chip.textContent}`)
    }
  }
})

test('the first overnight mistake is shown directly, and the disclosure holds the others without repeating it', async () => {
  const page = await openGuidePage()
  const mistakes = (id) => page.byId(id).querySelectorAll('.bad').map((el) => el.textContent)
  assert.deepEqual(mistakes('pitfallFirst'), ['Work on perf for 4 hours'])
  assert.equal(page.byId('pitfallFirst').closest('details'), null)
  assert.equal(new Set([...mistakes('pitfallFirst'), ...mistakes('pitfallTable')]).size, 5)
  assert.equal(page.byId('pitfallMore').textContent, '4 more overnight mistakes and the contract that fixes them')
  const pitfalls = page.byId('pitfalls')
  assert.equal(pitfalls.open, false)
  await page.click(pitfalls.querySelector('summary'))
  assert.equal(pitfalls.open, true)
  assert.equal(page.byId('pitfallTable').querySelectorAll('tr').length, 5)
  await page.click(pitfalls.querySelector('summary'))
  assert.equal(pitfalls.open, false)
})

test('a search with no hit in this category offers the categories that have hits and keeps the search', async () => {
  const page = await openGuidePage()
  const jumps = () => page.byId('catalogEmpty').querySelectorAll('[data-catalog-jump]')
  assert.equal(page.byId('catalogEmpty').textContent, '')
  await page.type(page.byId('catalogSearch'), '/reflect')
  assert.equal(page.byId('catalogCount').textContent, '0 entries')
  assert.deepEqual(jumps().map((b) => b.textContent), ['View 1 match in Skills'])
  await page.click(page.byId('langBtn'))
  assert.deepEqual(jumps().map((b) => b.textContent), ['Skills 中有 1 条匹配，切换查看'])
  await page.click(jumps()[0])
  assert.equal(page.byId('catalogTabs-skills').attrs['aria-selected'], 'true')
  assert.equal(page.document.activeElement.id, 'catalogTabs-skills')
  assert.equal(page.byId('catalogSearch').value, '/reflect')
  assert.deepEqual(page.byId('catalogList').querySelectorAll('strong').map((el) => el.textContent), ['/reflect'])
  assert.equal(page.byId('catalogEmpty').textContent, '')
  await page.type(page.byId('catalogSearch'), 'no such entry anywhere')
  assert.equal(jumps().length, 0)
  assert.match(page.byId('catalogEmpty').textContent, /没有匹配的条目/)
})

test('each of the six scenes shares one numbered mark with the chapter it opens', async () => {
  const page = await openGuidePage()
  const cards = page.byId('sceneGrid').querySelectorAll('.scene-card')
  const marks = cards.map((card) => card.querySelector('[data-scene-mark]'))
  assert.deepEqual(marks.map((mark) => mark.textContent), ['01', '02', '03', '04', '05', '06'])
  const drawings = marks.map((mark) => {
    const symbol = page.byId(mark.querySelector('use').attrs.href.slice(1))
    return symbol.querySelectorAll('path').map((el) => el.attrs.d).join()
  })
  assert.equal(new Set(drawings).size, 6)
  for (const [i, card] of cards.entries()) {
    await page.click(card.querySelector('[data-open-chapter]'))
    const header = page.byId('chapterGuide').querySelector('[data-scene-mark]')
    assert.equal(header.attrs['data-scene-mark'], marks[i].attrs['data-scene-mark'])
    assert.equal(header.querySelector('use').attrs.href, marks[i].querySelector('use').attrs.href)
  }
  await page.click(page.byId('chapterTabs-01-setup'))
  assert.equal(page.byId('chapterGuide').querySelector('[data-scene-mark]'), null)
})

test('all 11 chapters open with a guide above the complete text, both in the page language', async () => {
  const pages = { 'zh-CN': await openGuidePage({ language: 'zh-CN' }), en: await openGuidePage({ language: 'en-US' }) }
  const { chapters } = JSON.parse(pages.en.byId('pstack-guide-data').textContent)
  assert.equal(chapters.length, 11)
  const letters = (text) => text.replace(/[\s`*]/g, '')
  const shown = (el) => (el.classList.contains('snippet-actions') || el.classList.contains('diagram') ? '' : el.children.map((c) => (typeof c === 'string' ? c : shown(c))).join(' '))
  const guides = new Set()
  const plain = (markdown) => letters(markdown
    .replace(/^```mermaid\n[\s\S]*?^```$/gm, '')
    .replace(/^```.*$/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
    .replace(/^(#{1,3}|[-*]|\d+\.)\s+/gm, ''))
  for (const { id, markdown, markdownZh } of chapters) {
    assert.ok(markdownZh.match(/[\u4e00-\u9fff]/g).length > markdown.match(/[a-z']+/gi).length, `${id} is shorter than its source`)
    for (const [lang, page] of Object.entries(pages)) {
      await page.click(page.byId(`chapterTabs-${id}`))
      const [guide, , text] = page.byId('chapterContent').children.filter((c) => typeof c !== 'string')
      assert.deepEqual([guide.id, guide.attrs.lang, text.id, text.attrs.lang], ['chapterGuide', lang, 'chapterText', lang])
      const points = guide.querySelectorAll('dd').map((el) => el.textContent)
      assert.equal(points.length, 3, id)
      assert.ok(points.every((point) => point.length > 15 && /[\u4e00-\u9fff]/.test(point) === (lang === 'zh-CN')), `${lang} ${id}`)
      guides.add(points.join())
      assert.equal(letters(shown(text)), plain(lang === 'zh-CN' ? markdownZh : markdown), `${lang} ${id}`)
    }
  }
  assert.equal(guides.size, 22)
})

test('the design background is collapsed at first and names a source for every tradeoff', async () => {
  for (const language of ['zh-CN', 'en-US']) {
    const page = await openGuidePage({ language })
    const origins = page.byId('origins')
    assert.equal(origins.open, false)
    const items = origins.querySelectorAll('.origin')
    assert.equal(items.length, 4)
    for (const item of items) assert.match(item.querySelectorAll('p').at(-1).textContent, /^(依据|Sources) \S/)
    const link = origins.querySelector('[data-open-chapter="09-make-it-yours"]')
    await page.click(link)
    assert.equal(page.byId('chapterText').querySelector('h3').textContent, language === 'zh-CN' ? '改成你自己的风格' : 'Make it yours')
  }
})

test('a chapter switches between Chinese and English in place, and a new page language resets the choice', async () => {
  const page = await openGuidePage({ language: 'zh-CN' })
  const shown = () => ({
    label: page.byId('chapterLangBtn').textContent,
    title: page.byId('chapterText').querySelector('h3').textContent,
    langs: [page.byId('chapterContent').attrs.lang, page.byId('chapterText').attrs.lang],
    tab: page.byId('chapterTabs-03-understand').textContent,
  })
  await page.click(page.byId('chapterTabs-03-understand'))
  const zh = { title: '先理解代码，再动手修改', langs: ['zh-CN', 'zh-CN'] }
  const en = { title: 'Understand the code before changing it', langs: ['en', 'en'] }
  const tabs = { zh: `03 ${zh.title}`, en: `03 ${en.title}` }
  assert.deepEqual(shown(), { ...zh, label: '查看英文原文', tab: tabs.zh })
  page.byId('chapterLangBtn').focus()
  await page.click(page.byId('chapterLangBtn'))
  assert.deepEqual(shown(), { ...en, label: '切回中文译文', tab: tabs.zh })
  assert.equal(page.document.activeElement, page.byId('chapterLangBtn'))
  await page.click(page.byId('chapterLangBtn'))
  assert.deepEqual(shown(), { ...zh, label: '查看英文原文', tab: tabs.zh })

  await page.click(page.byId('langBtn'))
  assert.deepEqual(shown(), { ...en, label: '阅读中文译文', tab: tabs.en })
  await page.click(page.byId('chapterLangBtn'))
  assert.deepEqual(shown(), { ...zh, label: 'Back to English original', tab: tabs.en })
  await page.click(page.byId('langBtn'))
  assert.deepEqual(shown(), { ...zh, label: '查看英文原文', tab: tabs.zh })
})

test('every link to a section of another chapter lands on the same heading in both languages', async () => {
  const landed = {}
  for (const language of ['zh-CN', 'en']) {
    const page = await openGuidePage({ language })
    const text = () => page.byId('chapterText')
    const headings = () => ['h3', 'h4', 'h5'].flatMap((tag) => text().querySelectorAll(tag))
    landed[language] = {}
    for (const tab of page.byId('chapterTabs').querySelectorAll('[role="tab"]').map((el) => el.id)) {
      await page.click(page.byId(tab))
      assert.ok(headings().every((el) => /[\u4e00-\u9fff]/.test(el.textContent) === (language === 'zh-CN')), tab)
      const count = text().querySelectorAll('[data-anchor]').length
      for (let i = 0; i < count; i += 1) {
        const link = text().querySelectorAll('[data-anchor]')[i]
        const { openChapter, anchor } = link.dataset
        if (!anchor) continue
        await page.click(link)
        const heading = page.document.activeElement
        assert.equal(heading.id, `chapter-${anchor}`)
        assert.equal(page.document.scrolledTo, heading)
        landed[language][`${openChapter}#${anchor}`] = [headings().indexOf(heading), heading.textContent]
        await page.click(page.byId(tab))
      }
    }
  }
  assert.ok(Object.keys(landed.en).length >= 6)
  assert.equal(landed['zh-CN']['07-overnight#run-many-projects-in-parallel'][1], '同时并行多个项目')
  const positions = (byLink) => Object.fromEntries(Object.entries(byLink).map(([link, [index]]) => [link, index]))
  assert.deepEqual(positions(landed['zh-CN']), positions(landed.en))
})
