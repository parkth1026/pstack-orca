import {
  atom,
  Badge,
  Button,
  Callout,
  Card,
  Checkbox,
  Collapsible,
  Heading,
  plugin,
  read,
  Row,
  Select,
  Separator,
  set,
  Stack,
  Text,
} from 'orca'

type HostId = 'claude' | 'codex' | 'antigravity'
type Routing = { worker: string, reviewers: string[], judge: string }
type HostInfo = {
  id: HostId
  installed: boolean
  skillsDir: string
  agentsDir: string
  fileCount: number
  grokNotice?: boolean
}
type LegacyInfo = { detected: boolean, paths: string[] }
type SkipItem = { path: string, reason: string }
type ErrorResult = { ok: false, code: string, message: string, paths?: string[] }

type StatusResponse = {
  ok: true
  availableAgents: string[]
  firstClassHosts: HostInfo[]
  routing: Routing
  legacy: LegacyInfo
} | ErrorResult

type SyncResponse = {
  ok: true
  synced: string[]
  writtenFiles: number
  skipped: SkipItem[]
} | ErrorResult

type RemoveResponse = {
  ok: true
  removed: string[]
  deletedFiles: number
  keptSharedFiles: number
  keptModified: string[]
} | ErrorResult

type SaveRoutingResponse = { ok: true, routing: Routing } | ErrorResult
type CleanupLegacyResponse = { ok: true, removedPaths: string[], skipped: SkipItem[] } | ErrorResult

declare module 'orca' {
  interface PluginRequests {
    status: { output: StatusResponse }
    sync: { input: { hosts: HostId[] }, output: SyncResponse }
    remove: { input: { hosts: HostId[] }, output: RemoveResponse }
    'save-routing': { input: Routing, output: SaveRoutingResponse }
    'cleanup-legacy': { input: { confirm: boolean }, output: CleanupLegacyResponse }
  }
}

const statusState = atom<StatusResponse | null>(null)
const draftRouting = atom<Routing>({ worker: 'current', reviewers: [], judge: 'auto' })
const lastSkipped = atom<SkipItem[]>([])
const lastNote = atom('')
const lastError = atom('')
const busy = atom(false)

async function run(action: () => Promise<void>) {
  if (read(busy)) return
  set(busy, true)
  set(lastError, '')
  try {
    await action()
  } catch (err) {
    set(lastError, err instanceof Error ? err.message : String(err))
  } finally {
    set(busy, false)
  }
}

async function loadStatus() {
  const res = await plugin.request('status')
  set(statusState, res)
  if (res.ok) {
    set(draftRouting, {
      worker: res.routing.worker,
      reviewers: [...res.routing.reviewers],
      judge: res.routing.judge,
    })
  } else {
    set(lastError, `[${res.code}] ${res.message}`)
  }
}

function hostById(data: Exclude<StatusResponse, ErrorResult>, id: HostId): HostInfo | undefined {
  return data.firstClassHosts.find((h) => h.id === id)
}

function hostLabel(id: HostId) {
  if (id === 'codex') return 'Codex'
  if (id === 'antigravity') return 'Antigravity CLI'
  return 'Claude Code'
}

export function setup() {
  void run(loadStatus)
}

export default function Panel() {
  const data = read(statusState)
  const routing = read(draftRouting)
  const skipped = read(lastSkipped)
  const note = read(lastNote)
  const error = read(lastError)
  const waiting = read(busy)

  const okData = data && data.ok ? data : null
  const isLegacy = Boolean(okData?.legacy.detected)
  const codex = okData ? hostById(okData, 'codex') : undefined
  const agy = okData ? hostById(okData, 'antigravity') : undefined
  const claude = okData ? hostById(okData, 'claude') : undefined
  const agents = okData?.availableAgents ?? ['claude', 'codex', 'antigravity']
  const workerOptions = [{ value: 'current', label: 'current (follow active CLI)' }, ...agents.map((id) => ({ value: id, label: id }))]
  const judgeOptions = [{ value: 'auto', label: 'auto (cross-vendor check)' }, ...agents.map((id) => ({ value: id, label: id }))]

  const handleSync = (hosts: HostId[]) => run(async () => {
    set(lastNote, '')
    const res = await plugin.request('sync', { hosts })
    if (!res.ok) {
      set(lastError, `[${res.code}] ${res.message}`)
      await loadStatus()
      return
    }
    set(lastSkipped, res.skipped)
    set(lastNote, `Synced ${res.synced.join(', ')}: ${res.writtenFiles} written, ${res.skipped.length} skipped.`)
    await loadStatus()
  })

  const handleRemove = (hosts: HostId[]) => run(async () => {
    set(lastNote, '')
    const res = await plugin.request('remove', { hosts })
    if (!res.ok) {
      set(lastError, `[${res.code}] ${res.message}`)
      return
    }
    set(lastNote, `Removed ${res.removed.join(', ')}: ${res.deletedFiles} deleted, ${res.keptSharedFiles} shared kept, ${res.keptModified.length} modified kept.`)
    await loadStatus()
  })

  const handleCleanup = () => run(async () => {
    set(lastNote, '')
    const res = await plugin.request('cleanup-legacy', { confirm: true })
    if (!res.ok) {
      set(lastError, `[${res.code}] ${res.message}`)
      return
    }
    set(lastSkipped, res.skipped)
    set(lastNote, `Cleaned ${res.removedPaths.length} legacy path(s).`)
    await loadStatus()
  })

  const handleSaveRouting = () => run(async () => {
    set(lastNote, '')
    const res = await plugin.request('save-routing', routing)
    if (!res.ok) {
      set(lastError, `[${res.code}] ${res.message}`)
      return
    }
    set(draftRouting, { ...res.routing, reviewers: [...res.routing.reviewers] })
    set(lastNote, 'Saved CLI routing to ~/.config/pstack-orca/config.json.')
    await loadStatus()
  })

  const handleResetRouting = () => {
    set(draftRouting, { worker: 'current', reviewers: [], judge: 'auto' })
  }

  const renderHostRow = (info: HostInfo) => (
    <Row key={info.id} justify="between" align="center" wrap>
      <Stack gap="xs">
        <Text weight="medium">{hostLabel(info.id)}</Text>
        <Text muted size="sm">{info.agentsDir}</Text>
      </Stack>
      <Row gap="xs">
        {info.installed ? (
          <>
            <Button size="sm" disabled={waiting || isLegacy} onPress={() => handleSync([info.id])}>
              {`Update ${info.id}`}
            </Button>
            <Button size="sm" variant="ghost" tone="danger" disabled={waiting || isLegacy} onPress={() => handleRemove([info.id])}>
              {`Remove ${info.id}`}
            </Button>
          </>
        ) : (
          <Button size="sm" disabled={waiting || isLegacy} onPress={() => handleSync([info.id])}>
            {`Install ${info.id}`}
          </Button>
        )}
      </Row>
    </Row>
  )

  return (
    <Stack gap="md">
      <Row justify="between" align="center">
        <Heading>pstack setup</Heading>
        <Badge tone={isLegacy ? 'warning' : 'success'}>
          {isLegacy ? 'legacy detected' : 'v1 · pure markdown'}
        </Badge>
      </Row>

      {error && <Callout tone="danger" title="Action failed">{error}</Callout>}
      {note && <Callout tone="success">{note}</Callout>}
      {waiting && <Text muted size="sm">Working...</Text>}

      {okData && isLegacy && (
        <Callout tone="warning" title="Legacy pstack-orca installation detected">
          <Stack gap="xs">
            <Text size="sm">Sync is paused until legacy directories and markers are cleaned up.</Text>
            {okData.legacy.paths.map((p) => (
              <Text key={p} size="sm" muted>{`• ${p}`}</Text>
            ))}
            <Row gap="xs">
              <Button tone="danger" disabled={waiting} onPress={handleCleanup}>Clean up legacy files</Button>
              <Button variant="ghost" disabled={waiting} onPress={() => run(loadStatus)}>Refresh</Button>
            </Row>
          </Stack>
        </Callout>
      )}

      {skipped.length > 0 && (
        <Callout tone="warning" title={`${skipped.length} unmanaged or modified file(s) skipped`}>
          <Stack gap="xs">
            {skipped.map((item) => (
              <Text key={`${item.path}-${item.reason}`} size="sm">{`${item.path} (${item.reason})`}</Text>
            ))}
          </Stack>
        </Callout>
      )}

      {okData ? (
        <Stack gap="md">
          <Card title="1. Skills and native roles" description="Pure Markdown skill tree with per-file SHA-256 protection.">
            <Stack gap="sm">
              <Card title="~/.agents/skills/" description="Shared by Codex and Antigravity CLI (Codex adds 57 openai.yaml files).">
                <Stack gap="sm">
                  {codex && renderHostRow(codex)}
                  <Separator />
                  {agy && renderHostRow(agy)}
                  <Collapsible title="Shared directory details">
                    <Text size="sm" muted>
                      Removing Codex deletes only ~/.codex/agents/ and openai.yaml files; shared skill files stay for Antigravity CLI.
                    </Text>
                  </Collapsible>
                </Stack>
              </Card>

              <Card title="~/.claude/{skills,agents}/" description="Note: Grok can also see skills installed in ~/.claude/skills/.">
                <Stack gap="sm">
                  {claude && renderHostRow(claude)}
                </Stack>
              </Card>
            </Stack>
          </Card>

          <Card title="2. CLI routing" description="Saved to ~/.config/pstack-orca/config.json. Model and effort stay in Orca Settings > Agents.">
            <Stack gap="sm">
              <Select
                label="worker"
                value={routing.worker}
                options={workerOptions}
                disabled={waiting}
                onChange={(value) => set(draftRouting, { ...routing, worker: value })}
              />
              <Stack gap="xs">
                <Text size="sm" weight="medium">reviewers</Text>
                <Row gap="sm" wrap>
                  {agents.map((id) => (
                    <Checkbox
                      key={id}
                      label={id}
                      checked={routing.reviewers.includes(id)}
                      disabled={waiting}
                      onChange={(checked) => {
                        const next = checked
                          ? [...new Set([...routing.reviewers, id])]
                          : routing.reviewers.filter((item) => item !== id)
                        set(draftRouting, { ...routing, reviewers: next })
                      }}
                    />
                  ))}
                </Row>
              </Stack>
              <Select
                label="judge"
                value={routing.judge}
                options={judgeOptions}
                disabled={waiting}
                onChange={(value) => set(draftRouting, { ...routing, judge: value })}
              />
              <Row gap="xs">
                <Button disabled={waiting} onPress={handleSaveRouting}>Save routing</Button>
                <Button variant="ghost" disabled={waiting} onPress={handleResetRouting}>Reset defaults</Button>
                <Button variant="ghost" disabled={waiting} onPress={() => run(loadStatus)}>Refresh</Button>
              </Row>
            </Stack>
          </Card>
        </Stack>
      ) : !waiting && (
        <Button onPress={() => run(loadStatus)}>Refresh</Button>
      )}
    </Stack>
  )
}
