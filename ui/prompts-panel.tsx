import {
  atom, Badge, Button, Callout, Card, Code, Collapsible, derived, EmptyState, env, Heading, IconButton, Input, on, plugin, read, Row,
  Select, Separator, set, Spinner, Stack, Text, Textarea,
} from 'orca'
import type { Lang } from './strings'

export type PromptCategory = 'hands-off' | 'daily' | 'understand' | 'design' | 'verify' | 'custom'
export type PromptItem = {
  id: string
  category: PromptCategory
  stage?: string
  skill?: string
  title: string
  when: string
  example: string
  template: string
  builtin: boolean
  customized?: boolean
  pinned: boolean
  placeholders: string[]
}
type Targets = {
  ok: true
  workspace: { id: string | null; displayName: string; branch: string } | null
  terminals: { id: string; title: string; agent: string | null; state: string | null }[]
  chats: { id: string; title: string; agent: string | null; state: string | null }[]
  agents: { id: string; name: string }[]
}
type PromptsRes = { ok: true; path?: string; items: PromptItem[]; customCount: number; overrideCount: number; savedId?: string }
type Failure = { ok: false; code: string; message: string }

declare module 'orca' {
  interface PluginRequests {
    prompts: {
      input: {
        action: 'list' | 'save' | 'delete' | 'pin' | 'reset'
        lang?: Lang
        id?: string
        item?: { id?: string; title: string; category: PromptCategory; when: string; example: string; template: string; skill: string }
      }
      output: PromptsRes | Failure
    }
    targets: { input: undefined; output: Targets | Failure }
    dispatch: {
      input: { mode: 'fill-terminal' | 'send-terminal' | 'send-chat' | 'launch-agent' | 'copy'; targetId?: string; agent?: string; text: string }
      output: { ok: true; mode: string; detail: string; terminalId?: string | null } | Failure
    }
    'open-guide': { input: { section?: string; lang?: Lang }; output: { ok: true; url: string; reused?: boolean; navigated?: boolean } | Failure }
  }
}

const COPY = {
  zh: {
    langSwitch: 'English',
    title: 'pstack prompts',
    guideBtn: '可视化指南',
    newBtn: '新建',
    targetLabel: '投递目标',
    refresh: '刷新目标',
    noTarget: '当前无活跃终端/对话（可复制）',
    targetsFailed: '目标探测失败',
    targetsFailedHelp: '填入与发送已停用，复制仍可使用。',
    chatHint: 'Orca 原生 Chat 不支持仅填草稿，可填完直接发送或一键复制。',
    searchPlaceholder: '搜索场景、技能或关键词…',
    catLabel: '场景分类',
    allCats: '全部分类',
    cats: {
      'hands-off': '挂机与过夜 (L0-L3)',
      daily: '日常开发 (L1)',
      understand: '理解代码 (L1)',
      design: '设计与对抗 (L2)',
      verify: '验收与交付 (L2)',
      custom: '我的自定义',
    } as Record<PromptCategory, string>,
    use: '填空使用',
    collapse: '收起',
    edit: '编辑',
    pin: '置顶收藏',
    unpin: '取消置顶',
    del: '删除',
    resetOne: '恢复默认',
    resetAll: (n: number) => `恢复 ${n} 项内置默认`,
    fillTerminal: '填入输入框',
    sendTerminal: '填入并发送',
    sendChat: '发送到对话',
    launchAgent: '新开 Agent 运行',
    copy: '复制',
    example: '示例',
    promptPreview: '最终 Prompt（可直接修改）',
    save: '保存模板',
    cancel: '取消',
    editorNew: '新建自定义 Prompt',
    editorEdit: '编辑 Prompt',
    fTitle: '标题',
    fCategory: '分类',
    fSkill: '对应技能 / 标签',
    fWhen: '何时使用（1 句话）',
    fTemplate: 'Prompt 模板（用 <占位符> 标记填空位）',
    fExample: '真实示例',
    customBadge: '自定义',
    editedBadge: '已改',
    emptyTitle: '没有匹配的 Prompt',
    emptyDesc: '换个关键词、切换分类，或点击「新建」保存你自己的常用模板。',
    loading: '加载 Prompt 库…',
    retry: '重试',
    terminalPrefix: '终端',
    chatPrefix: '对话',
    launchPrefix: '新开',
  },
  en: {
    langSwitch: '中文',
    title: 'pstack prompts',
    guideBtn: 'Visual Guide',
    newBtn: 'New',
    targetLabel: 'Delivery target',
    refresh: 'Refresh targets',
    noTarget: 'No active terminal/chat (copy available)',
    targetsFailed: 'Could not load delivery targets',
    targetsFailedHelp: 'Fill and send are off. Copy still works.',
    chatHint: 'Orca native Chat has no draft-fill API; send directly after filling or copy to paste.',
    searchPlaceholder: 'Search scenario, skill, or keyword...',
    catLabel: 'Category',
    allCats: 'All categories',
    cats: {
      'hands-off': 'Hands-off & Overnight',
      daily: 'Daily Build',
      understand: 'Understand First',
      design: 'Design & Panels',
      verify: 'Verify & Ship',
      custom: 'My Custom',
    } as Record<PromptCategory, string>,
    use: 'Use / Fill',
    collapse: 'Close',
    edit: 'Edit',
    pin: 'Pin',
    unpin: 'Unpin',
    del: 'Delete',
    resetOne: 'Reset',
    resetAll: (n: number) => `Restore ${n} built-in defaults`,
    fillTerminal: 'Fill input',
    sendTerminal: 'Fill & send',
    sendChat: 'Send to chat',
    launchAgent: 'Launch agent',
    copy: 'Copy',
    example: 'Example',
    promptPreview: 'Final prompt (editable)',
    save: 'Save prompt',
    cancel: 'Cancel',
    editorNew: 'New custom prompt',
    editorEdit: 'Edit prompt',
    fTitle: 'Title',
    fCategory: 'Category',
    fSkill: 'Skill / tag',
    fWhen: 'When to use (1 line)',
    fTemplate: 'Prompt template (use <placeholder> for blanks)',
    fExample: 'Concrete example',
    customBadge: 'Custom',
    editedBadge: 'Edited',
    emptyTitle: 'No matching prompts',
    emptyDesc: 'Adjust filters or press New to save your own reusable prompt.',
    loading: 'Loading prompts...',
    retry: 'Retry',
    terminalPrefix: 'Terminal',
    chatPrefix: 'Chat',
    launchPrefix: 'New',
  },
} as const

type Draft = {
  id?: string
  title: string
  category: PromptCategory
  skill: string
  when: string
  template: string
  example: string
}

const langChoice = atom<Lang | ''>('prompts.lang', '', { persist: 'plugin' })
const lang = derived<Lang>(() => read(langChoice) || (env.locale.toLowerCase().startsWith('zh') ? 'zh' : 'en'))
const items = atom<PromptItem[] | null>(null)
const overrideCount = atom(0)
const targets = atom<Targets | Failure | null>(null)
const selectedTarget = atom('')
const search = atom('')
const category = atom<'all' | PromptCategory>('all')
const activeId = atom<string | null>(null)
const placeholderMap = atom<Record<string, Record<string, string>>>({})
const customTextMap = atom<Record<string, string>>({})
const draft = atom<Draft | null>(null)
const busy = atom('')
const notice = atom('')
const error = atom('')

let mountGen = 0

const s = () => COPY[read(lang)]

function fillTemplate(template: string, values: Record<string, string> = {}) {
  return template.replace(/<([^<>\r\n]{1,40})>/g, (full, rawKey) => {
    const val = values[rawKey.trim()]
    return val && val.trim() ? val : full
  })
}

function targetOptions(t: Targets | Failure | null) {
  const c = s()
  if (!t?.ok) return []
  const opts: { value: string; label: string }[] = []
  for (const term of t.terminals) {
    opts.push({ value: `terminal::${term.id}`, label: `${c.terminalPrefix}: ${term.title}` })
  }
  for (const chat of t.chats) {
    opts.push({ value: `chat::${chat.id}`, label: `${c.chatPrefix}: ${chat.title}` })
  }
  for (const ag of t.agents) {
    opts.push({ value: `agent::${ag.id}`, label: `${c.launchPrefix} ${ag.name}` })
  }
  return opts
}

function syncSelectedTarget(t: Targets | Failure) {
  const opts = targetOptions(t)
  const cur = read(selectedTarget)
  if (opts.length === 0) {
    set(selectedTarget, '')
    return
  }
  if (!opts.some((o) => o.value === cur)) {
    set(selectedTarget, opts[0].value)
  }
}

async function loadPrompts() {
  const gen = mountGen
  try {
    const res = await plugin.request('prompts', { action: 'list', lang: read(lang) })
    if (gen !== mountGen) return
    if (!res.ok) {
      set(error, res.message)
      return
    }
    set(items, res.items)
    set(overrideCount, res.overrideCount)
  } catch (err) {
    if (gen !== mountGen) return
    set(error, (err as Error).message)
  }
}

async function loadTargets() {
  const gen = mountGen
  let next: Targets | Failure
  try {
    next = await plugin.request('targets', undefined)
  } catch (err) {
    next = { ok: false, code: 'io_error', message: (err as Error).message }
  }
  if (gen !== mountGen) return
  set(targets, next)
  syncSelectedTarget(next)
}

async function mutatePrompt(input: Parameters<typeof plugin.request<'prompts'>>[1]) {
  if (read(busy)) return
  set(busy, input.action)
  set(error, '')
  set(notice, '')
  try {
    const res = await plugin.request('prompts', { ...input, lang: read(lang) })
    if (!res.ok) {
      set(error, res.message)
      return false
    }
    set(items, res.items)
    set(overrideCount, res.overrideCount)
    return true
  } catch (err) {
    set(error, (err as Error).message)
    return false
  } finally {
    set(busy, '')
  }
}

async function runDispatch(mode: 'fill-terminal' | 'send-terminal' | 'send-chat' | 'launch-agent' | 'copy', text: string) {
  if (read(busy)) return
  const sel = read(selectedTarget)
  const [kind, id] = sel.split('::')
  set(busy, mode)
  set(error, '')
  set(notice, '')
  try {
    const payload = mode === 'copy'
      ? { mode, text }
      : mode === 'launch-agent'
        ? { mode, agent: kind === 'agent' ? id : '', text }
        : { mode, targetId: id || '', text }
    const res = await plugin.request('dispatch', payload)
    if (!res.ok) set(error, res.message)
    else set(notice, res.detail)
  } catch (err) {
    set(error, (err as Error).message)
  } finally {
    set(busy, '')
  }
}

async function openGuide() {
  if (read(busy)) return
  set(busy, 'open-guide')
  set(error, '')
  set(notice, '')
  try {
    const res = await plugin.request('open-guide', { section: 'autonomy', lang: read(lang) })
    if (!res.ok) set(error, res.message)
  } catch (err) {
    set(error, (err as Error).message)
  } finally {
    set(busy, '')
  }
}

function assembledText(item: PromptItem) {
  const manual = read(customTextMap)[item.id]
  if (manual !== undefined) return manual
  return fillTemplate(item.template, read(placeholderMap)[item.id] || {})
}

function updatePlaceholder(item: PromptItem, key: string, value: string) {
  const prev = read(placeholderMap)
  const nextVals = { ...(prev[item.id] || {}), [key]: value }
  set(placeholderMap, { ...prev, [item.id]: nextVals })
  const nextCustom = { ...read(customTextMap) }
  delete nextCustom[item.id]
  set(customTextMap, nextCustom)
}

function startNewDraft() {
  set(draft, { title: '', category: 'custom', skill: '/poteto-mode', when: '', template: '/poteto-mode <目标>', example: '' })
}

function startEditDraft(item: PromptItem) {
  set(draft, {
    id: item.id,
    title: item.title,
    category: item.category,
    skill: item.skill || '',
    when: item.when,
    template: item.template,
    example: item.example,
  })
}

async function saveDraft() {
  const cur = read(draft)
  if (!cur) return
  const ok = await mutatePrompt({ action: 'save', item: cur })
  if (ok) {
    set(draft, null)
    set(notice, read(lang) === 'zh' ? '已保存到 prompts.json' : 'Saved to prompts.json')
  }
}

function DraftEditor({ cur }: { cur: Draft }) {
  const c = s()
  const catOptions = (Object.keys(c.cats) as PromptCategory[]).map((k) => ({ value: k, label: c.cats[k] }))
  const patch = (next: Partial<Draft>) => set(draft, { ...cur, ...next })
  return (
    <Card title={cur.id ? c.editorEdit : c.editorNew}>
      <Stack gap="xs">
        <Input label={c.fTitle} value={cur.title} onChange={(v) => patch({ title: v })} />
        <Select label={c.fCategory} value={cur.category} options={catOptions} onChange={(v) => patch({ category: v as PromptCategory })} />
        <Input label={c.fSkill} value={cur.skill} onChange={(v) => patch({ skill: v })} />
        <Input label={c.fWhen} value={cur.when} onChange={(v) => patch({ when: v })} />
        <Textarea label={c.fTemplate} rows={4} value={cur.template} onChange={(v) => patch({ template: v })} />
        <Textarea label={c.fExample} rows={2} value={cur.example} onChange={(v) => patch({ example: v })} />
        <Row gap="xs">
          <Button size="sm" variant="solid" disabled={read(busy) !== ''} onPress={() => void saveDraft()}>{c.save}</Button>
          <Button size="sm" variant="ghost" onPress={() => set(draft, null)}>{c.cancel}</Button>
        </Row>
      </Stack>
    </Card>
  )
}

function DeliveryButtons({ text }: { text: string }) {
  const c = s()
  const disabled = read(busy) !== '' || !text.trim()
  const [kind] = read(selectedTarget).split('::')
  return (
    <Row gap="xs" wrap>
      {kind === 'terminal' && (
        <Button size="sm" variant="solid" icon="terminal" disabled={disabled} onPress={() => void runDispatch('fill-terminal', text)}>
          {c.fillTerminal}
        </Button>
      )}
      {kind === 'terminal' && (
        <Button size="sm" variant="outline" icon="play" disabled={disabled} onPress={() => void runDispatch('send-terminal', text)}>
          {c.sendTerminal}
        </Button>
      )}
      {kind === 'chat' && (
        <Button size="sm" variant="solid" icon="play" disabled={disabled} onPress={() => void runDispatch('send-chat', text)}>
          {c.sendChat}
        </Button>
      )}
      {kind === 'agent' && (
        <Button size="sm" variant="solid" icon="rocket" disabled={disabled} onPress={() => void runDispatch('launch-agent', text)}>
          {c.launchAgent}
        </Button>
      )}
      <Button size="sm" variant="outline" icon="copy" disabled={disabled} onPress={() => void runDispatch('copy', text)}>
        {c.copy}
      </Button>
    </Row>
  )
}

function PromptCard({ item }: { item: PromptItem }) {
  const c = s()
  const expanded = read(activeId) === item.id
  const text = assembledText(item)
  const vals = read(placeholderMap)[item.id] || {}
  return (
    <Card>
      <Stack gap="xs">
        <Row justify="between" align="start" gap="xs">
          <Stack gap="xs">
            <Row gap="xs" align="center" wrap>
              <Text size="sm" weight="semibold">{item.pinned ? `★ ${item.title}` : item.title}</Text>
              {item.stage && <Badge tone={item.stage === 'L3' ? 'success' : 'accent'}>{item.stage}</Badge>}
              {!item.builtin && <Badge tone="accent">{c.customBadge}</Badge>}
              {item.customized && <Badge tone="warning">{c.editedBadge}</Badge>}
            </Row>
            {item.skill && <Text size="xs" muted>{item.skill}</Text>}
          </Stack>
          <Row gap="xs">
            <IconButton size="xs" variant="ghost" icon="star" label={item.pinned ? c.unpin : c.pin} onPress={() => void mutatePrompt({ action: 'pin', id: item.id })} />
            <IconButton size="xs" variant="ghost" icon="edit" label={c.edit} onPress={() => startEditDraft(item)} />
          </Row>
        </Row>

        {item.when && <Text size="xs" muted>{item.when}</Text>}

        {!expanded && (
          <Row justify="between" align="center" gap="xs" wrap>
            <Button size="xs" variant="outline" onPress={() => set(activeId, item.id)}>{c.use}</Button>
            <DeliveryButtons text={text} />
          </Row>
        )}

        {expanded && (
          <Stack gap="xs">
            {item.placeholders.map((ph) => (
              <Input
                key={ph}
                label={ph}
                placeholder={`<${ph}>`}
                value={vals[ph] || ''}
                onChange={(v) => updatePlaceholder(item, ph, v)}
              />
            ))}
            <Textarea
              label={c.promptPreview}
              rows={3}
              value={text}
              onChange={(v) => set(customTextMap, { ...read(customTextMap), [item.id]: v })}
            />
            {item.example && (
              <Collapsible title={c.example}>
                <Code block>{item.example}</Code>
              </Collapsible>
            )}
            <DeliveryButtons text={text} />
            <Row justify="between" align="center" gap="xs">
              <Button size="xs" variant="ghost" onPress={() => set(activeId, null)}>{c.collapse}</Button>
              <Row gap="xs">
                {item.customized && (
                  <Button size="xs" variant="ghost" onPress={() => void mutatePrompt({ action: 'reset', id: item.id })}>{c.resetOne}</Button>
                )}
                <Button size="xs" variant="ghost" tone="danger" onPress={() => void mutatePrompt({ action: 'delete', id: item.id })}>{c.del}</Button>
              </Row>
            </Row>
          </Stack>
        )}
      </Stack>
    </Card>
  )
}

export function setup(ctx?: { subscriptions?: { dispose(): void }[] }) {
  mountGen += 1
  set(items, null)
  set(overrideCount, 0)
  set(targets, null)
  set(selectedTarget, '')
  set(search, '')
  set(category, 'all')
  set(activeId, null)
  set(placeholderMap, {})
  set(customTextMap, {})
  set(draft, null)
  set(busy, '')
  set(notice, '')
  set(error, '')

  void loadPrompts()
  void loadTargets()

  try {
    const d1 = on('workspace.changed', () => void loadTargets())
    const d2 = on('agent.status.changed', () => void loadTargets())
    ctx?.subscriptions?.push(d1, d2)
  } catch {}
}

export default function PromptsPanel() {
  const c = s()
  const list = read(items)
  const tgt = read(targets)
  const opts = targetOptions(tgt)
  const [targetKind] = read(selectedTarget).split('::')
  const curDraft = read(draft)
  const ovCount = read(overrideCount)

  const catOptions = [
    { value: 'all', label: c.allCats },
    ...(Object.keys(c.cats) as PromptCategory[]).map((k) => ({ value: k, label: c.cats[k] })),
  ]

  const q = read(search).trim().toLowerCase()
  const activeCat = read(category)
  const filtered = (list || []).filter((item) => {
    if (activeCat !== 'all' && item.category !== activeCat) return false
    if (!q) return true
    return `${item.title} ${item.when} ${item.template} ${item.skill || ''}`.toLowerCase().includes(q)
  })

  return (
    <Stack gap="sm">
      <Row justify="between" align="center" wrap>
        <Heading level={1}>{c.title}</Heading>
        <Row gap="xs">
          <Button size="xs" variant="solid" icon="book" disabled={read(busy) !== ''} onPress={() => void openGuide()}>{c.guideBtn}</Button>
          <Button size="xs" variant="outline" icon="add" onPress={startNewDraft}>{c.newBtn}</Button>
          <Button size="xs" variant="ghost" onPress={() => { set(langChoice, read(lang) === 'zh' ? 'en' : 'zh'); void loadPrompts() }}>{c.langSwitch}</Button>
        </Row>
      </Row>

      <Card>
        <Stack gap="xs">
          {tgt?.ok === false ? (
            <Callout tone="danger" title={c.targetsFailed}>
              <Stack gap="xs">
                <Text size="xs">{tgt.message}</Text>
                <Text size="xs">{c.targetsFailedHelp}</Text>
                <Row>
                  <Button size="xs" variant="outline" icon="refresh" onPress={() => void loadTargets()}>{c.retry}</Button>
                </Row>
              </Stack>
            </Callout>
          ) : (
            <Row gap="xs" align="end" justify="between">
              {opts.length > 0 ? (
                <Select
                  label={c.targetLabel}
                  value={read(selectedTarget)}
                  options={opts}
                  onChange={(v) => set(selectedTarget, v)}
                />
              ) : (
                <Text size="xs" muted>{c.noTarget}</Text>
              )}
              <IconButton size="sm" variant="ghost" icon="refresh" label={c.refresh} onPress={() => void loadTargets()} />
            </Row>
          )}
          {targetKind === 'chat' && <Text size="xs" muted>{c.chatHint}</Text>}
        </Stack>
      </Card>

      {read(error) && <Callout tone="danger">{read(error)}</Callout>}
      {read(notice) && <Callout tone="success">{read(notice)}</Callout>}

      {curDraft && <DraftEditor cur={curDraft} />}

      <Row gap="xs">
        <Input label={c.searchPlaceholder} labelHidden type="search" placeholder={c.searchPlaceholder} value={read(search)} onChange={(v) => set(search, v)} />
        <Select label={c.catLabel} labelHidden value={activeCat} options={catOptions} onChange={(v) => set(category, v as 'all' | PromptCategory)} />
      </Row>

      <Separator />

      {!list && !read(error) && <Spinner label={c.loading} />}
      {!list && read(error) && <Button size="sm" onPress={() => void loadPrompts()}>{c.retry}</Button>}

      {list && filtered.length === 0 && (
        <EmptyState title={c.emptyTitle} description={c.emptyDesc} icon="search" />
      )}

      {list && filtered.length > 0 && (
        <Stack gap="sm">
          {filtered.map((item) => <PromptCard key={item.id} item={item} />)}
        </Stack>
      )}

      {ovCount > 0 && (
        <Row justify="end">
          <Button size="xs" variant="ghost" disabled={read(busy) !== ''} onPress={() => void mutatePrompt({ action: 'reset' })}>
            {c.resetAll(ovCount)}
          </Button>
        </Row>
      )}
    </Stack>
  )
}
