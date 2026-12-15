import { atom, Button, Checkbox, Heading, plugin, read, Row, set, Stack, Text } from 'orca'

type Choices = { agents: string[], registered: string[], global: boolean, warning: string }
type Review = { token: string, text: string }

declare module 'orca' {
  interface PluginRequests {
    choices: { output: Choices }
    preview: { input: { agents: string[], global: boolean }, output: Review }
    cancel: { input: { token: string }, output: boolean }
    apply: { input: { token: string }, output: string }
    recover: { output: string }
  }
}

const choices = atom<Choices | null>(null)
const selected = atom<string[]>([])
const globalClaude = atom(false)
const review = atom<Review | null>(null)
const busy = atom(false)
const message = atom('')

async function run(action: () => Promise<void>) {
  if (read(busy)) return
  set(busy, true)
  set(message, '')
  try {
    await action()
  } catch (error) {
    set(review, null)
    set(message, String(error))
  } finally {
    set(busy, false)
  }
}

async function refresh() {
  set(review, null)
  set(choices, null)
  const data = await plugin.request('choices')
  set(choices, data)
  set(selected, data.registered)
  set(globalClaude, data.global)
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
          <Text>Select agents. Existing registrations stay selected and share updates.</Text>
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
