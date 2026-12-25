import assert from 'node:assert/strict'
import test from 'node:test'
import { startGuideServer } from '../scripts/guide-server.mjs'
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

async function serve(t, { prompts = [PROMPT, OTHER], targets = TARGETS, dispatchResult = { ok: true, detail: 'Delivered' } } = {}) {
  const dispatches = []
  const promptRequests = []
  const server = await startGuideServer({
    onTargets: async () => targets,
    onPrompts: async (input) => {
      promptRequests.push(input)
      const items = input.action === 'save' ? [...prompts, { ...OTHER, ...input.item, id: 'saved', builtin: false }] : prompts
      return { ok: true, items }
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
  const tab = page.byId('chapterTabs').querySelectorAll('[data-chap]').find((b) => b.dataset.chap === '07-overnight')
  await page.click(tab)
  const content = page.byId('chapterContent')
  assert.ok(tab.textContent.endsWith(content.querySelector('h1').textContent))
  const code = content.querySelector('pre').textContent
  await page.click(button(content, 'send'))
  assert.deepEqual(dispatches, [{ mode: 'send-terminal', targetId: 't1', text: code }])
})

test('typing a placeholder updates the preview and the text that is delivered, and blanks stay visible', async (t) => {
  const { server, dispatches } = await serve(t)
  const page = await openGuidePage({ server })
  const card = page.byId('promptGrid').querySelector('.prompt-card')
  const input = card.querySelector('[data-ph-key="bug"]')
  const value = `"a" < b && 'c'`
  await page.type(input, value)
  const expected = `/poteto-mode fix ${value} in <file>`
  assert.equal(card.querySelector('.code-snippet').textContent, expected)
  await page.click(button(card, 'fill'))
  assert.equal(dispatches[0].text, expected)

  await page.selectTarget('chat::orca_session_id:c1')
  const rerendered = page.byId('promptGrid').querySelector('.prompt-card')
  assert.equal(rerendered.querySelector('[data-ph-key="bug"]').value, value)
  assert.equal(rerendered.querySelector('.code-snippet').textContent, expected)

  await page.type(rerendered.querySelector('[data-ph-key="bug"]'), '  ')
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
  const { server } = await serve(t, { targets: { ok: true, workspace: null, terminals: [], chats: [], agents: [] } })
  const noTargets = await openGuidePage({ server })
  assert.deepEqual([...new Set(actions(noTargets.byId('promptGrid')))], ['copy'])

  const offline = await openGuidePage()
  assert.equal(offline.byId('targetSelect').style.display, 'none')
  assert.ok(offline.byId('promptGrid').querySelectorAll('.prompt-card').length >= 15)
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
  const { action, item } = promptRequests.at(-1)
  assert.equal(action, 'save')
  assert.deepEqual([item.title, item.category, item.template], [title, 'custom', text])
  assert.ok(page.byId('promptGrid').querySelectorAll('h3').some((h) => h.textContent === title))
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
  await page.click(page.byId('promptCats').querySelector('[data-pcat="daily"]'))
  assert.deepEqual(titles(), ['Fix a bug'])

  const chip = page.byId('sceneGrid').querySelector('[data-filter-prompt]')
  await page.click(chip)
  assert.equal(page.byId('promptSearch').value, chip.textContent)

  const firstName = () => page.byId('catalogList').querySelector('.name').textContent
  const playbook = firstName()
  await page.click(page.byId('tabPrinciples'))
  assert.notEqual(firstName(), playbook)
  await page.type(page.byId('catalogSearch'), 'laziness')
  assert.equal(page.byId('catalogList').querySelectorAll('.cat-item').length, 1)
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
  assert.ok(page.byId('gateStatus').classList.contains('green'))

  const reloaded = await openGuidePage({ storage })
  assert.ok(reloaded.byId('gateStatus').classList.contains('green'))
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
