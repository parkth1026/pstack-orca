import { existsSync, readdirSync } from 'node:fs'
import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'
import type { HostId, Routing } from './panel'

const efforts = ['low', 'medium', 'high', 'xhigh']
const defaultAgents = [
  { id: 'claude', name: 'Claude' },
  { id: 'codex', name: 'Codex' },
  { id: 'antigravity', name: 'Antigravity' },
  { id: 'opencode', name: 'OpenCode' },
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
  opencode: [],
}

const hostsState = (installed: Partial<Record<HostId, boolean>>) => [
  { id: 'codex' as const, installed: Boolean(installed.codex), skillsDir: '~/.agents/skills', agentsDir: '~/.codex/agents', fileCount: installed.codex ? 237 : 0 },
  { id: 'antigravity' as const, installed: Boolean(installed.antigravity), skillsDir: '~/.agents/skills', agentsDir: '~/.gemini/config/agents', fileCount: installed.antigravity ? 180 : 0 },
  { id: 'claude' as const, installed: Boolean(installed.claude), skillsDir: '~/.claude/skills', agentsDir: '~/.claude/agents', fileCount: installed.claude ? 180 : 0, grokNotice: true },
]

const ROLE_NAMES = [
  'code',
  'judgment and prose',
  'swarm workers',
  'arena runners, interrogate reviewers',
  'arena cross-judge pool',
]

const hasCallout = (view: { findAll(q: { type: string }): { props?: Record<string, unknown> }[] }, title: string) =>
  view.findAll({ type: 'Callout' }).some((node) => node.props?.title === title)

type Setup = {
  copyWorks?: boolean
  locale?: string
  agents?: { id: string, name: string }[]
  modelCatalogs?: Record<string, { id: string, label: string, isDefault: boolean, efforts: string[] }[]>
  installed?: Partial<Record<HostId, boolean>>
  routing?: Routing
  routingError?: string
  legacyPaths?: string[]
  syncSkipped?: { path: string, reason: string }[]
  onSave?: (routing: Routing, callIndex: number) => Promise<{ ok: true, routing: Routing } | { ok: false, code: string, message: string }> | { ok: true, routing: Routing } | { ok: false, code: string, message: string }
}

async function mountPanel({
  copyWorks = true,
  locale = 'en',
  agents = defaultAgents,
  modelCatalogs = catalogs,
  installed = { codex: true, antigravity: true, claude: false },
  routing = {},
  routingError,
  legacyPaths = [],
  syncSkipped = [],
  onSave,
}: Setup = {}) {
  const hostState: Partial<Record<HostId, boolean>> = { ...installed }
  let storedRouting: Routing = routing
  let currentRoutingError = routingError
  let currentLegacy = [...legacyPaths]
  const saves: Routing[] = []
  const calls: string[] = []

  const host = mockHost({
    requests: {
      'open-guide': (input) => {
        if ('action' in input) {
          calls.push(`copy:${input.command}`)
          return copyWorks ? { ok: true, copied: true } : { ok: false, code: 'io_error', message: 'blocked' }
        }
        calls.push(`guide:${input.section}:${input.lang}`)
        return { ok: true, url: 'http://127.0.0.1/' }
      },
      status: () => ({
        ok: true as const,
        version: '0.7.1',
        agents,
        firstClassHosts: hostsState(hostState),
        routing: storedRouting,
        ...(currentRoutingError ? { routingError: currentRoutingError } : {}),
        legacy: { detected: currentLegacy.length > 0, paths: currentLegacy },
      }),
      'agent-models': ({ agent }: { agent: string }) => ({
        ok: true as const,
        agent,
        models: modelCatalogs[agent] ?? [],
      }),
      'save-routing': async ({ routing: next }: { routing: Routing }) => {
        const idx = saves.length
        saves.push(next)
        if (onSave) {
          const custom = await onSave(next, idx)
          if (custom.ok) {
            storedRouting = custom.routing
            currentRoutingError = undefined
          }
          return custom
        }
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
        return { ok: true as const, removed: hosts, deletedFiles: 59, keptSharedFiles: 178, keptModified: [] }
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
    assert.deepEqual(view.warnings, [])
    assert.deepEqual(view.refusals, [])
    await view.unmount()
  }
  return { view, saves, calls, cleanup }
}

test('Quick Start copies every skill in the tree and every example in both languages and prefixes', async () => {
  const { view, calls, cleanup } = await mountPanel()
  const skills = new URL('../tree/skills/', import.meta.url)
  const names = readdirSync(skills).filter((name) => existsSync(new URL(name + '/SKILL.md', skills))).sort()
  assert.equal(names.filter((name) => name.startsWith('principle-')).length, 24)
  assert.equal(names.length, 62)
  assert.ok(view.find({ text: /Codex uses \$name/ }))
  const groups = () => view.findAll({ type: 'Collapsible' })
  assert.equal(view.find({ label: 'Start & Core Workflows · 17' })?.props?.open, true)
  assert.equal(groups().filter((g) => !g.props?.open).length, 7)
  for (const group of groups().filter((g) => !g.props?.open)) await view.toggle({ label: group.label! })
  for (const lang of ['en', 'zh']) {
    if (lang === 'zh') {
      await view.press({ text: '中文', type: 'Button' })
      assert.ok(view.find({ text: '3. 快速入门' }))
      assert.ok(view.find({ text: /23 条可填空复制/ }))
    }
    for (const prefix of ['/', '$']) {
      await view.press({ text: prefix === '/' ? '/ Claude · Antigravity' : '$ Codex', type: 'Button' })
      const intro = (lang === 'en' ? 'Start with ' : '用 ') + prefix + 'poteto-mode'
      assert.ok(view.findAll({ type: 'Text' }).some((node) => node.text.startsWith(intro)))
      const commands = view.findAll({ type: 'CodeView' }).map((node) => {
        assert.equal(node.props?.wrap, true)
        return String(node.props?.code)
      })
      assert.deepEqual(commands.filter((c) => !c.includes(' ')).sort(), names.map((name) => prefix + name))
      const examples = commands.filter((c) => c.includes(' '))
      assert.equal(examples.length, 13)
      assert.equal(new Set(examples).size, 13)
      assert.ok(examples.every((c) => c.startsWith(prefix + 'poteto-mode ')))
      assert.ok(examples[0].includes(prefix + 'tdd'))
      assert.ok(examples[0].includes(lang === 'zh' ? '修复' : 'Fix'))
      for (const command of commands) {
        const control = view.findAll({ type: 'Button' }).find((node) => node.props?.tooltip === command)
        assert.ok(control, command)
        await view.press(control!)
        assert.equal(calls.at(-1), 'copy:' + command)
        assert.equal(view.findAll({ type: 'Button', text: lang === 'zh' ? '已复制' : 'Copied' }).length, 1)
      }
    }
    await view.press({ type: 'Button', text: lang === 'zh' ? '打开完整可视化指南' : 'Open full Visual Guide' })
    assert.equal(calls.at(-1), 'guide:autonomy:' + lang)
  }
  await cleanup()
})

test('search opens matching groups across languages and restores previous expansion on clear', async () => {
  const { view, cleanup } = await mountPanel()
  const search = (value: string) => view.type({ type: 'Input', label: 'Search skills, scenarios or groups' }, value, { replace: true })
  const codes = () => view.findAll({ type: 'CodeView' }).map((node) => node.props?.code)
  assert.ok(view.find({ text: '75 total · 62 skills · 13 examples' }))
  assert.equal(codes().length, 8)
  await view.toggle({ label: 'Code Cleanup & Technical Writing · 5' })
  assert.equal(codes().length, 13)
  await search(' /DeSLoP ')
  assert.deepEqual(codes(), ['/deslop'])
  assert.ok(view.find({ text: '1 total · 1 skill · 0 examples' }))
  await search('执行路径')
  assert.deepEqual(codes(), ['/how'])
  await search('Requirements & Code')
  assert.equal(codes().length, 7)
  await search('trace how')
  assert.deepEqual(codes(), ['/how'])
  await search('委派')
  assert.deepEqual(codes(), ['/principle-guard-the-context-window', '/principle-never-block-on-the-human'])
  await search('$principle-model-the-domain')
  assert.deepEqual(codes(), ['/principle-model-the-domain'])
  await view.press({ type: 'Button', text: '$ Codex' })
  assert.deepEqual(codes(), ['$principle-model-the-domain'])
  await search('autopilot')
  assert.equal(codes().length, 2)
  assert.equal(codes()[0], '$pstack-autopilot')
  assert.ok(String(codes()[1]).startsWith('$poteto-mode autopilot'))
  await search('architecture')
  assert.ok(view.findAll({ type: 'Collapsible' }).filter((node) => node.props?.open).length >= 2)
  await search('nothing-matches-this')
  assert.ok(view.find({ type: 'EmptyState' }))
  assert.equal(codes().length, 0)
  await view.press({ type: 'Button', text: 'Clear search' })
  assert.equal(view.find({ type: 'EmptyState' }), null)
  assert.equal(codes().length, 13)
  assert.ok(codes().includes('$deslop'))
  await cleanup()
})

test('Quick Start defaults to $ for Codex alone and gives a manual fallback on failure', async () => {
  const { view, calls, cleanup } = await mountPanel({ installed: { codex: true }, copyWorks: false })
  assert.ok(view.find({ text: /Start with \$poteto-mode/ }))
  await view.press(view.findAll({ type: 'Button', text: 'Copy' })[0])
  assert.equal(calls.at(-1), 'copy:$poteto-mode')
  assert.ok(view.find({ text: /copy it manually/ }))
  assert.equal(view.find({ text: 'Copied', type: 'Button' }), null)
  await view.press({ type: 'Button', text: '/ Claude · Antigravity' })
  assert.equal(view.find({ text: /copy it manually/ }), null)
  await cleanup()
})

test('Install groups physical directories and updates or removes only the selected host', async () => {
  const { view, calls, cleanup } = await mountPanel({ installed: { codex: true, antigravity: true, claude: true } })
  await view.press({ text: 'Manage', type: 'Button' })
  for (const text of ['~/.agents/skills', '~/.claude/skills']) {
    assert.equal(view.findAll({ type: 'Code', text }).length, 1)
  }
  for (const [index, id] of ['codex', 'antigravity', 'claude'].entries()) {
    await view.press(view.findAll({ type: 'Button', text: 'Update' })[index])
    assert.equal(calls.at(-1), 'sync:' + id)
    await view.press(view.findAll({ type: 'Button', text: 'Remove' })[index])
    assert.equal(calls.at(-1), 'remove:' + id)
    assert.equal(view.findAll({ type: 'Button', text: 'Install' }).length, 1)
    await view.press({ type: 'Button', text: 'Install' })
    assert.equal(calls.at(-1), 'sync:' + id)
  }
  await cleanup()
})

test('renders single-page 3-stage panel with passthrough CLIs and bilingual toggle', async () => {
  const { view, cleanup } = await mountPanel({ locale: 'en' })
  assert.equal(view.findAll({ type: 'Tabs' }).length, 0)
  assert.ok(view.find({ text: 'v0.7.1' }))
  assert.ok(view.find({ text: '1. Install' }))
  assert.ok(view.find({ text: '2. Role Overrides' }))
  assert.equal(view.find({ label: 'Single roles' }), null)
  assert.ok(view.find({ text: /Manual skills.*Bots.*pstack-autopilot.*code for writing.*judge.*one cross-vendor blind reviewer.*Arena judge.*reviewers.*full multi-model panel.*judgment.*read-only lookup/ }))
  assert.ok(view.find({ text: '3. Quick Start' }))
  assert.ok(view.find({ text: /OpenCode/ }))

  await view.press({ text: 'Customize', type: 'Button' })
  assert.ok(view.find({ label: 'Single roles' }))
  assert.ok(view.find({ label: 'Panel roles' }))
  for (const name of ROLE_NAMES) assert.ok(view.find({ text: name }), `missing role: ${name}`)

  await view.press({ text: '中文', type: 'Button' })
  assert.ok(view.find({ text: '1. 安装' }))
  assert.ok(view.find({ label: 'Single roles' }))
  assert.ok(view.find({ label: 'Panel roles' }))
  for (const name of ROLE_NAMES) assert.ok(view.find({ text: name }), `missing zh role: ${name}`)
  await view.press({ text: '收起', type: 'Button' })
  assert.equal(view.find({ label: 'Single roles' }), null)
  assert.ok(view.find({ text: /手动技能.*项目 Bot.*pstack-autopilot.*code 写.*judge.*单席跨厂商盲审.*Arena 裁判.*reviewers 全员.*多模型群审.*judgment 只读查证/ }))
  await cleanup()
})

test('supports single-role primary + ordered backup fallback editing and canonicalization', async () => {
  const { view, saves, cleanup } = await mountPanel({
    locale: 'en',
    routing: { code: { agent: 'claude', model: 'opus', effort: 'xhigh' } },
  })

  await view.press(view.findAll({ text: 'Edit', type: 'Button' })[0])
  await view.press({ text: 'Add backup', type: 'Button' })
  assert.deepEqual(saves.at(-1)?.code, [
    { agent: 'claude', model: 'opus', effort: 'xhigh' },
    { agent: 'codex' },
  ])

  await view.press({ label: 'Move up', type: 'IconButton' })
  assert.deepEqual(saves.at(-1)?.code, [
    { agent: 'codex' },
    { agent: 'claude', model: 'opus', effort: 'xhigh' },
  ])

  await view.press(view.findAll({ label: 'Remove', type: 'IconButton' })[0])
  assert.deepEqual(saves.at(-1)?.code, { agent: 'claude', model: 'opus', effort: 'xhigh' })

  await view.press({ text: 'Reset to default', type: 'Button' })
  assert.deepEqual(saves.at(-1), {})
  await cleanup()
})

test('pstack presets preview large, medium, and small tiers before saving', async () => {
  const { view, saves, cleanup } = await mountPanel({
    locale: 'en',
    routing: { code: { agent: 'codex' } },
  })

  await view.press({ text: 'pstack presets', type: 'Button' })
  assert.equal(saves.length, 0)

  await view.press({ text: 'medium', type: 'Button' })
  await view.press({ text: 'Apply medium', type: 'Button' })
  assert.deepEqual(saves[0], {
    code: { agent: 'claude', model: 'opus', effort: 'high' },
    judgment: { agent: 'claude', model: 'opus', effort: 'high' },
    swarm: { agent: 'claude', model: 'opus', effort: 'medium' },
    reviewers: [
      { agent: 'claude', model: 'fable', effort: 'medium' },
      { agent: 'claude', model: 'opus', effort: 'medium' },
      { agent: 'antigravity', model: 'gemini-4-neon', effort: 'high' },
    ],
    judge: [
      { agent: 'claude', model: 'opus', effort: 'medium' },
      { agent: 'antigravity', model: 'gemini-4-neon', effort: 'high' },
    ],
  })

  await view.press({ text: 'pstack presets', type: 'Button' })
  await view.press({ text: 'small', type: 'Button' })
  await view.press({ text: 'Apply small', type: 'Button' })
  assert.deepEqual(saves[1]?.code, { agent: 'claude', model: 'opus', effort: 'medium' })
  assert.deepEqual(saves[1]?.swarm, { agent: 'claude', model: 'opus', effort: 'low' })
  assert.deepEqual(saves[1]?.judge, [
    { agent: 'claude', model: 'opus', effort: 'low' },
    { agent: 'antigravity', model: 'gemini-4-neon', effort: 'medium' },
  ])
  await cleanup()
})

test('handles routingError auto-expand, legacy cleanup block, and batch install skipped callout', async () => {
  const broken = await mountPanel({
    locale: 'en',
    routingError: 'Unsupported routing field: worker',
  })
  assert.ok(hasCallout(broken.view, 'Invalid routing config. Defaults apply for now.'))
  await broken.view.press(broken.view.findAll({ text: 'Edit', type: 'Button' })[0])
  await broken.view.select({ label: 'CLI', type: 'Select' }, 'codex')
  assert.equal(hasCallout(broken.view, 'Invalid routing config. Defaults apply for now.'), false)
  await broken.cleanup()

  const legacy = await mountPanel({
    locale: 'en',
    installed: {},
    legacyPaths: ['~/.pstack-orca'],
    syncSkipped: [{ path: '~/.agents/skills/teach/SKILL.md', reason: 'existing_unmanaged_file' }],
  })
  assert.ok(hasCallout(legacy.view, 'Old pstack version found'))
  await legacy.view.press({ text: 'Clean up old files', type: 'Button' })
  assert.deepEqual(legacy.calls, ['cleanup:true'])
  await legacy.view.press({ text: 'Install detected CLIs', type: 'Button' })
  assert.equal(legacy.calls[1], 'sync:codex,antigravity,claude')
  assert.ok(hasCallout(legacy.view, '1 file was not overwritten'))
  await legacy.cleanup()
})

test('edits model/effort, reorders judge seats, and drops dependent queued saves after an earlier save fails', async () => {
  const { view, saves, cleanup } = await mountPanel({
    locale: 'en',
    routing: {
      code: { agent: 'codex' },
      judge: [{ agent: 'claude' }, { agent: 'antigravity' }],
    },
  })

  await view.press(view.findAll({ text: 'Edit', type: 'Button' })[0])
  await view.select({ label: 'Model', type: 'Select' }, 'gpt-5.4')
  await view.select({ label: 'effort', type: 'Select' }, 'high')
  assert.deepEqual(saves.at(-1)?.code, { agent: 'codex', model: 'gpt-5.4', effort: 'high' })

  await view.press(view.findAll({ text: 'Edit', type: 'Button' }).at(-1)!)
  await view.press({ label: 'Move up', type: 'IconButton' })
  assert.deepEqual(saves.at(-1)?.judge, [{ agent: 'antigravity' }, { agent: 'claude' }])
  await cleanup()

  const firstGate = Promise.withResolvers<void>()
  const raced = await mountPanel({
    locale: 'en',
    routing: { code: [{ agent: 'claude' }, { agent: 'codex' }] },
    onSave: async (next, idx) => {
      if (idx === 0) {
        await firstGate.promise
        return { ok: false, code: 'io_error', message: 'disk full' }
      }
      return { ok: true, routing: next }
    },
  })

  await raced.view.press(raced.view.findAll({ text: 'Edit', type: 'Button' })[0])
  const movePromise = raced.view.press({ label: 'Move up', type: 'IconButton' })
  const removePromise = raced.view.press(raced.view.findAll({ label: 'Remove', type: 'IconButton' })[1])
  firstGate.resolve()
  await Promise.all([movePromise, removePromise])

  assert.equal(raced.saves.length, 1, 'dependent remove must not fire after moveUp fails')
  assert.ok(hasCallout(raced.view, 'Something went wrong'))
  await raced.cleanup()
})

test('preset preview skips missing catalog models and clamps unsupported efforts before applying', async () => {
  const { view, saves, cleanup } = await mountPanel({
    locale: 'en',
    agents: [{ id: 'claude', name: 'Claude' }, { id: 'antigravity', name: 'Antigravity' }],
    modelCatalogs: {
      claude: [{ id: 'opus', label: 'Opus', isDefault: true, efforts: ['low', 'medium', 'high'] }],
      antigravity: [{ id: 'gemini-4-neon', label: 'Gemini 4 Neon', isDefault: true, efforts: ['high'] }],
    },
    routing: { code: { agent: 'claude' } },
  })

  await view.press({ text: 'pstack presets', type: 'Button' })
  assert.ok(view.find({ text: /Claude has no model fable/ }))
  await view.press({ text: 'Apply large', type: 'Button' })
  assert.deepEqual(saves[0], {
    code: { agent: 'claude', model: 'opus', effort: 'high' },
    judgment: { agent: 'claude', model: 'opus', effort: 'high' },
    swarm: { agent: 'claude', model: 'opus', effort: 'high' },
    reviewers: [
      { agent: 'claude', model: 'opus', effort: 'high' },
      { agent: 'antigravity', model: 'gemini-4-neon', effort: 'high' },
    ],
    judge: [
      { agent: 'claude', model: 'opus', effort: 'high' },
      { agent: 'antigravity', model: 'gemini-4-neon', effort: 'high' },
    ],
  })
  await cleanup()
})
