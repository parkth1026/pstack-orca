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

test('prompts panel drops its old targets when Orca reports that no target source answers', async () => {
  let down = false
  const host = mockHost({
    env: { locale: 'en' },
    requests: {
      prompts: () => ({ ok: true, items: baseItems, customCount: 0, overrideCount: 0 }),
      targets: () => (down
        ? { ok: false, code: 'io_error', message: 'Orca is down' }
        : { ok: true, workspace: null, terminals: [{ id: 'term-9', title: 'Codex CLI', agent: 'codex', state: 'waiting' }], chats: [], agents: [] }),
    },
  })
  const view = await mount(promptsPanel, { host })
  assert.ok(view.find({ label: 'Delivery target' }))
  down = true
  await view.press(view.find({ label: 'Refresh targets', type: 'IconButton' }))
  assert.ok(view.find({ text: 'No active terminal/chat (copy available)' }))
  await view.unmount()
})
