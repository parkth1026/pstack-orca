import {
  atom, Badge, Box, Button, Callout, Card, Code, derived, env, Grid, Heading, IconButton, plugin, read, Row,
  Select, Separator, set, Spinner, Stack, Tab, Tabs, Text, update,
} from 'orca'
import { strings } from './strings'
import type { Lang } from './strings'

export type HostId = 'claude' | 'codex' | 'antigravity'
type SingleRole = 'code' | 'judgment' | 'swarm'
type ListRole = 'reviewers' | 'judge'
type Role = SingleRole | ListRole
type Seat = { agent: string, model?: string, effort?: string }
export type Routing = Partial<Record<SingleRole, Seat> & Record<ListRole, Seat[]>>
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

declare module 'orca' {
  interface PluginRequests {
    status: { output: Status | Failure }
    sync: { input: { hosts: HostId[] }, output: { ok: true, writtenFiles: number, skipped: Skip[] } | Failure }
    remove: { input: { hosts: HostId[] }, output: { ok: true, deletedFiles: number } | Failure }
    'save-routing': { input: { routing: Routing }, output: { ok: true, routing: Routing } | Failure }
    'cleanup-legacy': { input: { confirm: boolean }, output: { ok: true, removedPaths: string[], skipped?: Skip[] } | Failure }
    'agent-models': { input: { agent: string }, output: { ok: true, agent: string, models: Model[] } | Failure }
  }
}

const SINGLE: SingleRole[] = ['code', 'judgment', 'swarm']
const LISTS: ListRole[] = ['reviewers', 'judge']
const FIRST_CLASS = ['claude', 'codex', 'antigravity']
const PRESET: Required<Routing> = {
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

const langChoice = atom<Lang | ''>('lang', '', { persist: 'plugin' })
const tab = atom<string>('tab', 'roles')
const status = atom<Status | null>(null)
const routing = atom<Routing>({})
const editing = atom<Role | ''>('')
const catalogs = atom<Record<string, Catalog>>({})
const saveState = atom<'' | 'saving' | 'saved'>('')
const confirmPreset = atom(false)
const busy = atom('')
const error = atom('')
const notice = atom('')
const skipped = atom<Skip[]>([])

const lang = derived<Lang>(() => read(langChoice) || (env.locale.toLowerCase().startsWith('zh') ? 'zh' : 'en'))
const t = () => strings[read(lang)]
const changedCount = derived(() => Object.keys(read(routing)).length)

const KNOWN_NAMES: Record<string, string> = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' }

const seatsOf = (role: Role, source: Routing = read(routing)): Seat[] => {
  const value = source[role]
  return value ? (Array.isArray(value) ? value : [value]) : []
}
const agentName = (id: string) => read(status)?.agents.find((a) => a.id === id)?.name ?? KNOWN_NAMES[id] ?? id
const isInstalled = (id: string) => read(status)?.agents.some((a) => a.id === id) ?? true
const modelsOf = (agent: string) => {
  const catalog = read(catalogs)[agent]
  return Array.isArray(catalog) ? catalog : null
}
const modelLabel = (seat: Seat) => modelsOf(seat.agent)?.find((m) => m.id === seat.model)?.label ?? seat.model

let confirmedRouting: Routing = {}
let saveSeq = 0
let saves: Promise<void> = Promise.resolve()

async function loadStatus(clearError = true) {
  try {
    const res = await plugin.request('status')
    if (!res.ok) return set(error, res.message)
    if (clearError) set(error, '')
    set(status, res)
    confirmedRouting = res.routing
    set(routing, res.routing)
    for (const role of [...SINGLE, ...LISTS]) for (const seat of seatsOf(role, res.routing)) if (seat.model) void loadModels(seat.agent)
  } catch (err) {
    set(error, (err as Error).message)
  }
}

async function loadModels(agent: string) {
  if (!isInstalled(agent) || Array.isArray(read(catalogs)[agent]) || read(catalogs)[agent] === 'loading') return
  update(catalogs, (all): Record<string, Catalog> => ({ ...all, [agent]: 'loading' }))
  let next: Catalog = 'failed'
  try {
    const res = await plugin.request('agent-models', { agent }, { timeoutMs: 60000 })
    if (res.ok) next = res.models
  } catch {}
  update(catalogs, (all) => ({ ...all, [agent]: next }))
}

function save(mutate: (base: Routing) => Routing) {
  const seq = ++saveSeq
  set(routing, mutate(read(routing)))
  set(saveState, 'saving')
  set(notice, '')
  saves = saves.then(async () => {
    const next = mutate(confirmedRouting)
    try {
      const res = await plugin.request('save-routing', { routing: next })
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
      set(error, (err as Error).message)
      if (seq === saveSeq) {
        set(saveState, '')
        await loadStatus(false)
      }
    }
  })
  return saves
}

function withSeats(base: Routing, role: Role, seats: Seat[]): Routing {
  const next = { ...base }
  if (seats.length === 0) delete next[role]
  else if (role === 'reviewers' || role === 'judge') next[role] = seats
  else next[role] = seats[0]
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

function addSeat(role: ListRole) {
  const curSeats = seatsOf(role)
  const agents = read(status)?.agents.map((a) => a.id) ?? FIRST_CLASS
  const agent = agents.find((id) => !curSeats.some((s) => s.agent === id)) ?? curSeats[0]?.agent ?? 'claude'
  void loadModels(agent)
  return save((base) => withSeats(base, role, [...seatsOf(role, base), { agent }]))
}

async function applyPreset() {
  const missing = new Set<string>()
  const keep = (seat: Seat) => isInstalled(seat.agent) || (missing.add(seat.agent), false)
  const next: Routing = {}
  for (const role of SINGLE) if (keep(PRESET[role])) next[role] = PRESET[role]
  for (const role of LISTS) {
    const seats = PRESET[role].filter(keep)
    if (seats.length) next[role] = seats
  }
  set(confirmPreset, false)
  if (Object.keys(next).length === 0) {
    set(notice, t().presetNoneInstalled)
    return
  }
  await save(() => next)
  if (missing.size && !read(error)) set(notice, t().presetSkipped([...missing].map(agentName).join(', ')))
  for (const agent of ['claude', 'antigravity']) void loadModels(agent)
}

async function run(key: string, action: () => Promise<string>) {
  if (read(busy)) return
  set(busy, key)
  set(error, '')
  set(notice, '')
  set(skipped, [])
  try {
    const message = await action()
    await loadStatus()
    set(notice, message)
  } catch (err) {
    set(error, (err as Error).message)
  } finally {
    set(busy, '')
  }
}

const hostName = (id: HostId) => ({ claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' })[id]

const installHost = (id: HostId) => run(`install:${id}`, async () => {
  const res = await plugin.request('sync', { hosts: [id] })
  if (!res.ok) throw new Error(res.message)
  set(skipped, res.skipped)
  return t().synced(hostName(id), res.writtenFiles)
})

const removeHost = (id: HostId) => run(`remove:${id}`, async () => {
  const res = await plugin.request('remove', { hosts: [id] })
  if (!res.ok) throw new Error(res.message)
  return t().removed(hostName(id), res.deletedFiles)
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

function SeatFields({ role, index, seat }: { role: Role, index: number, seat?: Seat }) {
  const s = t()
  const single = role !== 'reviewers' && role !== 'judge'
  const agents = read(status)?.agents ?? []
  const agentOptions = agents.map((a) => ({ value: a.id, label: a.name }))
  if (seat && !isInstalled(seat.agent)) agentOptions.unshift({ value: seat.agent, label: s.notInstalled(agentName(seat.agent)) })
  if (single) agentOptions.unshift({ value: 'default', label: s.followLead })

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

  return (
    <Stack gap="xs">
      <Grid minItemWidth="sm" gap="sm">
        <Select
          label={s.cli}
          value={seat?.agent ?? 'default'}
          options={agentOptions}
          onChange={(agent) => (agent === 'default' ? saveSeats(role, []) : replaceSeat(role, index, { agent }))}
        />
        {seat && (models.length > 0 || seat.model) && (
          <Select
            label={s.model}
            value={seat.model ?? 'default'}
            options={modelOptions}
            onChange={(id) => replaceSeat(role, index, id === 'default' ? { agent: seat.agent } : { agent: seat.agent, model: id })}
          />
        )}
        {seat?.model && efforts.length > 0 && (
          <Select
            label={s.effort}
            value={seat.effort ?? 'default'}
            options={effortOptions}
            onChange={(effort) => replaceSeat(
              role,
              index,
              effort === 'default' ? { agent: seat.agent, model: seat.model } : { agent: seat.agent, model: seat.model, effort }
            )}
          />
        )}
      </Grid>
      {catalog === 'loading' && <Spinner label={s.loadingModels} />}
      {catalog === 'failed' && <Text size="sm" muted>{s.noModels}</Text>}
      {Array.isArray(catalog) && catalog.length === 0 && <Text size="sm" muted>{s.noModelChoice}</Text>}
    </Stack>
  )
}

function ListEditor({ role }: { role: ListRole }) {
  const s = t()
  const seats = seatsOf(role)
  if (seats.length === 0) {
    return <Row><Button size="sm" variant="outline" onPress={() => customize(role)}>{s.customize}</Button></Row>
  }
  return (
    <Stack gap="sm">
      {seats.map((seat, index) => (
        <Box key={index} direction="column" gap="xs" align="stretch" padding="sm" border radius="md">
          <Row justify="between">
            <Text size="sm" muted>{s.entry(index + 1)}</Text>
            <Row gap="none">
              {role === 'judge' && index > 0 && (
                <IconButton
                  icon="collapse"
                  label={s.moveUp}
                  size="sm"
                  variant="ghost"
                  onPress={() => save((base) => {
                    const cur = seatsOf(role, base)
                    if (index <= 0 || index >= cur.length) return base
                    return withSeats(base, role, [...cur.slice(0, index - 1), cur[index], cur[index - 1], ...cur.slice(index + 1)])
                  })}
                />
              )}
              <IconButton
                icon="close"
                label={s.remove}
                size="sm"
                variant="ghost"
                onPress={() => save((base) => withSeats(base, role, seatsOf(role, base).filter((_, i) => i !== index)))}
              />
            </Row>
          </Row>
          <SeatFields role={role} index={index} seat={seat} />
        </Box>
      ))}
      <Row gap="xs">
        <Button size="sm" variant="outline" icon="add" onPress={() => addSeat(role)}>{s.add}</Button>
        <Button size="sm" variant="outline" onPress={() => saveSeats(role, [])}>{s.reset}</Button>
      </Row>
    </Stack>
  )
}

function RoleRow({ role }: { role: Role }) {
  const s = t()
  const copy = s.roles[role]
  const seats = seatsOf(role)
  const open = read(editing) === role
  const list = role === 'reviewers' || role === 'judge'
  const problems = [...new Set(seats.map(seatProblem).filter(Boolean))]
  return (
    <Stack gap="sm">
      <Row justify="between" align="start" gap="sm">
        <Box grow minWidth={0}>
          <Stack gap="xs">
            <Row gap="xs" wrap>
              <Text weight="medium">{copy.name}</Text>
              {seats.length > 0 && <Badge tone="accent">{s.changed}</Badge>}
            </Row>
            {open && <Text size="sm" muted>{copy.hint}</Text>}
            {!open && seats.length === 0 && <Text size="sm" muted>{'auto' in copy ? copy.auto : s.defaultSingle}</Text>}
            {!open && seats.map((seat, i) => <Text key={i} size="sm">{seats.length > 1 ? `${i + 1}. ${seatSummary(seat)}` : seatSummary(seat)}</Text>)}
          </Stack>
        </Box>
        <Button size="sm" variant="ghost" onPress={() => toggleEdit(role)}>{open ? s.done : s.edit}</Button>
      </Row>
      {open && (list ? <ListEditor role={role} /> : <SeatFields role={role} index={0} seat={seats[0]} />)}
      {problems.length > 0 && (
        <Callout tone="warning" title={problems.join(read(lang) === 'zh' ? '，' : ', ')}>{list ? s.fallbackList : s.fallbackSingle}</Callout>
      )}
      {open && !list && seats.length > 0 && (
        <Row><Button size="sm" variant="outline" onPress={() => saveSeats(role, [])}>{s.reset}</Button></Row>
      )}
    </Stack>
  )
}

function RoleGroup({ title, roles }: { title: string, roles: Role[] }) {
  return (
    <Card title={title}>
      <Stack gap="md">
        {roles.map((role, i) => (
          <Stack key={role} gap="md">
            {i > 0 && <Separator />}
            <RoleRow role={role} />
          </Stack>
        ))}
      </Stack>
    </Card>
  )
}

function RolesTab({ data }: { data: Status }) {
  const s = t()
  const count = read(changedCount)
  const needsConfirm = count > 0 || Boolean(data.routingError)
  return (
    <Stack gap="md">
      {!data.firstClassHosts.some((h) => h.installed) && (
        <Callout tone="warning" title={s.notInstalledTitle}>
          <Stack gap="sm">
            <Text size="sm">{s.notInstalledBody}</Text>
            <Row><Button size="sm" onPress={() => set(tab, 'install')}>{s.goInstall}</Button></Row>
          </Stack>
        </Callout>
      )}
      {data.routingError && (
        <Callout tone="warning" title={s.routingErrorTitle}>
          <Stack gap="xs">
            <Code>{data.routingError}</Code>
            <Text size="sm">{s.routingErrorHint}</Text>
          </Stack>
        </Callout>
      )}
      <Text size="sm" muted>{s.rolesIntro}</Text>
      <RoleGroup title={s.groupDo} roles={SINGLE} />
      <RoleGroup title={s.groupCheck} roles={LISTS} />
      {read(confirmPreset) ? (
        <Callout tone="warning" title={s.presetTitle}>
          <Stack gap="sm">
            <Text size="sm">{s.presetBody(count)}</Text>
            <Row gap="xs">
              <Button size="sm" onPress={applyPreset}>{s.replace}</Button>
              <Button size="sm" variant="ghost" onPress={() => set(confirmPreset, false)}>{s.cancel}</Button>
            </Row>
          </Stack>
        </Callout>
      ) : (
        <Stack gap="xs">
          <Row gap="xs" wrap>
            <Button size="sm" variant="outline" onPress={() => (needsConfirm ? set(confirmPreset, true) : applyPreset())}>{s.preset}</Button>
            {count > 0 && <Button size="sm" variant="ghost" onPress={() => save(() => ({}))}>{s.resetAll}</Button>}
          </Row>
          <Text size="sm" muted>{s.presetHint}</Text>
        </Stack>
      )}
    </Stack>
  )
}

function HostRow({ host, blocked, named = true }: { host: Status['firstClassHosts'][number], blocked: boolean, named?: boolean }) {
  const s = t()
  const working = read(busy)
  return (
    <Row justify="between" gap="sm" wrap>
      <Row gap="xs">
        {named && <Text weight="medium">{hostName(host.id)}</Text>}
        {host.installed ? <Badge tone="success">{s.installed}</Badge> : <Text size="sm" muted>{s.notYet}</Text>}
      </Row>
      <Row gap="xs">
        <Button size="sm" variant={host.installed ? 'outline' : 'solid'} disabled={blocked || working !== ''} onPress={() => installHost(host.id)}>
          {host.installed ? s.update : s.install}
        </Button>
        {host.installed && (
          <Button size="sm" variant="ghost" disabled={blocked || working !== ''} onPress={() => removeHost(host.id)}>{s.uninstall}</Button>
        )}
      </Row>
    </Row>
  )
}

function InstallTab({ data }: { data: Status }) {
  const s = t()
  const host = (id: HostId) => data.firstClassHosts.find((h) => h.id === id)!
  const blocked = data.legacy.detected
  const kept = read(skipped)
  return (
    <Stack gap="md">
      <Text size="sm" muted>{s.installIntro}</Text>
      {kept.length > 0 && (
        <Callout tone="warning" title={s.skipped(kept.length)}>
          <Stack gap="xs">
            <Text size="sm">{s.skippedBody}</Text>
            {kept.slice(0, 20).map((item) => <Code key={item.path}>{item.path}</Code>)}
          </Stack>
        </Callout>
      )}
      <Card title={s.sharedTitle} description={s.sharedBody}>
        <Stack gap="md">
          <Row><Code>{host('codex').skillsDir}</Code></Row>
          <HostRow host={host('codex')} blocked={blocked} />
          <Separator />
          <HostRow host={host('antigravity')} blocked={blocked} />
        </Stack>
      </Card>
      <Card title={s.claudeTitle} description={s.claudeBody}>
        <Stack gap="md">
          <Row><Code>{host('claude').skillsDir}</Code></Row>
          <HostRow host={host('claude')} blocked={blocked} named={false} />
        </Stack>
      </Card>
    </Stack>
  )
}

export function setup() {
  confirmedRouting = {}
  saveSeq = 0
  saves = Promise.resolve()
  void loadStatus()
}

export default function Panel() {
  const s = t()
  const data = read(status)
  const message = read(notice)
  const state = read(saveState)
  return (
    <Stack gap="md">
      <Row justify="between" gap="sm">
        <Row gap="xs">
          <Heading level={2}>pstack</Heading>
          {data?.version && <Text size="sm" muted>{`v${data.version}`}</Text>}
          {state && <Text size="sm" muted>{`· ${state === 'saving' ? s.saving : s.saved}`}</Text>}
        </Row>
        <Button
          size="sm"
          variant="ghost"
          icon="globe"
          onPress={() => {
            set(notice, '')
            set(langChoice, read(lang) === 'zh' ? 'en' : 'zh')
          }}
        >
          {s.language}
        </Button>
      </Row>
      {read(error) && (
        <Callout tone="danger" title={s.failed}>
          <Stack gap="sm">
            <Text size="sm">{read(error)}</Text>
            <Row><Button size="sm" variant="outline" icon="refresh" onPress={loadStatus}>{s.retry}</Button></Row>
          </Stack>
        </Callout>
      )}
      {!data && !read(error) && <Spinner label={s.loading} />}
      {data?.legacy.detected && (
        <Callout tone="warning" title={s.legacyTitle}>
          <Stack gap="sm">
            <Text size="sm">{s.legacyBody}</Text>
            {data.legacy.paths.map((path) => <Code key={path}>{path}</Code>)}
            <Row><Button size="sm" tone="danger" disabled={read(busy) !== ''} onPress={cleanup}>{s.cleanup}</Button></Row>
          </Stack>
        </Callout>
      )}
      {message && <Callout tone="success">{message}</Callout>}
      {data && (
        <Tabs label="pstack" value={read(tab)} onChange={(value) => set(tab, value)}>
          <Tab value="roles" label={s.tabRoles}><RolesTab data={data} /></Tab>
          <Tab value="install" label={s.tabInstall}><InstallTab data={data} /></Tab>
        </Tabs>
      )}
    </Stack>
  )
}
