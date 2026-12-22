import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const slash = value => typeof value === 'string' ? value.replaceAll('\\', '/') : ''
const normalize = text => text.replaceAll('\r\n', '\n')

function commandText(raw) {
  const powershell = /^"[^"]*[/\\](?:pwsh|powershell)\.exe" -Command (['"])(.*)\1$/i.exec(raw)
  const command = powershell ? powershell[2].replaceAll('\\"','"').replaceAll('\\\\','\\') : raw
  return slash(command)
}

function pairs(blocks) {
  const tools = blocks.filter(b => b?.type === 'tool-call' || b?.type === 'tool-result')
  const counts = new Map()
  for (const {callId} of tools) counts.set(callId, (counts.get(callId) ?? 0) + 1)
  const events = []
  for (const [i, call] of tools.entries()) {
    if (call.type !== 'tool-call') continue
    const result = tools[i + 1]
    if (!call.callId || counts.get(call.callId) !== 2 || result?.type !== 'tool-result' ||
        result.callId !== call.callId || call.state !== 'completed' || call.exitCode !== 0 || result.isError !== false ||
        typeof result.output !== 'string' || typeof call.input?.command !== 'string') events.push(null)
    else events.push({ command: commandText(call.input.command), output: result.output })
  }
  return events
}

function checked(event, plan, base, name, file) {
  const args = ' ' + plan.agent + ' ' + name + ' --worker ' + plan.source
  const path = base + '/runtime/check.mjs'
  if (!event || !['node "' + path + '"', "node '" + path + "'", 'node ' + path]
    .some(prefix => event.command === prefix + args)) return false
  let data
  try { data = JSON.parse(event.output) } catch { return false }
  return data?.worker === true && data.mode === 'orca' && data.host === plan.agent &&
    data.release === plan.release && data.entry === name && slash(data.path) === base + '/' + file &&
    slash(data.adapter) === base + '/docs/harness/orca.md'
}

function read(event, base, file) {
  if (!event) return false
  const path = base + '/' + file
  const arg = event.command.replace(/^(?:Get-Content -Raw (?:-LiteralPath )?|cat (?:-- )?)/i, '')
  if (arg === event.command || ![path, '"' + path + '"', "'" + path + "'"].includes(arg)) return false
  const output = normalize(event.output)
  const expected = normalize(readFileSync(join(base, file), 'utf8'))
  return output === expected || (/^Get-Content /i.test(event.command) && output === expected + '\n')
}

// A partial transcript can prove individual checks, never a complete reading sequence.
export function workerEvidence(plan, blocks, limited, principles, directory = root) {
  const base = slash(directory)
  const developer = plan.role === 'poteto-agent'
  if (principles !== undefined && (!developer || !Array.isArray(principles) ||
      !principles.every(p => typeof p === 'string' && /^principle-[a-z0-9-]+$/.test(p))))
    throw Error('Expected declared principle names for poteto-agent')
  const events = pairs(blocks)
  const worker = 'skills/poteto-mode/worker.md'
  const entries = new Map([[plan.entry, plan.entry === 'worker' ? worker : 'agents/' + plan.role + '.md']])
  if (developer) entries.set('poteto-mode', 'skills/poteto-mode/SKILL.md')
  for (const p of principles ?? []) entries.set(p, 'skills/' + p + '/SKILL.md')
  const entryChecks = {}
  const contentReads = {}
  let index = 0
  let ordered = limited === false
  function expectRead(file) {
    const ok = read(events[index++], base, file)
    contentReads[file] = ok ? 'observed' : 'unverified'
    ordered &&= ok
  }
  expectRead(worker)
  for (const [name, file] of entries) {
    const match = event => checked(event, plan, base, name, file)
    entryChecks[name] = events.some(match) ? 'observed' : 'unverified'
    const event = events[index++]
    ordered &&= match(event)
    if (!developer) continue
    if (name === plan.entry) expectRead('docs/harness/orca.md')
    expectRead(file)
  }
  return { entryChecks, contentReads, declaredPrinciples: principles ?? null,
    readEvidence: ordered && (!developer || principles !== undefined) ? 'observed' : 'unverified' }
}
