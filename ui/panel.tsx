import {
  atom, Badge, Box, Button, Callout, Card, Code, CodeView, derived, EmptyState, env, Grid,
  Heading, IconButton, Input, plugin, read, Row, Select, Separator, set, Spinner, Stack, Text, update,
} from 'orca'
import { quickStartIndex } from './catalog.mjs'
import { strings } from './strings'
import type { Lang } from './strings'

export type HostId = 'claude' | 'codex' | 'antigravity'
type SingleRole = 'code' | 'judgment' | 'swarm'
type ListRole = 'reviewers' | 'judge'
type Role = SingleRole | ListRole
type Seat = { agent: string, model?: string, effort?: string }
export type Routing = Partial<Record<SingleRole, Seat | Seat[]> & Record<ListRole, Seat[]>>
type Failure = { ok: false, code: string, message: string }
type Skip = { path: string, reason: string }
type Status = {
  ok: true
  version: string
  agents: { id: string, name: string }[]
  firstClassHosts: { id: HostId, installed: boolean, skillsDir: string, agentsDir: string }[]
  routing: Routing
  routingError?: string
  legacy: { detected: boolean, paths: string[] }
}
type Model = { id: string, label: string, isDefault: boolean, efforts: string[] }
type Catalog = Model[] | 'loading' | 'failed'
type PresetTier = 'large' | 'medium' | 'small'
type PresetMap = Record<SingleRole, Seat> & Record<ListRole, Seat[]>
type ResolvedPresetSeat = { seat: Seat, skipReason: string }
type View = 'quick' | 'setup'
type Prefix = '/' | '$'
type Filter = keyof typeof strings.zh.quickFilters
type QuickItem = { id: string, code: string, title: string, body: string }

declare module 'orca' {
  interface PluginRequests {
    status: { output: Status | Failure }
    sync: { input: { hosts: HostId[] }, output: { ok: true, writtenFiles: number, skipped: Skip[] } | Failure }
    remove: { input: { hosts: HostId[] }, output: { ok: true, deletedFiles: number } | Failure }
    'save-routing': { input: { routing: Routing }, output: { ok: true, routing: Routing } | Failure }
    'cleanup-legacy': { input: { confirm: boolean }, output: { ok: true, removedPaths: string[], skipped?: Skip[] } | Failure }
    'agent-models': { input: { agent: string }, output: { ok: true, agent: string, models: Model[] } | Failure }
    'open-guide': {
      input: { section?: string, lang?: Lang } | { action: 'copy-command', command: string }
      output: { ok: true, url: string, reused?: boolean, navigated?: boolean } | { ok: true, copied: true } | Failure
    }
  }
}

const SINGLE: SingleRole[] = ['code', 'judgment', 'swarm']
const LISTS: ListRole[] = ['reviewers', 'judge']
const ALL_ROLES: Role[] = [...SINGLE, ...LISTS]
const FIRST_CLASS = ['claude', 'codex', 'antigravity']
const HOST_NAMES: Record<HostId, string> = { claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' }
const KNOWN_NAMES: Record<string, string> = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' }
const PRESET_TIERS: PresetTier[] = ['large', 'medium', 'small']
const TIER_DROP: Record<PresetTier, number> = { large: 0, medium: 1, small: 2 }
const EFFORT_SCALE = ['low', 'medium', 'high', 'xhigh'] as const
const PRESET_LARGE: PresetMap = {
  code: { agent: 'claude', model: 'opus', effort: 'xhigh' },
  judgment: { agent: 'claude', model: 'opus', effort: 'xhigh' },
  swarm: { agent: 'claude', model: 'opus', effort: 'high' },
  reviewers: [
    { agent: 'claude', model: 'fable', effort: 'high' },
    { agent: 'claude', model: 'opus', effort: 'high' },
    { agent: 'antigravity', model: 'gemini-4-neon', effort: 'xhigh' },
  ],
  judge: [
    { agent: 'claude', model: 'opus', effort: 'high' },
    { agent: 'antigravity', model: 'gemini-4-neon', effort: 'xhigh' },
  ],
}

function shiftSeat(seat: Seat, drop: number): Seat {
  if (!seat.effort || drop === 0) return seat
  const idx = EFFORT_SCALE.indexOf(seat.effort as typeof EFFORT_SCALE[number])
  return idx < 0 ? seat : { ...seat, effort: EFFORT_SCALE[Math.max(0, idx - drop)] }
}

function buildPreset(tier: PresetTier): PresetMap {
  const drop = TIER_DROP[tier]
  return {
    code: shiftSeat(PRESET_LARGE.code, drop),
    judgment: shiftSeat(PRESET_LARGE.judgment, drop),
    swarm: shiftSeat(PRESET_LARGE.swarm, drop),
    reviewers: PRESET_LARGE.reviewers.map((seat) => shiftSeat(seat, drop)),
    judge: PRESET_LARGE.judge.map((seat) => shiftSeat(seat, drop)),
  }
}

const PRESETS: Record<PresetTier, PresetMap> = {
  large: buildPreset('large'),
  medium: buildPreset('medium'),
  small: buildPreset('small'),
}

const seatsOf = (role: Role, source: Routing = read(routing)): Seat[] => {
  const value = source[role]
  return value ? (Array.isArray(value) ? value : [value]) : []
}

const PRESET_AGENTS = [...new Set(ALL_ROLES.flatMap((role) => seatsOf(role, PRESET_LARGE)).map((s) => s.agent))]

const langChoice = atom<Lang | ''>('lang', '', { persist: 'plugin' })
const view = atom<View | null>(null)
const installChoice = atom<boolean | null>(null)
const rolesOpen = atom(false)
const status = atom<Status | null>(null)
const statusLoading = atom(false)
const statusError = atom('')
const routing = atom<Routing>({})
const editing = atom<Role | ''>('')
const catalogs = atom<Record<string, Catalog>>({})
const saveState = atom<'' | 'saving' | 'saved'>('')
const previewPreset = atom(false)
const presetTier = atom<PresetTier>('large')
const busy = atom('')
const error = atom('')
const notice = atom('')
const skipped = atom<Skip[]>([])

const lang = derived<Lang>(() => read(langChoice) || (env.locale.toLowerCase().startsWith('zh') ? 'zh' : 'en'))
const t = () => strings[read(lang)]
const failures = () => [...new Set([read(statusError), read(error)])].filter(Boolean)
const changedCount = derived(() => Object.keys(read(routing)).length)

const needsSetup = (data: Status) => data.legacy.detected || Boolean(data.routingError) || !data.firstClassHosts.some((h) => h.installed)
const isListRole = (role: Role): role is ListRole => role === 'reviewers' || role === 'judge'
const joinList = (items: string[]) => items.join(read(lang) === 'zh' ? '、' : ', ')
const agentName = (id: string) => read(status)?.agents.find((a) => a.id === id)?.name ?? KNOWN_NAMES[id] ?? id
const isInstalled = (id: string) => read(status)?.agents.some((a) => a.id === id) ?? true
const modelsOf = (agent: string) => {
  const catalog = read(catalogs)[agent]
  return Array.isArray(catalog) ? catalog : null
}
const modelLabel = (seat: Seat) => modelsOf(seat.agent)?.find((m) => m.id === seat.model)?.label ?? seat.model

let confirmedRouting: Routing = {}
let opened = false
let mountGen = 0
let saveSeq = 0
let saveEpoch = 0
let saves: Promise<void> = Promise.resolve()
let statusInFlight: Promise<void> | null = null

async function loadStatus() {
  if (statusInFlight) return statusInFlight
  const gen = mountGen
  const seq = saveSeq
  const epoch = saveEpoch
  const job = (async () => {
    try {
      const res = await plugin.request('status')
      if (gen !== mountGen) return
      if (!res.ok) return set(statusError, res.message)
      set(statusError, '')
      dropReceiptsOnPrefixChange(() => set(status, res))
      if (saveSeq === seq || saveEpoch !== epoch) {
        confirmedRouting = res.routing
        set(routing, res.routing)
      }
      if (!opened) {
        opened = true
        update(view, (chosen) => chosen ?? (needsSetup(res) ? 'setup' : 'quick'))
        set(rolesOpen, Object.keys(res.routing).length > 0 || Boolean(res.routingError))
      }
      for (const role of ALL_ROLES) for (const seat of seatsOf(role, res.routing)) if (seat.model) void loadModels(seat.agent)
    } catch (err) {
      if (gen === mountGen) set(statusError, (err as Error).message)
    }
  })()
  statusInFlight = job
  set(statusLoading, true)
  try {
    await job
  } finally {
    if (statusInFlight === job) {
      statusInFlight = null
      set(statusLoading, false)
    }
  }
}

function retryStatus() {
  set(error, '')
  return loadStatus()
}

async function loadModels(agent: string) {
  const gen = mountGen
  if (!isInstalled(agent) || Array.isArray(read(catalogs)[agent]) || read(catalogs)[agent] === 'loading') return
  update(catalogs, (all): Record<string, Catalog> => ({ ...all, [agent]: 'loading' }))
  let next: Catalog = 'failed'
  try {
    const res = await plugin.request('agent-models', { agent }, { timeoutMs: 60000 })
    if (res.ok) next = res.models
  } catch {}
  if (gen !== mountGen) return
  update(catalogs, (all) => ({ ...all, [agent]: next }))
}

function save(mutate: (base: Routing) => Routing) {
  const current = read(routing)
  const optimistic = mutate(current)
  if (optimistic === current) return saves
  const gen = mountGen
  const epoch = saveEpoch
  const seq = ++saveSeq
  set(routing, optimistic)
  set(saveState, 'saving')
  set(notice, '')
  saves = saves.then(async () => {
    if (gen !== mountGen || epoch !== saveEpoch) return
    const next = mutate(confirmedRouting)
    if (next === confirmedRouting) {
      if (seq === saveSeq) set(saveState, '')
      return
    }
    try {
      const res = await plugin.request('save-routing', { routing: next })
      if (gen !== mountGen || epoch !== saveEpoch) return
      if (!res.ok) throw new Error(res.message)
      confirmedRouting = res.routing
      if (seq === saveSeq) {
        set(routing, res.routing)
        set(saveState, 'saved')
        set(error, '')
      }
      const cur = read(status)
      if (cur?.routingError) set(status, { ...cur, routing: res.routing, routingError: undefined })
    } catch (err) {
      if (gen !== mountGen) return
      saveEpoch += 1
      set(error, (err as Error).message)
      set(saveState, '')
      set(routing, confirmedRouting)
      await loadStatus()
    }
  })
  return saves
}

function withSeats(base: Routing, role: Role, seats: Seat[]): Routing {
  const next = { ...base }
  if (seats.length === 0) delete next[role]
  else if (isListRole(role)) next[role] = seats
  else next[role] = seats.length === 1 ? seats[0] : seats
  return next
}

const saveSeats = (role: Role, seats: Seat[]) => save((base) => withSeats(base, role, seats))

function replaceSeat(role: Role, index: number, seat: Seat) {
  void loadModels(seat.agent)
  return save((base) => {
    const seats = [...seatsOf(role, base)]
    seats[index] = seat
    return withSeats(base, role, seats)
  })
}

function moveSeatUp(role: Role, index: number) {
  return save((base) => {
    const cur = seatsOf(role, base)
    if (index <= 0 || index >= cur.length) return base
    return withSeats(base, role, [...cur.slice(0, index - 1), cur[index], cur[index - 1], ...cur.slice(index + 1)])
  })
}

function removeSeat(role: Role, index: number) {
  return save((base) => {
    const cur = seatsOf(role, base)
    if (index < 0 || index >= cur.length) return base
    return withSeats(base, role, cur.filter((_, i) => i !== index))
  })
}

function toggleEdit(role: Role) {
  const open = read(editing) !== role
  set(editing, open ? role : '')
  if (open) for (const seat of seatsOf(role)) void loadModels(seat.agent)
}

function customize(role: ListRole) {
  const first = FIRST_CLASS.find(isInstalled) ?? read(status)?.agents[0]?.id ?? 'claude'
  void loadModels(first)
  return saveSeats(role, [{ agent: first }])
}

function addSeat(role: Role) {
  const curSeats = seatsOf(role)
  const agents = read(status)?.agents.map((a) => a.id) ?? FIRST_CLASS
  const agent = agents.find((id) => !curSeats.some((s) => s.agent === id)) ?? curSeats[0]?.agent ?? 'claude'
  void loadModels(agent)
  return save((base) => withSeats(base, role, [...seatsOf(role, base), { agent }]))
}

function resolvePresetSeat(seat: Seat): ResolvedPresetSeat {
  const s = t()
  if (!isInstalled(seat.agent)) return { seat, skipReason: s.presetSkip }
  const models = modelsOf(seat.agent)
  if (models === null || !seat.model) return { seat, skipReason: '' }
  const model = models.find((m) => m.id === seat.model)
  if (!model) return { seat, skipReason: s.modelGone(agentName(seat.agent), seat.model) }
  if (!seat.effort || model.efforts.includes(seat.effort)) return { seat, skipReason: '' }
  const targetIdx = EFFORT_SCALE.indexOf(seat.effort as typeof EFFORT_SCALE[number])
  const clamped = targetIdx >= 0
    ? [...EFFORT_SCALE.slice(0, targetIdx + 1)].reverse().find((e) => model.efforts.includes(e))
    : undefined
  return {
    seat: clamped ? { agent: seat.agent, model: seat.model, effort: clamped } : { agent: seat.agent, model: seat.model },
    skipReason: '',
  }
}

function evaluatePreset(tier: PresetTier) {
  const preset = PRESETS[tier]
  const rows = {} as Record<Role, ResolvedPresetSeat[]>
  const routingOut: Routing = {}
  let skippedAny = false
  for (const role of SINGLE) {
    const resolved = resolvePresetSeat(preset[role])
    rows[role] = [resolved]
    if (resolved.skipReason) skippedAny = true
    else routingOut[role] = resolved.seat
  }
  for (const role of LISTS) {
    const resolved = preset[role].map(resolvePresetSeat)
    rows[role] = resolved
    const valid = resolved.filter((r) => !r.skipReason).map((r) => r.seat)
    if (valid.length < resolved.length) skippedAny = true
    if (valid.length > 0) routingOut[role] = valid
  }
  const missingAgents = PRESET_AGENTS.filter((id) => !isInstalled(id))
  return { rows, routingOut, missingAgents, skippedAny, empty: Object.keys(routingOut).length === 0 }
}

function openPreset() {
  set(presetTier, 'large')
  set(previewPreset, true)
  for (const agent of PRESET_AGENTS) void loadModels(agent)
}

async function applyPreset() {
  const tier = read(presetTier)
  const { routingOut, missingAgents, skippedAny } = evaluatePreset(tier)
  set(previewPreset, false)
  await save(() => routingOut)
  if (read(error)) return
  if (missingAgents.length) set(notice, t().presetSkipped(tier, joinList(missingAgents.map(agentName))))
  else if (skippedAny) set(notice, t().presetPartial(tier))
}

async function run(key: string, action: () => Promise<string>) {
  if (read(busy)) return
  const gen = mountGen
  set(busy, key)
  set(error, '')
  set(notice, '')
  set(skipped, [])
  try {
    const message = await action()
    if (gen !== mountGen) return
    await loadStatus()
    if (gen === mountGen) set(notice, message)
  } catch (err) {
    if (gen === mountGen) set(error, (err as Error).message)
  } finally {
    if (gen === mountGen) set(busy, '')
  }
}

const installHosts = (ids: HostId[]) => run(ids.length > 1 ? 'install:batch' : `install:${ids[0]}`, async () => {
  const res = await plugin.request('sync', { hosts: ids })
  if (!res.ok) throw new Error(res.message)
  set(skipped, res.skipped)
  return t().synced(joinList(ids.map((id) => HOST_NAMES[id])), res.writtenFiles)
})

const removeHost = (id: HostId) => run(`remove:${id}`, async () => {
  const res = await plugin.request('remove', { hosts: [id] })
  if (!res.ok) throw new Error(res.message)
  return t().removed(HOST_NAMES[id], res.deletedFiles)
})

const cleanup = () => run('cleanup', async () => {
  const res = await plugin.request('cleanup-legacy', { confirm: true })
  if (!res.ok) throw new Error(res.message)
  if (res.skipped?.length) set(skipped, res.skipped)
  return t().cleaned(res.removedPaths.length)
})

function seatProblem(seat: Seat) {
  if (!isInstalled(seat.agent)) return t().notInstalled(agentName(seat.agent))
  const models = modelsOf(seat.agent)
  if (seat.model && models && !models.some((m) => m.id === seat.model)) return t().modelGone(agentName(seat.agent), seat.model)
  return ''
}

function seatSummary(seat: Seat) {
  return [agentName(seat.agent), seat.model ? modelLabel(seat) : t().orcaDefault, seat.effort].filter(Boolean).join(' · ')
}

function SeatFields({ role, index, seat, allowDefault = false }: { role: Role, index: number, seat?: Seat, allowDefault?: boolean }) {
  const s = t()
  const agents = read(status)?.agents ?? []
  const agentOptions = agents.map((a) => ({ value: a.id, label: a.name }))
  if (seat && !isInstalled(seat.agent)) agentOptions.unshift({ value: seat.agent, label: s.notInstalled(agentName(seat.agent)) })
  if (allowDefault) agentOptions.unshift({ value: 'default', label: s.followLead })

  const catalog = seat ? read(catalogs)[seat.agent] : undefined
  const models = Array.isArray(catalog) ? catalog : []
  const current = models.find((m) => m.id === seat?.model)
  const orcaModel = models.find((m) => m.isDefault)
  const modelOptions = [
    { value: 'default', label: orcaModel ? s.orcaDefaultNow(orcaModel.label) : s.orcaDefault },
    ...models.map((m) => ({ value: m.id, label: m.label })),
  ]
  if (seat?.model && !current) modelOptions.push({ value: seat.model, label: seat.model })
  const baseEfforts = current?.efforts ?? (seat?.effort ? [seat.effort] : [])
  const efforts = seat?.effort && !baseEfforts.includes(seat.effort) ? [...baseEfforts, seat.effort] : baseEfforts
  const effortOptions = [{ value: 'default', label: s.orcaDefault }, ...efforts.map((value) => ({ value, label: value }))]
  const currentAgent = seat?.agent ?? 'default'
  const currentModel = seat?.model ?? 'default'
  const currentEffort = seat?.effort ?? 'default'

  return (
    <Stack gap="xs">
      <Grid minItemWidth="sm" gap="sm">
        <Select
          label={s.cli}
          value={currentAgent}
          options={agentOptions}
          onChange={(agent) => {
            if (agent === currentAgent) return
            void (agent === 'default' ? saveSeats(role, []) : replaceSeat(role, index, { agent }))
          }}
        />
        {seat && (models.length > 0 || seat.model) && (
          <Select
            label={s.model}
            value={currentModel}
            options={modelOptions}
            onChange={(id) => {
              if (id === currentModel) return
              void replaceSeat(role, index, id === 'default' ? { agent: seat.agent } : { agent: seat.agent, model: id })
            }}
          />
        )}
        {seat?.model && efforts.length > 0 && (
          <Select
            label={s.effort}
            value={currentEffort}
            options={effortOptions}
            onChange={(effort) => {
              if (effort === currentEffort) return
              void replaceSeat(
                role,
                index,
                effort === 'default' ? { agent: seat.agent, model: seat.model } : { agent: seat.agent, model: seat.model, effort }
              )
            }}
          />
        )}
      </Grid>
      {catalog === 'loading' && <Spinner label={s.loadingModels} />}
      {catalog === 'failed' && <Text size="sm" muted>{s.noModels}</Text>}
      {Array.isArray(catalog) && catalog.length === 0 && <Text size="sm" muted>{s.noModelChoice}</Text>}
    </Stack>
  )
}

function SeatBox({ role, index, seat, label, reorderable }: { role: Role, index: number, seat: Seat, label: string, reorderable: boolean }) {
  const s = t()
  return (
    <Box direction="column" gap="xs" align="stretch" padding="sm" border radius="md">
      <Row justify="between">
        <Text size="sm" muted>{label}</Text>
        <Row gap="none">
          {reorderable && index > 0 && (
            <IconButton icon="collapse" label={s.moveUp} size="sm" variant="ghost" onPress={() => moveSeatUp(role, index)} />
          )}
          <IconButton icon="close" label={s.remove} size="sm" variant="ghost" onPress={() => removeSeat(role, index)} />
        </Row>
      </Row>
      <SeatFields role={role} index={index} seat={seat} />
    </Box>
  )
}

function RoleEditor({ role }: { role: Role }) {
  const s = t()
  const seats = seatsOf(role)
  const list = isListRole(role)
  if (list && seats.length === 0) {
    return <Row><Button size="sm" variant="outline" onPress={() => customize(role)}>{s.customize}</Button></Row>
  }
  const inlineSingle = !list && seats.length <= 1
  return (
    <Stack gap="sm">
      {inlineSingle
        ? <SeatFields role={role} index={0} seat={seats[0]} allowDefault />
        : seats.map((seat, index) => (
          <SeatBox
            key={index}
            role={role}
            index={index}
            seat={seat}
            label={list ? s.entry(index + 1) : index === 0 ? s.primarySeat : s.backupSeat(index)}
            reorderable={!list || role === 'judge'}
          />
        ))}
      {seats.length > 0 && (
        <Row gap="xs" wrap>
          <Button size="sm" variant="outline" icon="add" onPress={() => addSeat(role)}>{list ? s.add : s.addBackup}</Button>
          <Button size="sm" variant="outline" onPress={() => saveSeats(role, [])}>{s.reset}</Button>
        </Row>
      )}
    </Stack>
  )
}

function defaultLine(role: Role) {
  const s = t()
  if (role === 'judge') return s.roles.judge.auto
  if (role !== 'reviewers') return s.defaultSingle
  const names = FIRST_CLASS.filter(isInstalled).map(agentName)
  return names.length ? s.defaultReviewers(joinList(names)) : s.defaultReviewersNone
}

function RoleRow({ role }: { role: Role }) {
  const s = t()
  const copy = s.roles[role]
  const seats = seatsOf(role)
  const open = read(editing) === role
  const list = isListRole(role)
  const problems = [...new Set(seats.map(seatProblem).filter(Boolean))]
  const fallbackNote = list ? s.fallbackList : seats.length > 1 ? s.fallbackChain : s.fallbackSingle
  const formatLine = (seat: Seat, index: number) => {
    const summary = seatSummary(seat)
    if (seats.length <= 1) return summary
    if (list) return `${index + 1}. ${summary}`
    const sep = read(lang) === 'zh' ? '：' : ': '
    return `${index === 0 ? s.primaryShort : s.backupShort(index)}${sep}${summary}`
  }
  return (
    <Stack gap="sm">
      <Row justify="between" align="start" gap="sm">
        <Box grow minWidth={0}>
          <Stack gap="xs">
            <Row gap="xs" wrap>
              <Text weight="medium">{copy.name}</Text>
              {seats.length > 0 && <Badge tone="accent">{s.changed}</Badge>}
            </Row>
            <Text size="xs" muted>{copy.hint}</Text>
            {!open && seats.length === 0 && <Text size="sm" muted>{defaultLine(role)}</Text>}
            {!open && seats.map((seat, i) => <Text key={i} size="sm">{formatLine(seat, i)}</Text>)}
          </Stack>
        </Box>
        <Button size="sm" variant="ghost" onPress={() => toggleEdit(role)}>{open ? s.done : s.edit}</Button>
      </Row>
      {open && <RoleEditor role={role} />}
      {problems.length > 0 && (
        <Callout tone="warning" title={problems.join(read(lang) === 'zh' ? '，' : ', ')}>{fallbackNote}</Callout>
      )}
    </Stack>
  )
}

function RoleGroup({ title, description, roles }: { title: string, description?: string, roles: Role[] }) {
  return (
    <Card title={title} description={description}>
      <Stack gap="sm">
        {roles.map((role, i) => (
          <Stack key={role} gap="sm">
            {i > 0 && <Separator />}
            <RoleRow role={role} />
          </Stack>
        ))}
      </Stack>
    </Card>
  )
}

function StepHeader({ title, optional, action, onPress }: { title: string, optional?: boolean, action?: string, onPress?: () => void }) {
  return (
    <Row justify="between" gap="sm">
      <Row gap="xs">
        <Heading level={2}>{title}</Heading>
        {optional && <Badge>{t().optional}</Badge>}
      </Row>
      {action && <Button size="sm" variant="ghost" onPress={onPress}>{action}</Button>}
    </Row>
  )
}

function HostRow({ host, blocked }: { host: Status['firstClassHosts'][number], blocked: boolean }) {
  const s = t()
  const disabled = blocked || read(busy) !== ''
  return (
    <Row justify="between" gap="sm">
      <Box grow minWidth={0}>
        <Row gap="xs" wrap>
          <Text weight="medium">{HOST_NAMES[host.id]}</Text>
          {host.installed ? <Badge tone="success">{s.installed}</Badge> : <Badge>{s.notYet}</Badge>}
        </Row>
        <Text size="xs" muted>{isInstalled(host.id) ? s.detected : s.notDetected}</Text>
      </Box>
      <Row gap="xs">
        <Button size="sm" variant="outline" disabled={disabled} onPress={() => installHosts([host.id])}>
          {host.installed ? s.update : s.install}
        </Button>
        {host.installed && (
          <Button size="sm" variant="ghost" disabled={disabled} onPress={() => removeHost(host.id)}>{s.uninstall}</Button>
        )}
      </Row>
    </Row>
  )
}

function InstallStep({ data }: { data: Status }) {
  const s = t()
  const hosts = data.firstClassHosts
  const host = (id: HostId) => hosts.find((h) => h.id === id)!
  const installed = hosts.filter((h) => h.installed)
  const waiting = hosts.filter((h) => !h.installed && isInstalled(h.id))
  const otherDetected = data.agents.filter((a) => !FIRST_CLASS.includes(a.id))
  const blocked = data.legacy.detected
  const open = read(installChoice) ?? (installed.length === 0 || blocked)
  const batch = open
    ? (waiting.length > 0 ? hosts.filter((h) => isInstalled(h.id)) : hosts.some((h) => isInstalled(h.id)) ? installed : [])
    : []
  const installing = open && read(busy).startsWith('install:')
  return (
    <Stack gap="sm">
      <StepHeader title={`1. ${s.stepInstall}`} action={installed.length > 0 ? (open ? s.done : s.manage) : undefined} onPress={() => set(installChoice, !open)} />
      {!open && (
        <Stack gap="xs">
          <Row gap="xs" wrap>{installed.map((h) => <Badge key={h.id} tone="success">{HOST_NAMES[h.id]}</Badge>)}</Row>
          {waiting.length > 0 && <Text size="sm" muted>{s.waiting(joinList(waiting.map((h) => HOST_NAMES[h.id])))}</Text>}
          {otherDetected.length > 0 && <Text size="xs" muted>{s.otherCliSummary(joinList(otherDetected.map((a) => a.name)))}</Text>}
        </Stack>
      )}
      {open && (
        <Stack gap="sm">
          <Text size="sm" muted>{s.installIntro}</Text>
          {batch.length > 0 && (
            <Row>
              <Button size="sm" variant="solid" disabled={blocked || read(busy) !== ''} onPress={() => installHosts(batch.map((h) => h.id))}>
                {waiting.length > 0 ? s.installDetected : s.updateAll}
              </Button>
            </Row>
          )}
          {installing && <Spinner label={s.syncing} />}
          <Card title={s.sharedTitle} description={s.sharedBody}>
            <Stack gap="sm">
              <Row><Code>{host('codex').skillsDir}</Code></Row>
              <HostRow host={host('codex')} blocked={blocked} />
              <Separator />
              <HostRow host={host('antigravity')} blocked={blocked} />
            </Stack>
          </Card>
          <Card title={s.claudeTitle} description={s.claudeBody}>
            <Stack gap="sm">
              <Row><Code>{host('claude').skillsDir}</Code></Row>
              <HostRow host={host('claude')} blocked={blocked} />
            </Stack>
          </Card>
          {otherDetected.length > 0 && (
            <Card title={s.otherCliTitle} description={s.otherCliBody}>
              <Row gap="xs" wrap>
                {otherDetected.map((a) => <Badge key={a.id} tone="accent">{a.name}</Badge>)}
              </Row>
            </Card>
          )}
        </Stack>
      )}
    </Stack>
  )
}

function PresetPreview({ data }: { data: Status }) {
  const s = t()
  const tier = read(presetTier)
  const count = read(changedCount)
  const { rows, missingAgents, empty } = evaluatePreset(tier)
  const emptyMessage = missingAgents.length > 0 ? s.presetNone(joinList(missingAgents.map(agentName))) : s.presetNoSeats
  return (
    <Card title={s.presetTitle} description={s.presetBody}>
      <Stack gap="sm">
        <Row gap="xs" wrap>
          {PRESET_TIERS.map((name) => (
            <Button
              key={name}
              size="sm"
              variant={tier === name ? 'solid' : 'outline'}
              onPress={() => set(presetTier, name)}
            >
              {name}
            </Button>
          ))}
        </Row>
        <Text size="xs" muted>{s.presetTierDesc[tier]}</Text>
        <Separator />
        {ALL_ROLES.map((role) => (
          <Stack key={role} gap="xs">
            <Text size="xs" muted>{s.roles[role].name}</Text>
            {rows[role].map(({ seat, skipReason }, i) => (
              <Row key={i} gap="xs" wrap>
                <Text size="sm" muted={Boolean(skipReason)}>{seatSummary(seat)}</Text>
                {skipReason && <Badge tone="warning">{skipReason}</Badge>}
              </Row>
            ))}
          </Stack>
        ))}
        {empty
          ? <Callout tone="warning">{emptyMessage}</Callout>
          : (count > 0 || data.routingError) && <Text size="sm" tone="warning">{s.presetReplaces(count)}</Text>}
        <Row gap="xs">
          <Button size="sm" variant="solid" disabled={empty} onPress={applyPreset}>{s.presetApply(tier)}</Button>
          <Button size="sm" variant="ghost" onPress={() => set(previewPreset, false)}>{s.cancel}</Button>
        </Row>
      </Stack>
    </Card>
  )
}

function RolesStep({ data }: { data: Status }) {
  const s = t()
  const count = read(changedCount)
  const open = read(rolesOpen)
  const ready = data.firstClassHosts.some((h) => h.installed)
  const state = read(saveState)
  return (
    <Stack gap="sm">
      <StepHeader title="2. Role Overrides" optional action={open ? s.collapse : s.customizeRoles} onPress={() => set(rolesOpen, !open)} />
      {state && <Text size="sm" muted>{state === 'saving' ? s.saving : s.saved}</Text>}
      <Text size="sm" muted>{count > 0 ? s.rolesCount(count) : s.rolesDefault}</Text>
      <Text size="sm" muted>{s.sharedRouting}</Text>
      {open && (
        <Stack gap="md">
          {!ready && <Text size="sm" tone="warning">{s.rolesNeedInstall}</Text>}
          <RoleGroup title="Single roles" description={s.singleGroupDesc} roles={SINGLE} />
          <RoleGroup title="Panel roles" description={s.panelGroupDesc} roles={LISTS} />
          {read(previewPreset) ? <PresetPreview data={data} /> : (
            <Row gap="xs" wrap>
              <Button size="sm" variant="outline" onPress={openPreset}>{s.preset}</Button>
              {count > 0 && <Button size="sm" variant="ghost" onPress={() => save(() => ({}))}>{s.resetAll}</Button>}
            </Row>
          )}
        </Stack>
      )}
    </Stack>
  )
}

const quickQuery = atom('')
const quickFilter = atom<Filter>('all')
const prefixChoice = atom<Prefix | null>(null)
const detailId = atom('')
const copyResult = atom<{ id: string, code: string, ok: boolean } | null>(null)

const prefix = derived<Prefix>(() => {
  const installed = read(status)?.firstClassHosts.filter((h) => h.installed) ?? []
  return read(prefixChoice) ?? (installed.length === 1 && installed[0].id === 'codex' ? '$' : '/')
})

let copySeq = 0
let feedbackEpoch = 0
let copies: Promise<void> = Promise.resolve()

function clearCopyFeedback() {
  feedbackEpoch += 1
  set(copyResult, null)
}

function dropReceiptsOnPrefixChange(change: () => void) {
  const before = read(prefix)
  change()
  if (read(prefix) !== before) clearCopyFeedback()
}

function copyItem({ id, code }: QuickItem) {
  clearCopyFeedback()
  const seq = ++copySeq
  const epoch = feedbackEpoch
  copies = copies.then(async () => {
    if (seq !== copySeq) return
    const res = await plugin.request('open-guide', { action: 'copy-command', command: code }).catch(() => null)
    if (epoch !== feedbackEpoch) return
    const ok = Boolean(res?.ok && 'copied' in res && res.copied)
    set(copyResult, { id, code, ok })
    if (!ok) set(detailId, id)
  })
  return copies
}

function QuickRow({ item }: { item: QuickItem }) {
  const s = t()
  const result = read(copyResult)
  const outcome = result?.id === item.id && result.code === item.code ? (result.ok ? 'copied' : 'failed') : ''
  const open = read(detailId) === item.id
  return (
    <Stack gap="xs">
      <Box direction="row" align="center" gap="xs" wrap={false}>
        <Box grow minWidth={0}>
          <Text weight="medium" truncate>{item.title}</Text>
          <Text size="xs" muted truncate={!open}>{item.body}</Text>
        </Box>
        <Box direction="row" shrink={false} gap="xs" wrap={false}>
          <IconButton icon={open ? 'collapse' : 'info'} label={open ? s.hideDetails(item.title) : s.details(item.title)}
            onPress={() => set(detailId, open ? '' : item.id)} />
          <IconButton icon={outcome === 'copied' ? 'check' : 'copy'} label={outcome === 'copied' ? s.copied(item.title) : s.copy(item.title)}
            onPress={() => copyItem(item)} />
        </Box>
      </Box>
      {open && (
        <Stack gap="xs">
          {outcome === 'failed' && <Text size="sm" tone="danger">{s.copyFailed}</Text>}
          <CodeView code={item.code} wrap />
          <Text size="xs" muted>{s.quickUse[read(prefix)]}</Text>
        </Stack>
      )}
    </Stack>
  )
}

async function openVisualGuide() {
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

function QuickStart() {
  const s = t()
  const query = read(quickQuery)
  const filter = read(quickFilter)
  const { groups, counts, searching } = quickStartIndex(query, read(lang), read(prefix), filter)
  const search = (value: string) => {
    set(quickQuery, value)
    clearCopyFeedback()
  }
  const submit = (value: string) => {
    const { groups: found, searching: typed } = quickStartIndex(value, read(lang), read(prefix), filter)
    const items = found.flatMap((group) => group.items)
    if (typed && items.length === 1) return copyItem(items[0])
  }
  return (
    <Stack gap="sm">
      <Box direction="row" align="center" gap="xs" wrap={false}>
        <Box grow minWidth={0}>
          <Input type="search" label={s.quickSearch} placeholder={s.quickSearch} labelHidden value={query} onChange={search} onSubmit={submit} />
        </Box>
        <Box direction="row" shrink={false} gap="xs" wrap={false}>
          {(['/', '$'] as const).map((choice) => (
            <Button key={choice} variant={read(prefix) === choice ? 'solid' : 'ghost'} tooltip={s.quickPrefix[choice]}
              onPress={() => dropReceiptsOnPrefixChange(() => set(prefixChoice, choice))}
            >
              {choice}
            </Button>
          ))}
        </Box>
      </Box>
      <Box direction="row" gap="xs" wrap={false} scroll="x">
        {(Object.keys(s.quickFilters) as Filter[]).map((id) => (
          <Button key={id} size="xs" variant={filter === id ? 'solid' : 'outline'} onPress={() => set(quickFilter, id)}>
            {`${s.quickFilters[id]} ${counts[id]}`}
          </Button>
        ))}
      </Box>
      {!groups.length && (
        <EmptyState title={s.quickEmpty} icon="search">
          {counts.all > 0 && <Button onPress={() => set(quickFilter, 'all')}>{s.quickShowAll(counts.all)}</Button>}
          <Button onPress={() => search('')}>{s.quickClear}</Button>
          <Button icon="book" disabled={read(busy) !== ''} onPress={openVisualGuide}>{s.openGuide}</Button>
        </EmptyState>
      )}
      {groups.map((group) => (
        <Stack key={group.id} gap="sm">
          {!searching && <Heading level={3}>{group.title}</Heading>}
          {group.items.map((item) => <QuickRow key={item.id} item={item} />)}
        </Stack>
      ))}
    </Stack>
  )
}

function SetupView({ data }: { data: Status | null }) {
  const s = t()
  const message = read(notice)
  const kept = read(skipped)
  const failed = failures()
  return (
    <Stack gap="md">
      {failed.length > 0 && (
        <Callout tone="danger" title={s.failed}>
          <Stack gap="sm">
            {failed.map((failure) => <Text key={failure} size="sm">{failure}</Text>)}
            <Row><Button size="sm" variant="outline" icon="refresh" onPress={retryStatus}>{s.retry}</Button></Row>
          </Stack>
        </Callout>
      )}
      {data?.legacy.detected && (
        <Callout tone="warning" title={s.legacyTitle}>
          <Stack gap="sm">
            <Text size="sm">{s.legacyBody}</Text>
            {data.legacy.paths.map((path) => <Code key={path}>{path}</Code>)}
            <Row><Button size="sm" tone="danger" disabled={read(busy) !== ''} onPress={cleanup}>{s.cleanup}</Button></Row>
          </Stack>
        </Callout>
      )}
      {data?.routingError && (
        <Callout tone="warning" title={s.routingErrorTitle}>
          <Stack gap="xs">
            <Code>{data.routingError}</Code>
            <Text size="sm">{s.routingErrorHint}</Text>
          </Stack>
        </Callout>
      )}
      {message && <Callout tone="success">{message}</Callout>}
      {kept.length > 0 && (
        <Callout tone="warning" title={s.skipped(kept.length)}>
          <Stack gap="xs">
            <Text size="sm">{s.skippedBody}</Text>
            {kept.slice(0, 20).map((item) => <Code key={item.path}>{item.path}</Code>)}
          </Stack>
        </Callout>
      )}
      {data && <InstallStep data={data} />}
      {data && <Separator />}
      {data && <RolesStep data={data} />}
    </Stack>
  )
}

function Alerts({ data }: { data: Status | null }) {
  const s = t()
  const failed = failures()
  const kept = read(skipped).length
  const issues = [
    ...failed.map((failure) => `${s.failed}: ${failure}`),
    data?.legacy.detected && s.legacyTitle,
    data?.routingError && s.routingErrorTitle,
    kept > 0 && s.skipped(kept),
  ].filter((issue) => typeof issue === 'string' && issue !== '')
  if (!issues.length) return null
  return (
    <Callout tone={failed.length ? 'danger' : 'warning'}>
      <Box direction="row" align="center" gap="xs" wrap={false}>
        <Box grow minWidth={0}>{issues.map((issue) => <Text key={issue} size="xs">{issue}</Text>)}</Box>
        <Box shrink={false}>
          <Button size="xs" onPress={() => {
            if (data?.routingError) set(rolesOpen, true)
            set(view, 'setup')
          }}
          >
            {s.goSetup}
          </Button>
        </Box>
      </Box>
    </Callout>
  )
}

function Header({ data, current }: { data: Status | null, current: View }) {
  const s = t()
  const hosts = data?.firstClassHosts.filter((h) => h.installed).map((h) => HOST_NAMES[h.id]) ?? []
  return (
    <Stack gap="xs">
      <Row justify="between" gap="xs">
        <Row gap="none">
          {([['quick', s.viewQuick], ['setup', s.viewSetup]] as const).map(([id, label]) => (
            <Button key={id} variant={current === id ? 'solid' : 'ghost'} onPress={() => set(view, id)}>{label}</Button>
          ))}
        </Row>
        <Row gap="xs">
          <Button variant="solid" tone="accent" icon="book" tooltip={s.openGuideHint} disabled={read(busy) !== ''} onPress={openVisualGuide}>{s.guide}</Button>
          <Button
            variant="ghost"
            onPress={() => {
              set(notice, '')
              clearCopyFeedback()
              set(langChoice, read(lang) === 'zh' ? 'en' : 'zh')
            }}
          >
            {s.language}
          </Button>
        </Row>
      </Row>
      {data && (
        <Row gap="xs">
          <Text size="xs" muted>{`pstack v${data.version}`}</Text>
          <Badge tone={hosts.length ? 'success' : 'neutral'}>{hosts.join(' · ') || s.noHosts}</Badge>
        </Row>
      )}
    </Stack>
  )
}

export function setup() {
  copySeq += 1
  copies = Promise.resolve()
  clearCopyFeedback()
  set(view, null)
  set(quickQuery, '')
  set(quickFilter, 'all')
  set(prefixChoice, null)
  set(detailId, '')
  mountGen += 1
  saveEpoch += 1
  confirmedRouting = {}
  opened = false
  statusInFlight = null
  saves = Promise.resolve()
  set(status, null)
  set(statusError, '')
  set(routing, {})
  set(rolesOpen, false)
  set(installChoice, null)
  set(editing, '')
  set(previewPreset, false)
  set(presetTier, 'large')
  set(saveState, '')
  set(busy, '')
  set(error, '')
  set(notice, '')
  set(skipped, [])
  void loadStatus()
}

export default function Panel() {
  const data = read(status)
  const current = read(view) ?? 'setup'
  return (
    <Stack gap="sm">
      <Header data={data} current={current} />
      {!data && read(statusLoading) && <Spinner label={t().loading} />}
      {current === 'quick' && <Alerts data={data} />}
      {current === 'quick' ? <QuickStart /> : <SetupView data={data} />}
    </Stack>
  )
}
