import { atom, Button, Checkbox, Heading, Input, plugin, read, Row, Select, Separator, set, Stack, Text } from 'orca'

type Choices = { agents: string[], registered: string[], global: boolean, warning: string }
type Review = { token: string, text: string }
type Option = { value: string, label: string }
type Draft = { name: string, order: string[], reasons: Record<string, string> }
type Board = {
  lists: { name: string, order: string[], rows: { choice: string, reason: string }[] }[]
  options: Option[]
}

declare module 'orca' {
  interface PluginRequests {
    choices: { output: Choices }
    preview: { input: { agents: string[], global: boolean }, output: Review }
    cancel: { input: { token: string }, output: boolean }
    apply: { input: { token: string }, output: string }
    recover: { output: string }
    'fallback-board': { output: Board }
    'fallback-preview': { input: { lists: { name: string, order: string[] }[] }, output: Review }
    'fallback-cancel': { input: { token: string }, output: boolean }
    'fallback-apply': { input: { token: string }, output: string }
  }
}

const choices = atom<Choices | null>(null)
const selected = atom<string[]>([])
const globalClaude = atom(false)
const review = atom<Review | null>(null)
const drafts = atom<Draft[] | null>(null)
const modelOptions = atom<Option[]>([])
const activeList = atom(0)
const picked = atom('')
const listName = atom('')
const fallbackReview = atom<Review | null>(null)
const busy = atom(false)
const message = atom('')
const listNamePattern = /^[a-z0-9][a-z0-9.-]*$/

function replaceList(index: number, order: string[]) {
  const lists = read(drafts) ?? []
  const next = lists.slice()
  next[index] = { ...lists[index], order }
  set(drafts, next)
}

function canPreview(lists: Draft[]) {
  return lists.every(list => list.order.length >= 2 && new Set(list.order).size === list.order.length)
}

async function run(action: () => Promise<void>) {
  if (read(busy)) return
  set(busy, true)
  set(message, '')
  try {
    await action()
  } catch (error) {
    set(review, null)
    set(fallbackReview, null)
    set(message, String(error))
  } finally {
    set(busy, false)
  }
}

async function refresh() {
  set(review, null)
  set(fallbackReview, null)
  set(drafts, null)
  set(choices, null)
  const data = await plugin.request('choices')
  set(choices, data)
  set(selected, data.registered)
  set(globalClaude, data.global)
}

async function loadBoard() {
  const board = await plugin.request('fallback-board')
  set(modelOptions, board.options)
  set(picked, board.options[0]?.value ?? '')
  set(drafts, board.lists.map(list => ({
    name: list.name,
    order: list.order,
    reasons: Object.fromEntries(list.rows.filter(row => row.reason).map(row => [row.choice, row.reason])),
  })))
  set(activeList, 0)
  set(fallbackReview, null)
}

export function setup() {
  void run(refresh)
}

export default function Panel() {
  const data = read(choices)
  const agents = read(selected)
  const global = read(globalClaude)
  const plan = read(review)
  const waiting = read(busy)
  const lists = read(drafts)
  const orderReview = read(fallbackReview)
  const models = read(modelOptions)
  const listIndex = lists?.length ? Math.min(read(activeList), lists.length - 1) : 0
  const current = lists?.[listIndex]
  return (
    <Stack gap="md">
      <Heading>pstack setup</Heading>
      {read(message) && <Text>{read(message)}</Text>}
      {waiting && <Text muted>Working…</Text>}
      {plan ? (
        <Stack gap="sm">
          <Heading>Review changes</Heading>
          <Text>{plan.text}</Text>
          <Row>
            <Button disabled={waiting} onPress={() => run(async () => {
              const result = await plugin.request('apply', { token: plan.token })
              set(message, result)
              await refresh()
            })}>Confirm install</Button>
            <Button disabled={waiting} variant="ghost" onPress={() => run(async () => {
              await plugin.request('cancel', { token: plan.token })
              set(review, null)
            })}>Cancel</Button>
          </Row>
        </Stack>
      ) : data ? (
        <Stack gap="sm">
          <Text>Install entries only where you start pstack. Workers need no entry. Existing entries stay selected.</Text>
          <Text muted>Chat setup can still edit roles. Model order below uses the same preview and confirm.</Text>
          {data.warning && <Text>{data.warning}</Text>}
          {!data.agents.length && <Text>Start a supported agent once, then refresh.</Text>}
          {data.agents.map(id => (
            <Checkbox key={id} label={id} checked={agents.includes(id)}
              disabled={waiting || data.registered.includes(id)}
              onChange={checked => set(selected, checked ? [...agents, id] : agents.filter(a => a !== id))} />
          ))}
          {agents.includes('claude') && (
            <Checkbox label="Use global Claude Code profile" checked={global} disabled={waiting}
              description={global ? 'Grok may load duplicate skills and roles. Clear to move managed entries to a private profile.'
                : 'Start Claude Code with a separate CLAUDE_CONFIG_DIR. Sign-in and settings are separate.'}
              onChange={value => set(globalClaude, value)} />
          )}
          <Row>
            <Button disabled={waiting || !agents.length} onPress={() => run(async () => {
              set(review, await plugin.request('preview', { agents, global }))
            })}>Preview changes</Button>
            <Button variant="ghost" disabled={waiting} onPress={() => run(refresh)}>Refresh</Button>
          </Row>
          <Separator />
          <Heading level={2}>Model fallback</Heading>
          <Text muted>Put the first agent at the top. A quota or rate-limit error skips that row until cooldown ends. The default wait is 60 seconds when the error has no reset time.</Text>
          {orderReview ? (
            <Stack gap="sm">
              <Heading level={3}>Review fallback order</Heading>
              <Text>{orderReview.text}</Text>
              <Row>
                {orderReview.token && (
                  <Button disabled={waiting} onPress={() => run(async () => {
                    const result = await plugin.request('fallback-apply', { token: orderReview.token })
                    set(message, result)
                    await loadBoard()
                  })}>Confirm order</Button>
                )}
                <Button variant="ghost" disabled={waiting} onPress={() => run(async () => {
                  if (orderReview.token) await plugin.request('fallback-cancel', { token: orderReview.token })
                  set(fallbackReview, null)
                })}>Back</Button>
              </Row>
            </Stack>
          ) : lists ? (
            <Stack gap="sm">
              {lists.length > 1 && (
                <Select label="Fallback list" value={current?.name} options={lists.map(list => ({ value: list.name, label: list.name }))}
                  disabled={waiting} onChange={name => set(activeList, lists.findIndex(list => list.name === name))} />
              )}
              {!lists.length && <Text>No fallback list yet. Add a name, then two models.</Text>}
              {current && (
                <Stack gap="sm">
                  <Text weight="medium">{current.name}</Text>
                  {!current.order.length && <Text muted>Add two models.</Text>}
                  {current.order.map((choice, index) => (
                    <Stack key={choice} gap="xs">
                      <Text>{(index + 1) + '. ' + choice}</Text>
                      {current.reasons[choice] && <Text muted size="sm">{current.reasons[choice]}</Text>}
                      <Row>
                        <Button size="sm" variant="ghost" disabled={waiting || index === 0}
                          onPress={() => {
                            const order = current.order.slice()
                            const [item] = order.splice(index, 1)
                            order.splice(index - 1, 0, item)
                            replaceList(listIndex, order)
                          }}>Up</Button>
                        <Button size="sm" variant="ghost" disabled={waiting || index === current.order.length - 1}
                          onPress={() => {
                            const order = current.order.slice()
                            const [item] = order.splice(index, 1)
                            order.splice(index + 1, 0, item)
                            replaceList(listIndex, order)
                          }}>Down</Button>
                        <Button size="sm" variant="ghost" disabled={waiting}
                          onPress={() => replaceList(listIndex, current.order.filter(item => item !== choice))}>Remove</Button>
                      </Row>
                    </Stack>
                  ))}
                  {models.length > 0 && (
                    <Row>
                      <Select label="Add model" value={read(picked)} options={models} disabled={waiting}
                        onChange={value => set(picked, value)} />
                      <Button disabled={waiting || !read(picked) || current.order.includes(read(picked))}
                        onPress={() => replaceList(listIndex, [...current.order, read(picked)])}>Add</Button>
                    </Row>
                  )}
                  <Button variant="ghost" disabled={waiting} onPress={() => {
                    const next = lists.filter(list => list.name !== current.name)
                    set(drafts, next)
                    set(activeList, 0)
                  }}>Remove list</Button>
                </Stack>
              )}
              <Row>
                <Input label="New list name" value={read(listName)} disabled={waiting}
                  onChange={value => set(listName, value)} />
                <Button disabled={waiting || !listNamePattern.test(read(listName)) || lists.some(list => list.name === read(listName))}
                  onPress={() => {
                    set(drafts, [...lists, { name: read(listName), order: [], reasons: {} }])
                    set(activeList, lists.length)
                    set(listName, '')
                  }}>Add list</Button>
              </Row>
              {!canPreview(lists) && <Text>Each list needs two different models.</Text>}
              <Button disabled={waiting || !canPreview(lists)} onPress={() => run(async () => {
                set(fallbackReview, await plugin.request('fallback-preview', {
                  lists: lists.map(list => ({ name: list.name, order: list.order })),
                }))
              })}>Preview order</Button>
            </Stack>
          ) : (
            <Button disabled={waiting} onPress={() => run(loadBoard)}>Order model fallback</Button>
          )}
        </Stack>
      ) : !waiting && (
        <Stack>
          <Button onPress={() => run(refresh)}>Refresh</Button>
          <Button variant="ghost" onPress={() => run(async () => {
            set(message, await plugin.request('recover'))
            await refresh()
          })}>Recover interrupted install</Button>
        </Stack>
      )}
    </Stack>
  )
}
