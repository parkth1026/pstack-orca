#!/usr/bin/env node
// Runs the plugin's commands without Orca.
import { install, status, summarize, summarizeImpact, uninstall } from '../skill-placement.mjs'
import { supportedHosts } from '../runtime/execution.mjs'
import { detectPortable } from '../portable.mjs'

const USAGE = `Usage: node scripts/place.mjs <install|uninstall|status> [--dry-run] [--json] [--home <dir>] [--agent <name>]... [--detect-orca]
--agent: enroll only the named agents and refresh existing entries. For status and uninstall, limit the scope to the named agents.
--claude-profile private|global: new Claude installations use a private profile. Global entries can also appear in Grok.`
const commands = new Map([
  ['install', install],
  ['uninstall', uninstall],
  ['status', status],
])

function fail(message) {
  if (json) console.log(JSON.stringify({ error: message, usage: USAGE }))
  else console.error(`${message}\n${USAGE}`)
  process.exit(1)
}

const [command, ...rest] = process.argv.slice(2)
const json = rest.includes('--json')
const run = commands.get(command)
if (!run) fail(`Unknown command: ${command ?? '(none)'}`)

const options = {}
for (let index = 0; index < rest.length; index += 1) {
  const flag = rest[index]
  if (flag === '--dry-run') options.dryRun = true
  else if (flag === '--json') continue
  else if (flag === '--claude-profile' && command === 'install') {
    const value = rest[++index]
    if (!['private', 'global'].includes(value) || options.claudeProfile) fail('--claude-profile needs private or global')
    options.claudeProfile = value
  }
  else if (flag === '--detect-orca' && command === 'install') options.detect = true
  else if (flag === '--home') {
    const value = rest[(index += 1)]
    // Why: a missing value must never fall back to the real home folder.
    if (!value || value.startsWith('--')) fail('--home needs a folder')
    options.home = value
  } else if (flag === '--agent') {
    const value = rest[(index += 1)]
    const names = supportedHosts
    // Why here: an unknown name must fail before anything is written.
    if (!names.includes(value)) fail(`Unknown agent: ${value ?? '(none)'}. Choose from: ${names.join(', ')}`)
    options.only = [...(options.only ?? []), value]
  } else fail(`Unknown option: ${flag}`)
}

try {
  if (options.detect && options.only) fail('--detect-orca cannot be combined with --agent')
  if (options.detect) options.detected = detectPortable()
  if (!json && !options.dryRun) options.onImpact = impact => console.log(summarizeImpact(impact))
  const result = run(options)
  console.log(json ? JSON.stringify(result, null, 2) : summarize(result, { includeImpact: !!options.dryRun }))
  if (
    result.agents.some((a) => a.skipped?.length || a.status === 'blocked') ||
    result.roles?.some((r) => r.skipped?.length)
  )
    process.exitCode = 1
} catch (error) {
  if (json) console.log(JSON.stringify({ error: error.message }))
  else console.error(error.message)
  process.exitCode = 1
}
