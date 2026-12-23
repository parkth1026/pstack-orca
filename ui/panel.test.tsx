import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'
import type { HostId, Routing } from './panel'

const efforts = ['low', 'medium', 'high', 'xhigh']
const defaultAgents = [
  { id: 'claude', name: 'Claude' },
  { id: 'codex', name: 'Codex' },
  { id: 'antigravity', name: 'Antigravity' },
]
const catalogs: Record<string, { id: string, label: string, isDefault: boolean, efforts: string[] }[]> = {
  claude: [
    { id: 'opus', label: 'Opus', isDefault: true, efforts },
    { id: 'fable', label: 'Fable', isDefault: false, efforts },
  ],
  codex: [
    { id: 'gpt-5.4', label: 'GPT-5.4', isDefault: true, efforts },
  ],
  antigravity: [
    { id: 'gemini-4-neon', label: 'Gemini 4 Neon', isDefault: false, efforts },
  ],
}

const hostsState = (installed: Partial<Record<HostId, boolean>>) => [
  { id: 'codex' as const, installed: Boolean(installed.codex), skillsDir: '~/.agents/skills', agentsDir: '~/.codex/agents', fileCount: installed.codex ? 236 : 0 },
  { id: 'antigravity' as const, installed: Boolean(installed.antigravity), skillsDir: '~/.agents/skills', agentsDir: '~/.gemini/config/agents', fileCount: installed.antigravity ? 179 : 0 },
  { id: 'claude' as const, installed: Boolean(installed.claude), skillsDir: '~/.claude/skills', agentsDir: '~/.claude/agents', fileCount: installed.claude ? 179 : 0, grokNotice: true },
]

const ROLE_NAMES = ['code', 'judgment and prose', 'swarm workers', 'arena runners, interrogate reviewers', 'arena cross-judge']

const hasCallout = (view: Awaited<ReturnType<typeof mount>>, title: string) =>
  view.findAll({ type: 'Callout' }).some((node) => node.props?.title === title)

type Setup = {
  locale?: string
  installed?: Partial<Record<HostId, boolean>>
  routing?: Routing
  routingError?: string
  legacyPaths?: string[]
  syncSkipped?: { path: string, reason: string }[]
}

async function mountPanel({
  locale = 'en',
  installed = { codex: true, antigravity: true, claude: false },
  routing = {},
  routingError,
  legacyPaths = [],
  syncSkipped = [],
}: Setup = {}) {
  const hostState: Partial<Record<HostId, boolean>> = { ...installed }
  let storedRouting: Routing = routing
  let currentRoutingError = routingError
  let currentLegacy = [...legacyPaths]
  const saves: Routing[] = []
  const calls: string[] = []

  const host = mockHost({
    requests: {
      status: () => ({
        ok: true as const,
        version: '0.7.1',
        agents: defaultAgents,
        firstClassHosts: hostsState(hostState),
        routing: storedRouting,
        ...(currentRoutingError ? { routingError: currentRoutingError } : {}),
        legacy: { detected: currentLegacy.length > 0, paths: currentLegacy },
      }),
      'agent-models': ({ agent }: { agent: string }) => ({
        ok: true as const,
        agent,
        models: catalogs[agent] ?? [],
      }),
      'save-routing': ({ routing: next }: { routing: Routing }) => {
        saves.push(next)
        storedRouting = next
        currentRoutingError = undefined
        return { ok: true as const, routing: storedRouting }
      },
      sync: ({ hosts }: { hosts: HostId[] }) => {
        calls.push(`sync:${hosts.join(',')}`)
        for (const h of hosts) hostState[h] = true
        return { ok: true as const, synced: hosts, writtenFiles: 12, skipped: syncSkipped }
      },
      remove: ({ hosts }: { hosts: HostId[] }) => {
        calls.push(`remove:${hosts.join(',')}`)
        for (const h of hosts) hostState[h] = false
        return { ok: true as const, removed: hosts, deletedFiles: 59, keptSharedFiles: 177, keptModified: [] }
      },
      'cleanup-legacy': ({ confirm }: { confirm: boolean }) => {
        calls.push(`cleanup:${confirm}`)
        const removedPaths = currentLegacy
        currentLegacy = []
        return { ok: true as const, removedPaths, skipped: [] }
      },
    },
  })

  const view = await mount(panel, { host, locale })
  const cleanup = async () => {
    assert.deepEqual(view.errors, [])
    assert.deepEqual(view.refusals, [])
    await view.unmount()
  }
  return { view, saves, calls, cleanup }
}

test('renders two-tab bilingual panel and switches between English and Chinese', async () => {
  const { view, cleanup } = await mountPanel({ locale: 'en' })
  assert.ok(view.find({ text: 'v0.7.1' }))
  assert.ok(view.find({ text: 'Roles' }))
  assert.ok(view.find({ text: 'Install' }))
  for (const name of ROLE_NAMES) assert.ok(view.find({ text: name }), `missing role: ${name}`)

  await view.press({ text: '中文' })
  assert.ok(view.find({ text: '分工' }))
  assert.ok(view.find({ text: '安装' }))

  await view.press({ text: 'English' })
  assert.ok(view.find({ text: 'Roles' }))
  assert.ok(view.find({ text: 'Install' }))
  await cleanup()
})

test('saves and resets sparse routing for single and list roles with optional effort', async () => {
  const { view, saves, cleanup } = await mountPanel({ locale: 'en' })

  await view.press(view.findAll({ text: 'Edit', type: 'Button' })[0])
  await view.select({ label: 'CLI' }, 'claude')
  assert.deepEqual(saves.at(-1), { code: { agent: 'claude' } })

  await view.select({ label: 'Model' }, 'opus')
  assert.deepEqual(saves.at(-1), { code: { agent: 'claude', model: 'opus' } })

  await view.select({ label: 'effort' }, 'xhigh')
  assert.deepEqual(saves.at(-1), { code: { agent: 'claude', model: 'opus', effort: 'xhigh' } })

  await view.select({ label: 'effort' }, 'default')
  assert.deepEqual(saves.at(-1), { code: { agent: 'claude', model: 'opus' } })

  await view.press({ text: 'Reset to default' })
  assert.deepEqual(saves.at(-1), {})
  await view.press({ text: 'Done' })

  await view.press(view.findAll({ text: 'Edit', type: 'Button' })[4])
  await view.press({ text: 'Choose' })
  assert.deepEqual(saves.at(-1), { judge: [{ agent: 'claude' }] })

  await view.press({ text: 'Add' })
  assert.deepEqual(saves.at(-1), { judge: [{ agent: 'claude' }, { agent: 'codex' }] })

  await view.press(view.findAll({ label: 'Move up' })[0])
  assert.deepEqual(saves.at(-1), { judge: [{ agent: 'codex' }, { agent: 'claude' }] })

  await view.press({ text: 'Reset to default' })
  assert.deepEqual(saves.at(-1), {})
  await cleanup()
})

test('displays routingError callout and clears it after saving valid routing', async () => {
  const { view, saves, cleanup } = await mountPanel({
    locale: 'en',
    routingError: 'Unsupported routing field: worker',
  })

  assert.ok(hasCallout(view, 'Invalid routing config. Defaults apply for now.'))
  assert.ok(view.find({ text: 'Unsupported routing field: worker' }))

  await view.press(view.findAll({ text: 'Edit', type: 'Button' })[0])
  await view.select({ label: 'CLI' }, 'codex')
  assert.deepEqual(saves.at(-1), { code: { agent: 'codex' } })
  assert.equal(hasCallout(view, 'Invalid routing config. Defaults apply for now.'), false)
  assert.equal(view.find({ text: 'Unsupported routing field: worker' }), null)
  await cleanup()
})

test('legacy state blocks install actions until cleanup-legacy runs', async () => {
  const { view, calls, cleanup } = await mountPanel({
    locale: 'en',
    installed: {},
    legacyPaths: ['~/.parkth1026-pstack-orca', '~/.pstack-orca'],
  })

  assert.ok(hasCallout(view, 'Old pstack version found'))
  assert.ok(view.find({ text: '~/.pstack-orca' }))

  await view.select({ type: 'Tabs' }, 'install')
  const blockedButtons = view.findAll({ text: 'Install', type: 'Button' })
  assert.ok(blockedButtons.length >= 3)
  assert.equal(blockedButtons[0].disabled, true)

  await view.press({ text: 'Clean up old files' })
  assert.deepEqual(calls, ['cleanup:true'])
  assert.equal(hasCallout(view, 'Old pstack version found'), false)
  assert.equal(view.findAll({ text: 'Install', type: 'Button' })[0].disabled, false)
  await cleanup()
})

test('install tab syncs, removes hosts, and shows skipped unmanaged files', async () => {
  const { view, calls, cleanup } = await mountPanel({
    locale: 'en',
    installed: { codex: true, antigravity: false, claude: false },
    syncSkipped: [{ path: '~/.agents/skills/teach/SKILL.md', reason: 'existing_unmanaged_file' }],
  })

  await view.select({ type: 'Tabs' }, 'install')
  await view.press({ text: 'Update' })
  assert.ok(hasCallout(view, '1 file was not overwritten'))
  assert.ok(view.find({ text: '~/.agents/skills/teach/SKILL.md' }))

  await view.press({ text: 'Remove' })
  assert.ok(view.find({ text: 'Removed from Codex. 59 files deleted.' }))
  assert.deepEqual(calls, ['sync:codex', 'remove:codex'])
  await cleanup()
})
