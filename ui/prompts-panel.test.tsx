import { assert, mockHost, mount, test } from 'orca/testing'
import * as promptsPanel from './prompts-panel'
import type { PromptItem } from './prompts-panel'

const baseItems: PromptItem[] = [
  {
    id: 'overnight-task',
    category: 'hands-off',
    stage: 'L3',
    skill: '/poteto-mode · Autonomous run',
    title: 'L3 Overnight contract',
    when: 'Safe overnight run with checks and decision log.',
    example: '/poteto-mode im going to bed. example.',
    template: '/poteto-mode im going to bed. <goal> off <base>.',
    builtin: true,
    customized: false,
    pinned: false,
    placeholders: ['goal', 'base'],
  },
  {
    id: 'bug-fix',
    category: 'daily',
    stage: 'L1',
    skill: '/poteto-mode · Bug fix',
    title: 'Bug fix',
    when: 'Repro first before editing.',
    example: '/poteto-mode crash. repro first.',
    template: '/poteto-mode <symptom>. repro first.',
    builtin: true,
    customized: false,
    pinned: false,
    placeholders: ['symptom'],
  },
]

test('prompts panel fills placeholders, dispatches fill-terminal without Enter, creates custom prompt, and opens visual guide', async () => {
  let store = structuredClone(baseItems)
  const dispatches: unknown[] = []
  const openedGuides: unknown[] = []

  const host = mockHost({
    env: { locale: 'en' },
    requests: {
      prompts: (input: { action: string; id?: string; item?: { id?: string; title: string; category: PromptItem['category']; when: string; example: string; template: string; skill: string } }) => {
        if (input.action === 'save' && input.item) {
          const id = input.item.id || 'custom-1'
          const phs = [...input.item.template.matchAll(/<([^<>]+)>/g)].map((m) => m[1])
          const next: PromptItem = { ...input.item, id, builtin: false, pinned: false, placeholders: phs }
          store = [next, ...store.filter((i) => i.id !== id)]
        } else if (input.action === 'pin' && input.id) {
          store = store.map((i) => (i.id === input.id ? { ...i, pinned: !i.pinned } : i))
        }
        return { ok: true, items: store, customCount: store.filter((i) => !i.builtin).length, overrideCount: 0 }
      },
      targets: () => ({
        ok: true,
        workspace: { id: 'ws-1', displayName: 'repo', branch: 'main' },
        terminals: [{ id: 'term-9', title: 'Codex CLI', agent: 'codex', state: 'waiting' }],
        chats: [{ id: 'orca_session_id:chat-1', title: 'OMP', agent: 'omp', state: 'idle' }],
        agents: [{ id: 'codex', name: 'Codex' }],
      }),
      dispatch: (payload: unknown) => {
        dispatches.push(payload)
        return { ok: true, mode: 'fill-terminal', detail: 'Filled into terminal input' }
      },
      'open-guide': (payload: unknown) => {
        openedGuides.push(payload)
        return { ok: true, url: 'http://127.0.0.1:9999/#autonomy', reused: false }
      },
    },
  })

  const view = await mount(promptsPanel, { host })
  assert.ok(view.find({ text: 'pstack prompts' }))
  assert.ok(view.find({ text: 'L3 Overnight contract' }))

  await view.press(view.findAll({ text: 'Use / Fill', type: 'Button' })[0])
  await view.type(view.find({ label: 'goal', type: 'Input' }), 'migrate parser')
  await view.type(view.find({ label: 'base', type: 'Input' }), 'main')
  await view.press(view.findAll({ text: 'Fill input', type: 'Button' })[0])
  assert.deepEqual(dispatches.at(-1), {
    mode: 'fill-terminal',
    targetId: 'term-9',
    text: '/poteto-mode im going to bed. migrate parser off main.',
  })

  await view.press(view.find({ text: 'New', type: 'Button' }))
  await view.type(view.find({ label: 'Title', type: 'Input' }), 'Release gate')
  await view.type(view.find({ label: 'Prompt template (use <placeholder> for blanks)', type: 'Textarea' }), '/poteto-mode check <pkg>')
  await view.press(view.find({ text: 'Save prompt', type: 'Button' }))
  assert.ok(view.find({ text: 'Release gate' }))

  await view.press(view.find({ text: 'Visual Guide', type: 'Button' }))
  assert.equal(openedGuides.length, 1)

  await view.unmount()
})

const liveTargets = (id: string) => ({
  ok: true,
  workspace: null,
  terminals: [{ id, title: `Terminal ${id}`, agent: 'codex', state: 'waiting' }],
  chats: [],
  agents: [],
})
const emptyTargets = { ok: true, workspace: null, terminals: [], chats: [], agents: [] }
const probeFailure = { ok: false, code: 'io_error', message: 'agents.list unavailable: Orca is down' }

async function mountWithTargets(locale: string, first: () => unknown) {
  let answer = first
  const dispatches: unknown[] = []
  const host = mockHost({
    requests: {
      prompts: () => ({ ok: true, items: [baseItems[1]], customCount: 0, overrideCount: 0 }),
      targets: () => answer(),
      dispatch: (payload: unknown) => {
        dispatches.push(payload)
        return { ok: true, mode: 'fill-terminal', detail: 'Delivered' }
      },
    },
  })
  const view = await mount(promptsPanel, { host, locale })
  const count = (query: Parameters<typeof view.findAll>[0]) => view.findAll(query).length
  const button = (text: string) => count({ text, type: 'Button' })
  const refreshWith = async (next: () => unknown, control: Parameters<typeof view.press>[0]) => {
    answer = next
    await view.press(control)
  }
  return { view, count, button, refreshWith, dispatches }
}

const refreshIcon = { label: 'Refresh targets', type: 'IconButton' }
const retryButton = { text: 'Retry', type: 'Button' }
const emptyText = { text: 'No active terminal/chat (copy available)' }
const failureTitle = { label: 'Could not load delivery targets', type: 'Callout' }

for (const [name, fail] of [
  ['an ok: false response', () => probeFailure],
  ['a rejected request', () => { throw new Error(probeFailure.message) }],
] as const) {
  test(`prompts panel reports ${name} as a failed target probe, not as an empty list`, async () => {
    const { view, count, button, refreshWith, dispatches } = await mountWithTargets('en', () => liveTargets('old'))
    assert.equal(button('Fill input'), 1)
    assert.equal(button('Fill & send'), 1)

    await refreshWith(fail, refreshIcon)
    assert.equal(count(failureTitle), 1)
    assert.ok(view.find({ text: probeFailure.message }))
    assert.equal(count(retryButton), 1)
    assert.equal(count(emptyText), 0)
    assert.equal(count({ label: 'Delivery target' }), 0)
    assert.equal(button('Fill input'), 0)
    assert.equal(button('Fill & send'), 0)

    await view.press({ text: 'Copy', type: 'Button' })
    assert.deepEqual(dispatches, [{ mode: 'copy', text: '/poteto-mode <symptom>. repro first.' }])
    await view.unmount()
  })
}

test('prompts panel shows the empty-list text without a failure when the probe succeeds with no targets', async () => {
  const { view, count, button, refreshWith } = await mountWithTargets('en', () => probeFailure)
  assert.equal(count(failureTitle), 1)

  await refreshWith(() => emptyTargets, retryButton)
  assert.equal(count(emptyText), 1)
  assert.equal(count(refreshIcon), 1)
  assert.equal(count({ type: 'Callout' }), 0)
  assert.equal(count(retryButton), 0)
  assert.equal(button('Fill input'), 0)
  assert.equal(button('Fill & send'), 0)
  assert.equal(button('Copy'), 1)
  await view.unmount()
})

test('prompts panel delivers to the new target after a retry recovers', async () => {
  const { view, count, refreshWith, dispatches } = await mountWithTargets('en', () => liveTargets('old'))
  await refreshWith(() => probeFailure, refreshIcon)
  await refreshWith(() => liveTargets('fresh'), retryButton)
  assert.equal(count({ type: 'Callout' }), 0)
  assert.equal(count(emptyText), 0)
  assert.equal(count({ label: 'Delivery target' }), 1)

  const text = '/poteto-mode <symptom>. repro first.'
  await view.press({ text: 'Fill input', type: 'Button' })
  await view.press({ text: 'Fill & send', type: 'Button' })
  assert.deepEqual(dispatches, [
    { mode: 'fill-terminal', targetId: 'fresh', text },
    { mode: 'send-terminal', targetId: 'fresh', text },
  ])
  await view.unmount()
})

test('prompts panel reports a failed target probe in Chinese', async () => {
  const { view, count, button } = await mountWithTargets('zh-CN', () => probeFailure)
  assert.equal(count({ label: '目标探测失败', type: 'Callout' }), 1)
  assert.ok(view.find({ text: probeFailure.message }))
  assert.equal(button('重试'), 1)
  assert.equal(button('复制'), 1)
  assert.equal(count({ text: '当前无活跃终端/对话（可复制）' }), 0)
  await view.unmount()
})
