import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'

const hostsState = (installed: Record<string, boolean>) => [
  { id: 'codex' as const, installed: Boolean(installed.codex), skillsDir: '~/.agents/skills', agentsDir: '~/.codex/agents', fileCount: installed.codex ? 236 : 0 },
  { id: 'antigravity' as const, installed: Boolean(installed.antigravity), skillsDir: '~/.agents/skills', agentsDir: '~/.gemini/config/agents', fileCount: installed.antigravity ? 179 : 0 },
  { id: 'claude' as const, installed: Boolean(installed.claude), skillsDir: '~/.claude/skills', agentsDir: '~/.claude/agents', fileCount: installed.claude ? 179 : 0, grokNotice: true },
]

test('normal state installs, updates, removes single host, and saves 3-field routing', async () => {
  const installed = { codex: true, antigravity: true, claude: false }
  let routing = { worker: 'current', reviewers: ['claude'], judge: 'auto' }
  const calls: string[] = []
  const host = mockHost({
    requests: {
      status: () => ({
        ok: true,
        availableAgents: ['claude', 'codex', 'antigravity', 'opencode'],
        firstClassHosts: hostsState(installed),
        routing,
        legacy: { detected: false, paths: [] },
      }),
      sync: ({ hosts }) => {
        calls.push(`sync:${hosts.join(',')}`)
        for (const h of hosts) installed[h] = true
        return { ok: true, synced: hosts, writtenFiles: 12, skipped: [] }
      },
      remove: ({ hosts }) => {
        calls.push(`remove:${hosts.join(',')}`)
        for (const h of hosts) installed[h] = false
        return { ok: true, removed: hosts, deletedFiles: 59, keptSharedFiles: 177, keptModified: [] }
      },
      'save-routing': (input) => {
        calls.push(`save:${input.worker}:${input.reviewers.join(',')}:${input.judge}`)
        routing = input
        return { ok: true, routing }
      },
    },
  })

  const view = await mount(panel, { host })
  assert.ok(view.find({ text: 'v1 · pure markdown' }))
  await view.press({ text: 'Remove codex' })
  assert.ok(view.find({ text: /59 deleted, 177 shared kept/ }))
  await view.press({ text: 'Install claude' })
  assert.ok(view.find({ text: /Synced claude/ }))
  await view.select({ label: 'worker' }, 'codex')
  await view.toggle({ label: 'opencode' })
  await view.select({ label: 'judge' }, 'antigravity')
  await view.press({ text: 'Save routing' })
  assert.deepEqual(calls, ['remove:codex', 'sync:claude', 'save:codex:claude,opencode:antigravity'])
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})

test('legacy state blocks sync until cleanup-legacy runs', async () => {
  let legacy = true
  const calls: string[] = []
  const host = mockHost({
    requests: {
      status: () => ({
        ok: true,
        availableAgents: ['claude', 'codex', 'antigravity'],
        firstClassHosts: hostsState({}),
        routing: { worker: 'current', reviewers: [], judge: 'auto' },
        legacy: { detected: legacy, paths: legacy ? ['~/.parkth1026-pstack-orca', '~/.pstack-orca'] : [] },
      }),
      'cleanup-legacy': ({ confirm }) => {
        calls.push(`cleanup:${confirm}`)
        legacy = false
        return { ok: true, removedPaths: ['~/.parkth1026-pstack-orca', '~/.pstack-orca'], skipped: [] }
      },
    },
  })

  const view = await mount(panel, { host })
  assert.ok(view.find({ text: 'legacy detected' }))
  assert.equal(view.find({ text: 'Install codex' })?.disabled, true)
  await view.press({ text: 'Clean up legacy files' })
  assert.deepEqual(calls, ['cleanup:true'])
  assert.ok(view.find({ text: 'v1 · pure markdown' }))
  assert.equal(view.find({ text: 'Install codex' })?.disabled, false)
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})

test('conflict state displays skipped unmanaged files', async () => {
  const host = mockHost({
    requests: {
      status: () => ({
        ok: true,
        availableAgents: ['claude', 'codex', 'antigravity'],
        firstClassHosts: hostsState({ codex: true }),
        routing: { worker: 'current', reviewers: [], judge: 'auto' },
        legacy: { detected: false, paths: [] },
      }),
      sync: () => ({
        ok: true,
        synced: ['codex'],
        writtenFiles: 1,
        skipped: [{ path: '~/.agents/skills/teach/SKILL.md', reason: 'existing_unmanaged_file' }],
      }),
    },
  })

  const view = await mount(panel, { host })
  await view.press({ text: 'Update codex' })
  assert.ok(view.find({ text: /1 unmanaged or modified file\(s\) skipped/ }))
  assert.ok(view.find({ text: /existing_unmanaged_file/ }))
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})
