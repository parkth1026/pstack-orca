import { existsSync, readdirSync } from 'node:fs'
import { assert, mockHost, mount, test } from 'orca/testing'
import { exampleGroups, quickStartIndex } from './catalog.mjs'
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
]

const hasCallout = (view: { findAll(q: { type: string }): { props?: Record<string, unknown> }[] }, title: string | undefined) =>
  view.findAll({ type: 'Callout' }).some((node) => node.props?.title === title)

type Setup = {
  copyWorks?: boolean
  onCopy?: () => Promise<void>
  statusError?: string
  onStatus?: () => Promise<void> | undefined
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

async function mountSetup(options?: Setup) {
  const mounted = await mountPanel(options)
  await mounted.view.press({ type: 'Button', text: 'Setup' })
  return mounted
}

async function mountPanel({
  copyWorks = true,
  onCopy,
  statusError,
  onStatus,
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
  const statusFailure = { message: statusError }
  let statusRequests = 0

  const host = mockHost({
    requests: {
      'open-guide': async (input) => {
        if ('action' in input) {
          calls.push(`copy:${input.command}`)
          await onCopy?.()
          return copyWorks ? { ok: true, copied: true } : { ok: false, code: 'io_error', message: 'blocked' }
        }
        calls.push(`guide:${input.section}:${input.lang}`)
        return { ok: true, url: 'http://127.0.0.1/' }
      },
      status: async () => {
        statusRequests += 1
        await onStatus?.()
        return statusFailure.message ? { ok: false as const, code: 'io_error', message: statusFailure.message } : {
          ok: true as const,
          version: '0.7.1',
          agents,
          firstClassHosts: hostsState(hostState),
          routing: storedRouting,
          ...(currentRoutingError ? { routingError: currentRoutingError } : {}),
          legacy: { detected: currentLegacy.length > 0, paths: currentLegacy },
        }
      },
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
  return { view, saves, calls, cleanup, statusFailure, statusRequests: () => statusRequests }
}

type View = Awaited<ReturnType<typeof mountPanel>>['view']
const treeSkills = () => {
  const skills = new URL('../tree/skills/', import.meta.url)
  return readdirSync(skills).filter((name) => existsSync(new URL(name + '/SKILL.md', skills))).sort()
}
const copyLabels = /^(Copy|Copied|复制|已复制)[:：]/
const copyButtons = (view: View) => view.findAll({ type: 'IconButton', label: copyLabels })
const titles = (view: View) => copyButtons(view).map((node) => node.label!.replace(copyLabels, '').trim())
const search = (view: View, text: string, submit = false) => view.type({ type: 'Input' }, text, { replace: true, submit })
const onSetup = (view: View) => view.find({ text: '1. Install' }) !== null
const chips = (view: View) => view.findAll({ type: 'Button', text: /^(All|Tasks|Skills|Principles) \d+$/ }).map((node) => node.text)

test('a healthy install lands on Quick Start, and anything that needs attention lands on Setup', async () => {
  const healthy = await mountPanel()
  assert.equal(onSetup(healthy.view), false)
  assert.equal(copyButtons(healthy.view).length, 76)
  assert.ok(healthy.view.find({ type: 'Badge', text: 'Codex · Antigravity' }))
  await healthy.cleanup()

  for (const blocked of [{ installed: {} }, { legacyPaths: ['~/.pstack-orca'] }, { routingError: 'Unsupported routing field: worker' }, { statusError: 'config.json is unreadable' }]) {
    const { view, cleanup } = await mountPanel(blocked)
    assert.equal(copyButtons(view).length, 0, JSON.stringify(blocked))
    if (blocked.statusError) assert.ok(view.find({ text: blocked.statusError }))
    else assert.ok(onSetup(view), JSON.stringify(blocked))
    await cleanup()
  }
})

test('a view the user picked survives status refreshes', async () => {
  const { view, cleanup } = await mountPanel({ installed: {} })
  await view.press({ type: 'Button', text: 'Install detected CLIs' })
  assert.ok(onSetup(view), 'the install result stays in view')
  assert.ok(hasCallout(view, undefined))
  await view.press({ type: 'Button', text: 'Quick Start' })
  assert.equal(onSetup(view), false)
  await view.press({ type: 'Button', text: 'Setup' })
  await view.press({ type: 'Button', text: 'Manage' })
  await view.press(view.findAll({ type: 'Button', text: 'Remove' })[0])
  assert.ok(onSetup(view))
  await cleanup()
})

test('Quick Start keeps problems visible and links to Setup', async () => {
  const { view, cleanup } = await mountPanel({ routingError: 'Unsupported routing field: worker', legacyPaths: ['~/.pstack-orca'] })
  await view.press({ type: 'Button', text: 'Quick Start' })
  assert.ok(view.find({ text: 'Invalid routing config. Defaults apply for now.' }))
  assert.ok(view.find({ text: 'Old pstack version found' }))
  await view.press({ type: 'Button', text: 'Fix in Setup' })
  assert.ok(onSetup(view))
  assert.ok(hasCallout(view, 'Invalid routing config. Defaults apply for now.'))
  await cleanup()

  const failed = await mountPanel({ syncSkipped: [{ path: '~/.agents/skills/teach/SKILL.md', reason: 'existing_unmanaged_file' }], onSave: () => ({ ok: false, code: 'io_error', message: 'disk full' }), routing: { code: { agent: 'codex' } } })
  await failed.view.press({ type: 'Button', text: 'Setup' })
  await failed.view.press({ type: 'Button', text: 'Reset all' })
  await failed.view.press({ type: 'Button', text: 'Quick Start' })
  assert.ok(failed.view.find({ text: 'Something went wrong: disk full' }))
  await failed.cleanup()
})

test('a failed status read stays visible and retryable after the Visual Guide opens', async () => {
  let gate: PromiseWithResolvers<void> | undefined
  const message = 'config.json is unreadable'
  const { view, calls, statusFailure, statusRequests, cleanup } = await mountPanel({ statusError: message, onStatus: () => gate?.promise })
  const retry = () => view.find({ type: 'Button', text: 'Retry' })
  const spinner = () => view.find({ type: 'Spinner' })
  assert.ok(retry())
  await view.press({ type: 'Button', text: 'Quick Start' })
  await view.press({ type: 'Button', text: 'Guide' })
  assert.deepEqual(calls, ['guide:autonomy:en'])
  assert.ok(view.find({ text: 'Something went wrong: ' + message }))
  assert.ok(view.find({ type: 'Button', text: 'Fix in Setup' }))
  assert.equal(spinner(), null)
  await view.press({ type: 'Button', text: 'Setup' })
  assert.ok(view.find({ text: message }))
  assert.ok(retry())
  assert.equal(spinner(), null)
  assert.equal(statusRequests(), 1)

  gate = Promise.withResolvers<void>()
  const retrying = view.press(retry()!)
  await new Promise((done) => setTimeout(done, 20))
  assert.ok(spinner(), 'the spinner follows the request in flight')
  statusFailure.message = undefined
  gate.resolve()
  await retrying
  assert.equal(statusRequests(), 2)
  assert.equal(spinner(), null)
  assert.equal(view.find({ text: message }), null)
  assert.ok(onSetup(view))
  await cleanup()
})

test('Quick Start lists and copies every skill in the tree and every example in both languages and prefixes', async () => {
  const { view, calls, cleanup } = await mountPanel()
  const names = treeSkills()
  assert.equal(names.length, 62)
  assert.equal(names.filter((name) => name.startsWith('principle-')).length, 24)
  assert.equal(view.findAll({ type: 'Collapsible' }).length, 0)
  for (const lang of ['en', 'zh'] as const) {
    if (lang === 'zh') await view.press({ text: '中文', type: 'Button' })
    for (const prefix of ['/', '$'] as const) {
      await view.press({ type: 'Button', text: prefix })
      const expected = quickStartIndex('', lang, prefix).groups.flatMap((group) => group.items)
      assert.deepEqual(titles(view), expected.map((item) => item.title))
      const before = calls.length
      for (const index of expected.keys()) {
        await view.press(copyButtons(view)[index])
        assert.equal(view.findAll({ type: 'IconButton', label: /^(Copied|已复制)/ }).length, 1)
      }
      const commands = calls.slice(before).map((call) => call.replace(/^copy:/, ''))
      assert.deepEqual(commands, expected.map((item) => item.code))
      assert.deepEqual(commands.filter((c) => !c.includes(' ')).sort(), names.map((name) => prefix + name))
      const examples = commands.filter((c) => c.includes(' '))
      assert.equal(new Set(examples).size, 14)
      assert.ok(examples.every((c) => c.startsWith(prefix + 'poteto-mode ')))
      const other = prefix === '/' ? /(^|\s)\$[a-z]/ : /(^|\s)\/[a-z]/
      assert.ok(commands.every((c) => !other.test(c)))
      assert.ok(examples[0].includes(prefix + 'tdd'))
    }
    const guide = view.find({ type: 'Button', text: lang === 'zh' ? '指南' : 'Guide' })
    assert.ok(guide)
    assert.match(String(guide.props?.tooltip), lang === 'zh' ? /25 条可填空复制/ : /25 fill-and-copy templates/)
    await view.press(guide)
    assert.equal(calls.at(-1), 'guide:autonomy:' + lang)
  }
  await cleanup()
})

test('every row keeps its actions in a fixed column that cannot wrap', async () => {
  const { view, cleanup } = await mountPanel()
  type Node = { type: string, props?: Record<string, unknown>, children?: (Node | string)[] }
  const rows: Node[] = []
  const walk = (node: Node) => {
    const kids = (node.children ?? []).filter((child): child is Node => typeof child !== 'string')
    const last = kids.at(-1)
    if (last?.children?.some((child) => typeof child !== 'string' && child.type === 'IconButton')) rows.push(node)
    kids.forEach(walk)
  }
  walk(view.tree() as Node)
  assert.equal(rows.length, 76)
  for (const { props, children } of rows) {
    const [text, actions] = children as Node[]
    assert.equal(props?.direction, 'row')
    assert.equal(props?.wrap, false)
    assert.deepEqual([text.props?.grow, text.props?.minWidth], [true, 0])
    assert.ok(text.children?.every((child) => typeof child !== 'string' && child.props?.truncate === true))
    assert.deepEqual([actions.props?.shrink, actions.props?.wrap], [false, false])
    assert.deepEqual(actions.children?.map((child) => (child as Node).props?.icon), ['info', 'copy'])
  }
  await cleanup()
})

test('category chips filter the flat list and count search hits', async () => {
  const { view, cleanup } = await mountPanel()
  assert.deepEqual(chips(view), ['All 76', 'Tasks 14', 'Skills 38', 'Principles 24'])
  await view.press({ type: 'Button', text: 'Principles 24' })
  assert.equal(titles(view).length, 24)
  assert.ok(titles(view).every((title) => title.startsWith('/principle-')))
  await search(view, '修bug')
  assert.deepEqual(chips(view), ['All 2', 'Tasks 1', 'Skills 1', 'Principles 0'])
  assert.ok(view.find({ type: 'EmptyState' }))
  await view.press({ type: 'Button', text: 'Show 2 results in all categories' })
  assert.deepEqual(titles(view), ['Fix a bug (repro first)', '/tdd'])
  await search(view, 'nothing-matches-this')
  assert.ok(view.find({ type: 'EmptyState' }))
  assert.ok(view.find({ type: 'Button', text: 'Open full Visual Guide' }))
  await view.press({ type: 'Button', text: 'Clear search' })
  assert.equal(titles(view).length, 76)
  await cleanup()
})

test('spoken queries find the intended entry first', async () => {
  const { view, cleanup } = await mountPanel({ locale: 'zh' })
  const cases: [string, string][] = [
    ['修bug', '修复缺陷'], ['修 bug', '修复缺陷'], ['bug fix', '修复缺陷'], ['bug-fix', '修复缺陷'], ['慢', '性能优化'],
    ['睡觉', '过夜运行'], ['im going to bed', '过夜运行'], ["I'm going to bed", '过夜运行'], ['I’m going to bed', '过夜运行'],
    ['写文档', '/technical-writing'], ['换会话', '接手分支'], ['代码审查', '/interrogate'], ['清理工作树', '清理工作树'],
    ['new task', '只读调查'], ['新任务', '只读调查'], [' /DeSLoP ', '/deslop'], ['$principle-model-the-domain', '/principle-model-the-domain'],
    ['how', '/how'], ['trace how', '/how'], ['合并', '合并队列'],
  ]
  for (const [query, first] of cases) {
    await search(view, query)
    assert.ok(titles(view)[0]?.startsWith(first), `${query} -> ${titles(view)[0]}`)
  }
  await search(view, '不合并')
  assert.deepEqual(titles(view), ['跟进 PR（不合并）', '自动推进队列（不合并）'])
  for (const query of ['pr', 'PR', 'Pr ']) {
    await search(view, query)
    assert.deepEqual(titles(view).slice(0, 3), ['开 PR（附验证证据）', '跟进 PR（不合并）', '合并队列（独立验真后合并）'])
    assert.ok(titles(view).every((title) => !title.startsWith('/principle-')))
  }
  await search(view, '执行路径')
  assert.deepEqual(titles(view), ['/how'])
  await search(view, 'Requirements & Code')
  assert.deepEqual(titles(view), ['/in-your-own-words', '/sharpen', '/reframe', '/how', '/why', '/teach', '/bro'])
  await search(view, '委派')
  assert.deepEqual(titles(view), ['/principle-guard-the-context-window', '/principle-never-block-on-the-human'])
  await cleanup()
})

test('equally ranked results keep catalog order: tasks, then skills, then principles', async () => {
  const { view, cleanup } = await mountPanel()
  await search(view, 'autopilot')
  assert.deepEqual(titles(view), ['Autopilot a queue (no merge)', '/pstack-autopilot'])
  await cleanup()
})

test('Enter copies a single match and ignores ambiguous or empty searches', async () => {
  const { view, calls, cleanup } = await mountPanel()
  await search(view, 'pr', true)
  await search(view, '', true)
  await search(view, 'nothing-matches-this', true)
  assert.deepEqual(calls, [])
  await search(view, '/deslop', true)
  assert.deepEqual(calls, ['copy:/deslop'])
  assert.ok(view.find({ type: 'IconButton', label: 'Copied: /deslop' }))
  await search(view, 'deslo')
  assert.equal(view.find({ type: 'IconButton', label: /^Copied/ }), null)
  await cleanup()
})

test('details open the full command in place, and a failed copy opens them for manual selection', async () => {
  const { view, calls, cleanup } = await mountPanel({ installed: { codex: true }, copyWorks: false })
  const code = () => view.findAll({ type: 'CodeView' }).map((node) => {
    assert.equal(node.props?.wrap, true, 'long commands must wrap')
    return String(node.props?.code)
  })
  assert.deepEqual(code(), [])
  await view.press({ type: 'IconButton', label: 'Show full command: Add a feature' })
  assert.deepEqual(code(), ['$poteto-mode Add <feature>, verify <acceptance criteria> and preserve <existing behavior>.'])
  assert.ok(view.find({ text: /Paste it into Codex/ }))
  await view.press({ type: 'Button', text: '/' })
  assert.ok(code()[0].startsWith('/poteto-mode Add'))
  assert.ok(view.find({ text: /Paste it into Claude Code/ }))
  await view.press({ type: 'IconButton', label: 'Hide full command: Add a feature' })
  assert.deepEqual(code(), [])

  await view.press({ type: 'IconButton', label: 'Copy: /how' })
  assert.equal(calls.at(-1), 'copy:/how')
  assert.deepEqual(code(), ['/how'])
  assert.ok(view.find({ text: /copy it manually/ }))
  assert.equal(view.find({ type: 'IconButton', label: /^Copied/ }), null)
  for (const change of [() => view.press({ type: 'Button', text: '$' }), () => search(view, 'how'), () => view.press({ type: 'Button', text: '中文' })]) {
    await view.press(view.find({ type: 'IconButton', label: /^Copy: .how$/ })!)
    assert.ok(view.find({ text: /copy it manually/ }))
    await change()
    assert.equal(view.find({ text: /copy it manually|手动复制/ }), null)
  }
  await cleanup()
})

test('overlapping copies leave the latest command on the clipboard and late receipts are ignored', async () => {
  const gates: PromiseWithResolvers<void>[] = []
  const { view, calls, cleanup } = await mountPanel({ onCopy: () => {
    gates.push(Promise.withResolvers<void>())
    return gates.at(-1)!.promise
  } })
  const gate = async (count: number) => {
    for (let tries = 0; gates.length < count && tries < 200; tries++) await new Promise((done) => setTimeout(done, 5))
    assert.equal(gates.length, count)
    return gates[count - 1]
  }
  const copy = (name: string) => view.press({ type: 'IconButton', label: 'Copy: ' + name })
  const first = copy('/how')
  const running = await gate(1)
  const second = copy('/why')
  const third = copy('/teach')
  assert.ok(copyButtons(view).every((node) => !node.disabled))
  running.resolve()
  const latest = await gate(2)
  latest.resolve()
  await Promise.all([first, second, third])
  assert.deepEqual(calls, ['copy:/how', 'copy:/teach'])
  assert.deepEqual(view.findAll({ type: 'IconButton', label: /^Copied/ }).map((node) => node.label), ['Copied: /teach'])

  const late = copy('/how')
  const slow = await gate(3)
  const switched = view.press({ type: 'Button', text: '$' })
  await new Promise((done) => setTimeout(done, 20))
  assert.ok(view.find({ type: 'IconButton', label: 'Copy: $how' }))
  slow.resolve()
  await Promise.all([late, switched])
  await new Promise((done) => setTimeout(done, 20))
  assert.equal(view.find({ type: 'IconButton', label: /^Copied/ }), null)
  await cleanup()
})

test('a prefix that flips with the installed hosts drops earlier and pending copy receipts', async () => {
  const receipts = (view: View) => view.findAll({ type: 'IconButton', label: /^Copied/ }).map((node) => node.label)
  const installAntigravity = async (view: View) => {
    const press = (node: Parameters<View['press']>[0]) => Promise.race([view.press(node), new Promise((done) => setTimeout(done, 50))])
    await press({ type: 'Button', text: 'Setup' })
    await press({ type: 'Button', text: 'Manage' })
    await press(view.findAll({ type: 'Button', text: 'Install' })[0])
    await press({ type: 'Button', text: 'Quick Start' })
  }

  const done = await mountPanel({ installed: { codex: true } })
  await done.view.press({ type: 'IconButton', label: 'Copy: $how' })
  assert.deepEqual(receipts(done.view), ['Copied: $how'])
  await installAntigravity(done.view)
  assert.deepEqual(done.calls, ['copy:$how', 'sync:antigravity'])
  assert.deepEqual(receipts(done.view), [])
  assert.ok(done.view.find({ type: 'IconButton', label: 'Copy: /how' }))
  await done.view.press({ type: 'Button', text: '$' })
  assert.deepEqual(receipts(done.view), [])
  await done.cleanup()

  const gate = Promise.withResolvers<void>()
  const pending = await mountPanel({ installed: { codex: true }, copyWorks: false, onCopy: () => gate.promise })
  const copying = pending.view.press({ type: 'IconButton', label: 'Copy: $how' })
  await installAntigravity(pending.view)
  assert.ok(pending.view.find({ type: 'IconButton', label: 'Copy: /how' }), 'the prefix flips while the copy is pending')
  gate.resolve()
  await copying
  assert.deepEqual(pending.calls, ['copy:$how', 'sync:antigravity'])
  assert.equal(pending.view.findAll({ type: 'CodeView' }).length, 0, 'a late failure must not open a command that was never tried')
  await pending.cleanup()
})

test('examples keep the limits their playbooks set', () => {
  const prompt = (id: string, lang: 'zh' | 'en') => {
    const item = exampleGroups.flatMap((group) => group.items).find((entry) => entry.id === id)
    assert.ok(item, id)
    return item.prompt[lang]
  }
  const rules: [string, RegExp[], RegExp[]][] = [
    ['land-stack', [/^land the stack\./, /未参与编写的独立验证者实跑通过/, /底部连续/, /第一个不合格的就停止/], [/^land the stack\./, /did not write the code must run/, /contiguous verified run from the bottom/, /stop at the first PR/]],
    ['autopilot-stack', [/^autopilot these changes, but do not merge\./, /逐项独立验证/, /无依赖的并行/, /交给我合并/], [/^autopilot these changes, but do not merge\./, /independently/, /in parallel/, /hand them to me to merge/]],
    ['overnight', [/going to bed/, /done means/, /决策日志/, /卡住/], [/going to bed/, /Done means/, /decision log/, /stuck/]],
    ['investigate', [/^new task\./, /先不改代码/], [/^new task\./, /Do not change any code/]],
    ['refactor', [/外部行为零变化/], [/zero external behavior change/]],
    ['babysit-pr', [/^babysit this PR\./, /检查失败和评审意见/, /不要合并/], [/^babysit this PR\./, /failing checks/, /Do not merge/]],
    ['worktree-preview', [/仅列出/, /不删除任何工作树或分支/], [/Only list/, /Do not delete any worktree or branch/]],
  ]
  for (const [id, zh, en] of rules) {
    for (const rule of zh) assert.match(prompt(id, 'zh'), rule)
    for (const rule of en) assert.match(prompt(id, 'en'), rule)
  }
  const landStack = exampleGroups.flatMap((group) => group.items).find((entry) => entry.id === 'land-stack')
  assert.match(landStack!.body.en, /^Independent verifier /, 'the collapsed row truncates the end of the subtitle')
  assert.equal(/按顺序|in order/.test(prompt('autopilot-stack', 'zh') + prompt('autopilot-stack', 'en')), false)
})

test('Install groups physical directories and updates or removes only the selected host', async () => {
  const { view, calls, cleanup } = await mountSetup({ installed: { codex: true, antigravity: true, claude: true } })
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

test('Setup shows install and role steps with passthrough CLIs and bilingual toggle', async () => {
  const { view, cleanup } = await mountSetup({ locale: 'en' })
  assert.equal(view.findAll({ type: 'Tabs' }).length, 0)
  assert.ok(view.find({ text: 'pstack v0.7.1' }))
  assert.ok(view.find({ text: '1. Install' }))
  assert.ok(view.find({ text: '2. Role Overrides' }))
  assert.equal(view.find({ label: 'Single roles' }), null)
  assert.ok(view.find({ text: /Manual skills.*Bots.*pstack-autopilot.*code for writing.*judge.*one cross-vendor blind reviewer.*Arena judge.*reviewers.*full multi-model panel.*judgment.*read-only lookup/ }))
  assert.ok(view.find({ text: /OpenCode/ }))

  await view.press({ text: 'Customize', type: 'Button' })
  assert.ok(view.find({ label: 'Single roles' }))
  assert.ok(view.find({ label: 'Panel roles' }))
  assert.ok(view.find({ text: 'judge · Blind review and Arena cross-judge' }))
  for (const name of ROLE_NAMES) assert.ok(view.find({ text: name }), `missing role: ${name}`)

  await view.press({ text: '中文', type: 'Button' })
  assert.ok(view.find({ text: '1. 安装' }))
  assert.ok(view.find({ label: 'Single roles' }))
  assert.ok(view.find({ label: 'Panel roles' }))
  assert.ok(view.find({ text: 'judge · 单席盲审与 Arena 裁判' }))
  for (const name of ROLE_NAMES) assert.ok(view.find({ text: name }), `missing zh role: ${name}`)
  await view.press({ text: '收起', type: 'Button' })
  assert.equal(view.find({ label: 'Single roles' }), null)
  assert.ok(view.find({ text: /手动技能.*项目 Bot.*pstack-autopilot.*code 写.*judge.*单席跨厂商盲审.*Arena 裁判.*reviewers 全员.*多模型群审.*judgment 只读查证/ }))
  await cleanup()
})

test('supports single-role primary + ordered backup fallback editing and canonicalization', async () => {
  const { view, saves, cleanup } = await mountSetup({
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
  const { view, saves, cleanup } = await mountSetup({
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
  const broken = await mountSetup({
    locale: 'en',
    routingError: 'Unsupported routing field: worker',
  })
  assert.ok(hasCallout(broken.view, 'Invalid routing config. Defaults apply for now.'))
  await broken.view.press(broken.view.findAll({ text: 'Edit', type: 'Button' })[0])
  await broken.view.select({ label: 'CLI', type: 'Select' }, 'codex')
  assert.equal(hasCallout(broken.view, 'Invalid routing config. Defaults apply for now.'), false)
  await broken.cleanup()

  const legacy = await mountSetup({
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
  const { view, saves, cleanup } = await mountSetup({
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
  const raced = await mountSetup({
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
  const { view, saves, cleanup } = await mountSetup({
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
