import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'

test('confirm is separate from preview, and Claude starts private', async () => {
  const calls: string[] = []
  const host = mockHost({ requests: {
    choices: () => ({ agents: ['codex', 'claude'], registered: [], global: false, warning: '' }),
    preview: ({ agents, global }) => {
      calls.push(agents.join(',') + (global ? ' global' : ' private'))
      return { token: 'one', text: 'Private paths' }
    },
    cancel: ({ token }) => { calls.push('cancel ' + token); return true },
    apply: ({ token }) => { calls.push('apply ' + token); return 'Finished' },
  } })
  const view = await mount(panel, { host })
  assert.equal(view.find({ text: 'Confirm install' }), null)
  await view.toggle({ label: 'claude' })
  await view.press({ text: 'Preview changes' })
  await view.press({ text: 'Cancel' })
  assert.deepEqual(calls, ['claude private', 'cancel one'])
  await view.toggle({ label: 'Use global Claude Code profile' })
  await view.press({ text: 'Preview changes' })
  await view.press({ text: 'Confirm install' })
  assert.deepEqual(calls, ['claude private', 'cancel one', 'claude global', 'apply one'])
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})

test('fallback order moves before preview, and confirm is separate from cancel', async () => {
  const calls: string[] = []
  const host = mockHost({ requests: {
    choices: () => ({ agents: ['codex'], registered: ['codex'], global: false, warning: '' }),
    'fallback-board': () => ({
      lists: [{
        name: 'opus-5.5',
        order: ['copilot claude-opus-5.5', 'antigravity claude-opus-5-5'],
        rows: [
          { choice: 'copilot claude-opus-5.5', reason: '' },
          { choice: 'antigravity claude-opus-5-5', reason: 'Cooling down until 2026-12-18T00:00:00.000Z (quota)' },
        ],
      }],
      options: [{ value: 'copilot claude-opus-5.5', label: 'copilot claude-opus-5.5' }],
    }),
    'fallback-preview': ({ lists }) => {
      calls.push(lists[0].order.join(' | '))
      return { token: 'order', text: 'opus-5.5 -> antigravity claude-opus-5-5' }
    },
    'fallback-cancel': ({ token }) => { calls.push('cancel ' + token); return true },
    'fallback-apply': ({ token }) => { calls.push('apply ' + token); return 'Saved model fallback order.' },
  } })
  const view = await mount(panel, { host })
  await view.press({ text: 'Order model fallback' })
  assert.ok(view.find({ text: /Cooling down until/ }))
  await view.press({ text: 'Preview order' })
  await view.press({ text: 'Back' })
  await view.press(view.findAll({ text: 'Down' })[0])
  await view.press({ text: 'Preview order' })
  await view.press({ text: 'Confirm order' })
  assert.deepEqual(calls, [
    'copilot claude-opus-5.5 | antigravity claude-opus-5-5',
    'cancel order',
    'antigravity claude-opus-5-5 | copilot claude-opus-5.5',
    'apply order',
  ])
  assert.ok(view.find({ text: 'Saved model fallback order.' }))
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})
