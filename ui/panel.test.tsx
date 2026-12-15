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
