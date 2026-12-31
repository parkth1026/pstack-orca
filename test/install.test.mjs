import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs, { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, rmdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  autoResyncIfNeeded,
  cleanupLegacy,
  findExistingCaseAlias,
  removeHosts,
  sameEntry,
  saveRouting,
  statusReport,
  syncHosts,
} from '../scripts/install.mjs'

const INSTALL_CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'install.mjs')
const PLUGIN_VERSION = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8')).version

function runInstallCli(home, ...args) {
  return spawnSync(process.execPath, [INSTALL_CLI, ...args, '--home', home], {
    encoding: 'utf8',
    windowsHide: true,
  })
}

function makeTempHome(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pstack-install-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }))
  return dir
}

function walkFiles(dir) {
  if (!existsSync(dir)) return []
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full))
    else if (entry.isFile()) out.push(full)
  }
  return out
}

test('status is strictly read-only on an empty home and normalizes agents', (t) => {
  const home = makeTempHome(t)
  const res = statusReport({ home, availableAgents: ['claude', 'codex', 'antigravity'] })
  assert.equal(res.ok, true)
  assert.equal(typeof res.version, 'string')
  assert.deepEqual(res.agents, [
    { id: 'claude', name: 'Claude' },
    { id: 'codex', name: 'Codex' },
    { id: 'antigravity', name: 'Antigravity' },
  ])
  assert.equal(res.legacy.detected, false)
  assert.deepEqual(res.routing, {})
  assert.equal(res.routingError, undefined)
  assert.equal(existsSync(join(home, '.config', 'pstack-orca', 'config.json')), false)

  const emptyAgents = statusReport({ home, agents: [] })
  assert.equal(emptyAgents.ok, true)
  assert.deepEqual(emptyAgents.agents, [])

  const customAgents = statusReport({ home, agents: [{ id: 'codex', name: 'Codex' }, { id: 'omp' }] })
  assert.deepEqual(customAgents.agents, [
    { id: 'codex', name: 'Codex' },
    { id: 'omp', name: 'omp' },
  ])
})

test('clean sync writes 59 openai.yaml files, listed entry frontmatter, poteto-help index, and sanitized roles', (t) => {
  const home = makeTempHome(t)
  const res = syncHosts({ home, hosts: ['codex', 'antigravity', 'claude'] })
  assert.equal(res.ok, true)
  assert.equal(res.skipped.length, 0)

  const shared = join(home, '.agents', 'skills')
  const yamls = walkFiles(shared).filter((p) => p.replaceAll('\\', '/').endsWith('/agents/openai.yaml'))
  assert.equal(yamls.length, 59)

  const helpFm = readFileSync(join(shared, 'poteto-help', 'SKILL.md'), 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
  assert.equal(/^disable-model-invocation:\s*true$/m.test(helpFm), false)
  assert.match(helpFm, /\/arena\b/)
  assert.match(helpFm, /\/how\b/)
  assert.match(helpFm, /\/swarm\b/)

  for (const listed of ['poteto-mode', 'interrogate', 'poteto-help', 'pstack-autopilot']) {
    const fm = readFileSync(join(shared, listed, 'SKILL.md'), 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
    assert.equal(/^disable-model-invocation:\s*true$/m.test(fm), false)
  }

  for (const roleFile of [
    join(home, '.codex', 'agents', 'poteto-agent.toml'),
    join(home, '.gemini', 'config', 'agents', 'poteto-agent.md'),
    join(home, '.claude', 'agents', 'poteto-agent.md'),
    join(shared, 'poteto-mode', 'poteto-agent.md'),
    join(home, '.claude', 'skills', 'poteto-mode', 'poteto-agent.md'),
  ]) {
    const text = readFileSync(roleFile, 'utf8')
    assert.equal(/claude-opus-5-5-xhigh-fast/.test(text), false)
    assert.equal(/~\/\.cursor\/plugins\//.test(text), false)
    assert.equal(/^model:\s*/m.test(text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''), false)
    assert.equal(/^is_background:\s*/m.test(text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''), false)
  }
})

test('autopilot joins both shared manifests and is removed only with their last host', (t) => {
  const home = makeTempHome(t)
  const hosts = ['codex', 'antigravity', 'claude']
  const shared = join(home, '.agents', 'skills', 'pstack-autopilot', 'SKILL.md')
  const sharedDecisions = join(home, '.agents', 'skills', 'pstack-autopilot', 'decisions.md')
  const claude = join(home, '.claude', 'skills', 'pstack-autopilot', 'SKILL.md')
  const claudeDecisions = join(home, '.claude', 'skills', 'pstack-autopilot', 'decisions.md')
  assert.deepEqual(syncHosts({ home, hosts }).skipped, [])
  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  const state = JSON.parse(readFileSync(statePath, 'utf8'))
  for (const host of hosts) {
    const file = host === 'claude' ? claude : shared
    const decisions = host === 'claude' ? claudeDecisions : sharedDecisions
    assert.ok(state.installed[host].files[file.replaceAll('\\', '/')])
    assert.ok(state.installed[host].files[decisions.replaceAll('\\', '/')])
    assert.match(readFileSync(file, 'utf8'), /name: pstack-autopilot/)
    assert.match(readFileSync(decisions, 'utf8'), /Decision & Channel Protocol/)
  }
  for (const host of hosts) {
    assert.equal(removeHosts({ home, hosts: [host] }).ok, true)
    assert.equal(existsSync(shared), host === 'codex')
    assert.equal(existsSync(sharedDecisions), host === 'codex')
    assert.equal(existsSync(claude), host !== 'claude')
    assert.equal(existsSync(claudeDecisions), host !== 'claude')
  }
})

test('watch-pr keeps v0.7.1 test paths across sync and removes them with the last host', (t) => {
  const home = makeTempHome(t)
  const hosts = ['claude', 'codex', 'antigravity']
  const installed = () => walkFiles(home).filter((file) => /\.(test|spec)\.ts$/.test(file)).sort()
  const expected = (dir) => ['cli', 'github', 'policy'].map((name) =>
    join(home, dir, 'skills', 'poteto-mode', 'scripts', 'watch-pr', `${name}.test.ts`))
  const shared = expected('.agents')
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(syncHosts({ home, hosts }).skipped, [])
    assert.deepEqual(installed(), [...shared, ...expected('.claude')])
  }
  for (const host of hosts) {
    assert.deepEqual(removeHosts({ home, hosts: [host] }).keptModified, [])
    assert.deepEqual(installed(), host === 'antigravity' ? [] : shared)
  }
})

test('symlink/junction refusal keeps external target untouched and counts 58 remaining openai.yaml files', (t) => {
  const home = makeTempHome(t)
  const extDir = join(home, 'external-why')
  const linkDir = join(home, '.agents', 'skills', 'why')
  mkdirSync(extDir, { recursive: true })
  mkdirSync(join(home, '.agents', 'skills'), { recursive: true })
  writeFileSync(join(extDir, 'SKILL.md'), '# external\n', 'utf8')
  symlinkSync(extDir, linkDir, process.platform === 'win32' ? 'junction' : 'dir')
  assert.equal(lstatSync(linkDir).isSymbolicLink(), true)

  const syncRes = syncHosts({ home, hosts: ['codex', 'antigravity'] })
  assert.equal(syncRes.ok, true)
  assert.ok(syncRes.skipped.some((s) => s.reason === 'symlink_refused'))
  assert.equal(readFileSync(join(extDir, 'SKILL.md'), 'utf8'), '# external\n')

  const yamls = walkFiles(join(home, '.agents', 'skills')).filter((p) => p.replaceAll('\\', '/').endsWith('/agents/openai.yaml'))
  assert.equal(yamls.length, 58)

  const rmRes = removeHosts({ home, hosts: ['codex', 'antigravity'] })
  assert.equal(rmRes.ok, true)
  assert.equal(readFileSync(join(extDir, 'SKILL.md'), 'utf8'), '# external\n')
})

test('sameEntry and case-insensitive alias detection protect differently-cased unmanaged files', (t) => {
  const home = makeTempHome(t)
  const skillsDir = join(home, '.agents', 'skills')
  const upperDir = join(skillsDir, 'Teach')
  const upperFile = join(upperDir, 'SKILL.md')
  mkdirSync(upperDir, { recursive: true })
  writeFileSync(upperFile, '# user Teach\n', 'utf8')

  const lowerFile = join(skillsDir, 'teach', 'SKILL.md')
  const alias = findExistingCaseAlias(lowerFile, { stopRoot: skillsDir, caseInsensitive: true })
  assert.ok(alias)
  assert.equal(sameEntry(upperFile, upperFile, { caseInsensitive: true }), true)
  assert.equal(sameEntry(upperFile, lowerFile, { caseInsensitive: true }), true)

  if (process.platform === 'win32' || process.platform === 'darwin') {
    const syncRes = syncHosts({ home, hosts: ['codex'] })
    assert.equal(syncRes.ok, true)
    assert.ok(syncRes.skipped.some((s) => s.reason === 'existing_unmanaged_file' && /teach\/SKILL\.md$/i.test(s.path)))
    assert.equal(readFileSync(upperFile, 'utf8'), '# user Teach\n')
  }
})

test('symmetric remove preserves shared files, unmanaged files, and user-modified files', (t) => {
  const home = makeTempHome(t)
  const unmanaged = join(home, '.agents', 'skills', 'teach', 'SKILL.md')
  mkdirSync(join(home, '.agents', 'skills', 'teach'), { recursive: true })
  writeFileSync(unmanaged, '# custom teach\n', 'utf8')

  assert.equal(syncHosts({ home, hosts: ['codex', 'antigravity'] }).ok, true)
  const edited = join(home, '.agents', 'skills', 'unslop', 'SKILL.md')
  writeFileSync(edited, '# user edited unslop\n', 'utf8')

  const rmCodex = removeHosts({ home, hosts: ['codex'] })
  assert.equal(rmCodex.ok, true)
  assert.equal(existsSync(join(home, '.codex', 'agents', 'poteto-agent.toml')), false)
  assert.equal(existsSync(join(home, '.agents', 'skills', 'arena', 'agents', 'openai.yaml')), false)
  assert.equal(existsSync(join(home, '.agents', 'skills', 'poteto-mode', 'SKILL.md')), true)
  assert.ok(rmCodex.keptSharedFiles >= 170)

  const rmAgy = removeHosts({ home, hosts: ['antigravity'] })
  assert.equal(rmAgy.ok, true)
  assert.equal(existsSync(join(home, '.agents', 'skills', 'poteto-mode', 'SKILL.md')), false)
  assert.equal(readFileSync(unmanaged, 'utf8'), '# custom teach\n')
  assert.equal(readFileSync(edited, 'utf8'), '# user edited unslop\n')
  assert.ok(rmAgy.keptModified.length >= 1)

  const rmMissing = removeHosts({ home, hosts: ['claude'] })
  assert.equal(rmMissing.ok, false)
  assert.equal(rmMissing.code, 'not_installed')
})

test('legacy directories and markers block sync until confirmed cleanup', (t) => {
  const home = makeTempHome(t)
  const legacy1 = join(home, '.parkth1026-pstack-orca')
  const legacy2 = join(home, '.pstack-orca')
  const markerDir = join(home, '.codex', 'skills', 'poteto-mode')
  mkdirSync(legacy1, { recursive: true })
  mkdirSync(legacy2, { recursive: true })
  mkdirSync(markerDir, { recursive: true })
  writeFileSync(join(legacy1, '.hosts.json'), '{}', 'utf8')
  writeFileSync(join(legacy2, 'pstack-models.md'), '# old', 'utf8')
  writeFileSync(join(markerDir, '.parkth1026-pstack-orca.json'), '{}', 'utf8')

  const blocked = syncHosts({ home, hosts: ['codex'] })
  assert.equal(blocked.ok, false)
  assert.equal(blocked.code, 'legacy_detected')
  assert.equal(blocked.paths.length, 3)

  const unconfirmed = cleanupLegacy({ home, confirm: false })
  assert.equal(unconfirmed.ok, false)
  assert.equal(unconfirmed.code, 'confirmation_required')

  const cleaned = cleanupLegacy({ home, confirm: true })
  assert.equal(cleaned.ok, true)
  assert.equal(existsSync(legacy1), false)
  assert.equal(existsSync(legacy2), false)
  assert.equal(existsSync(markerDir), false)

  assert.equal(syncHosts({ home, hosts: ['codex'] }).ok, true)
})

function makeTemplate1Gateway(releaseRoot) {
  return [
    '---',
    'name: pstack-orca',
    'description: "In Orca, use the community pstack port when explicitly asked for pstack-orca. Accept an agent ID, a skill name and a goal."',
    'disable-model-invocation: true',
    '---',
    '',
    'Use this entry only in Orca. Determine your actual Orca agent ID. Stop if unknown or different from the requested ID.',
    'Use poteto-help when no skill was named, setup-pstack for setup, or poteto-mode for a coding goal.',
    'Use only lowercase agent and skill IDs with letters, digits and hyphens. Never put a goal into the command.',
    `Run node "${releaseRoot}/runtime/check.mjs" <actual-host> <skill-name> from the task directory.`,
    'Stop on failure, a different host, a different gateway path or a different release.',
    "Read the returned adapter and then the returned path in full. Follow them for the user's goal.",
    'Check each nested skill and role separately. Never substitute a same-name skill or role from another installation.',
    '',
  ].join('\n')
}

function makeTemplate2Gateway(baseRoot) {
  return [
    '---',
    'name: pstack-orca',
    'description: "Use the community pstack port when explicitly asked for pstack-orca."',
    'disable-model-invocation: true',
    '---',
    '',
    'Replace <skill-name> with the requested lowercase skill name using only letters, digits and hyphens. Use poteto-help for help, setup-pstack for setup or poteto-mode for a coding goal. Never include the goal in the command.',
    `From the task directory run \`node "${baseRoot}/entry.mjs" <skill-name>\` alone. Stop on failure, mismatched entry or host, or authority other than execution.`,
    'Read the returned adapter first, then the private instructions at the returned path in full. Do not reload an already imported source. Resolve links from that file.',
    'Check each nested skill and role separately with the same command and its own name (role:<name> for roles). Stop on a release change. Keep role checks separate from model selection. Never substitute another installation.',
    '',
  ].join('\n')
}

test('unmarked Template 1 orphaned legacy gateways are report-only advisories and never block sync or get deleted', (t) => {
  const home = makeTempHome(t)
  const standardBody = makeTemplate1Gateway('/Users/example-user/.parkth1026-pstack-orca/releases/0.6.0')
  const apostropheBody = makeTemplate1Gateway("X:/O'Connor/.parkth1026-pstack-orca/releases/0.6.0")
  const crlfBody = standardBody.replace(/\n/g, '\r\n')

  const standardFile = join(home, '.agents', 'skills', 'pstack-orca', 'SKILL.md')
  const apostropheFile = join(home, '.kiro', 'skills', 'pstack-orca', 'SKILL.md')
  const crlfFile = join(home, '.continue', 'skills', 'pstack-orca', 'SKILL.md')
  for (const [file, content] of [
    [standardFile, standardBody],
    [apostropheFile, apostropheBody],
    [crlfFile, crlfBody],
  ]) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content, 'utf8')
  }

  const expected = [standardFile, apostropheFile, crlfFile].map((p) => p.replaceAll('\\', '/')).sort()
  const st = statusReport({ home })
  assert.equal(st.ok, true)
  assert.equal(st.legacy.detected, false)
  assert.deepEqual(st.legacy.paths, [])
  assert.deepEqual(st.legacy.advisoryPaths.sort(), expected)

  const cliStatus = runInstallCli(home, 'status')
  assert.equal(cliStatus.status, 0, cliStatus.stderr)
  assert.match(cliStatus.stdout, /Legacy:\s+none/)
  assert.match(cliStatus.stdout, /Advisory:.*manual review and removal \(never auto-deleted\)/)
  for (const p of expected) assert.ok(cliStatus.stdout.includes(p))

  const synced = syncHosts({ home, hosts: ['codex'] })
  assert.equal(synced.ok, true)

  const cleaned = cleanupLegacy({ home, confirm: true })
  assert.equal(cleaned.ok, true)
  assert.deepEqual(cleaned.removedPaths, [])
  assert.equal(readFileSync(standardFile, 'utf8'), standardBody)
  assert.equal(readFileSync(apostropheFile, 'utf8'), apostropheBody)
  assert.equal(readFileSync(crlfFile, 'utf8'), crlfBody)
})

test('unmarked Template 2 (entry.mjs) orphaned legacy gateways are report-only advisories and never get deleted', (t) => {
  const home = makeTempHome(t)
  const standardBody = makeTemplate2Gateway('/Users/example-user/.parkth1026-pstack-orca')
  const apostropheBody = makeTemplate2Gateway("X:/O'Connor/.pstack-orca")

  const standardFile = join(home, '.agents', 'skills', 'pstack-orca', 'SKILL.md')
  const apostropheFile = join(home, '.augment', 'skills', 'pstack-orca', 'SKILL.md')
  for (const [file, content] of [
    [standardFile, standardBody],
    [apostropheFile, apostropheBody],
  ]) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content, 'utf8')
  }

  const expected = [standardFile, apostropheFile].map((p) => p.replaceAll('\\', '/')).sort()
  const st = statusReport({ home })
  assert.equal(st.ok, true)
  assert.equal(st.legacy.detected, false)
  assert.deepEqual(st.legacy.paths, [])
  assert.deepEqual(st.legacy.advisoryPaths.sort(), expected)

  assert.equal(syncHosts({ home, hosts: ['codex'] }).ok, true)
  const cleaned = cleanupLegacy({ home, confirm: true })
  assert.equal(cleaned.ok, true)
  assert.deepEqual(cleaned.removedPaths, [])
  assert.equal(readFileSync(standardFile, 'utf8'), standardBody)
  assert.equal(readFileSync(apostropheFile, 'utf8'), apostropheBody)
})

test('custom pstack-orca skills quoting legacy commands or relative/map paths trigger neither legacy paths nor advisories', (t) => {
  const home = makeTempHome(t)
  const template1 = makeTemplate1Gateway('/Users/example-user/.parkth1026-pstack-orca/releases/0.6.0')
  const cases = [
    [
      join(home, '.agents', 'skills', 'pstack-orca', 'SKILL.md'),
      [
        '---',
        'name: pstack-orca',
        'description: Warning note for teammates',
        '---',
        '',
        'Do not run old gateway commands:',
        '```sh',
        'node "/Users/example-user/.parkth1026-pstack-orca/releases/0.6.0/runtime/check.mjs" <actual-host> <skill-name>',
        'node "/Users/example-user/.parkth1026-pstack-orca/entry.mjs" <skill-name>',
        '```',
        '',
      ].join('\n'),
    ],
    [
      join(home, '.claude', 'skills', 'pstack-orca', 'SKILL.md'),
      '---\nname: pstack-orca\ndescription: custom relative runner\n---\n\nRun node "./runtime/check.mjs" codex why\n',
    ],
    [
      join(home, '.trae-cn', 'skills', 'pstack-orca', 'SKILL.md'),
      '---\nname: pstack-orca\ndescription: custom source map reference\n---\n\nRun node "./runtime/check.mjs.map" codex why\n',
    ],
    [
      join(home, '.kiro', 'skills', 'pstack-orca', 'SKILL.md'),
      makeTemplate1Gateway('.'),
    ],
    [
      join(home, '.continue', 'skills', 'pstack-orca', 'SKILL.md'),
      template1.replace('/runtime/check.mjs"', '/runtime/check.mjs.map"'),
    ],
    [
      join(home, '.openclaude', 'skills', 'pstack-orca', 'SKILL.md'),
      `${template1}\nExtra custom note.\n`,
    ],
    [
      join(home, '.agents', 'skills', 'my-audit', 'SKILL.md'),
      template1,
    ],
  ]

  for (const [file, content] of cases) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content, 'utf8')
  }

  const extDir = join(home, 'external-gateway')
  const linkedDir = join(home, '.codex', 'skills', 'pstack-orca')
  mkdirSync(extDir, { recursive: true })
  mkdirSync(join(home, '.codex', 'skills'), { recursive: true })
  writeFileSync(join(extDir, 'SKILL.md'), template1, 'utf8')
  symlinkSync(extDir, linkedDir, process.platform === 'win32' ? 'junction' : 'dir')

  const st = statusReport({ home })
  assert.equal(st.ok, true)
  assert.equal(st.legacy.detected, false)
  assert.deepEqual(st.legacy.paths, [])
  assert.deepEqual(st.legacy.advisoryPaths, [])

  const cleaned = cleanupLegacy({ home, confirm: true })
  assert.equal(cleaned.ok, true)
  assert.deepEqual(cleaned.removedPaths, [])
  for (const [file, content] of cases) assert.equal(readFileSync(file, 'utf8'), content)
  assert.equal(readFileSync(join(extDir, 'SKILL.md'), 'utf8'), template1)
})

test('marked and directory-backed legacy installs still block sync and get removed while co-existing unmarked orphan gateways stay untouched', (t) => {
  const home = makeTempHome(t)
  const legacyDir = join(home, '.parkth1026-pstack-orca')
  const markedDir = join(home, '.codex', 'skills', 'poteto-mode')
  const orphanFile = join(home, '.agents', 'skills', 'pstack-orca', 'SKILL.md')
  const orphanBody = makeTemplate1Gateway('/Users/example-user/.parkth1026-pstack-orca/releases/0.6.0')

  mkdirSync(legacyDir, { recursive: true })
  mkdirSync(markedDir, { recursive: true })
  mkdirSync(dirname(orphanFile), { recursive: true })
  writeFileSync(join(legacyDir, '.hosts.json'), '{}', 'utf8')
  writeFileSync(join(markedDir, '.parkth1026-pstack-orca.json'), '{}', 'utf8')
  writeFileSync(orphanFile, orphanBody, 'utf8')

  const before = statusReport({ home })
  assert.equal(before.legacy.detected, true)
  assert.equal(before.legacy.paths.length, 2)
  assert.deepEqual(before.legacy.advisoryPaths, [orphanFile.replaceAll('\\', '/')])

  const blocked = syncHosts({ home, hosts: ['codex'] })
  assert.equal(blocked.ok, false)
  assert.equal(blocked.code, 'legacy_detected')
  assert.equal(blocked.paths.length, 2)

  const cleaned = cleanupLegacy({ home, confirm: true })
  assert.equal(cleaned.ok, true)
  assert.equal(existsSync(legacyDir), false)
  assert.equal(existsSync(markedDir), false)
  assert.equal(readFileSync(orphanFile, 'utf8'), orphanBody)

  const after = statusReport({ home })
  assert.equal(after.legacy.detected, false)
  assert.deepEqual(after.legacy.paths, [])
  assert.deepEqual(after.legacy.advisoryPaths, [orphanFile.replaceAll('\\', '/')])
  assert.equal(syncHosts({ home, hosts: ['codex'] }).ok, true)
})

async function withUnreadableFile(t, filePath, fn) {
  if (process.platform === 'win32') {
    const child = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '$fs = [System.IO.File]::Open($env:LOCK_TARGET, [System.IO.FileMode]::Open, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None); try { [Console]::Out.WriteLine("LOCKED"); [Console]::Out.Flush(); [Console]::In.ReadLine() | Out-Null } finally { $fs.Dispose() }',
      ],
      { env: { ...process.env, LOCK_TARGET: filePath }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }
    )
    t.after(() => {
      if (child.exitCode === null) child.kill()
    })
    await new Promise((resolve, reject) => {
      let out = ''
      let err = ''
      child.stdout.on('data', (chunk) => {
        out += chunk.toString('utf8')
        if (out.includes('LOCKED')) resolve()
      })
      child.stderr.on('data', (chunk) => { err += chunk.toString('utf8') })
      child.once('error', reject)
      child.once('exit', (code) => {
        if (!out.includes('LOCKED')) reject(new Error(`lock helper exited ${code}: ${err.trim()}`))
      })
    })
    try {
      await fn()
    } finally {
      if (child.exitCode === null) {
        const closed = new Promise((resolve) => child.once('exit', resolve))
        child.stdin.end('\n')
        await closed
      }
    }
    return
  }
  if (process.getuid?.() === 0) return t.skip('root ignores chmod 000')
  chmodSync(filePath, 0o000)
  t.after(() => {
    try { chmodSync(filePath, 0o644) } catch {}
  })
  try {
    await fn()
  } finally {
    chmodSync(filePath, 0o644)
  }
}

test('locked or unreadable unmarked pstack-orca/SKILL.md never breaks status, sync, or cleanup-legacy', async (t) => {
  const home = makeTempHome(t)
  const orphanFile = join(home, '.agents', 'skills', 'pstack-orca', 'SKILL.md')
  const orphanBody = makeTemplate1Gateway('/Users/example-user/.parkth1026-pstack-orca/releases/0.6.0')
  mkdirSync(dirname(orphanFile), { recursive: true })
  writeFileSync(orphanFile, orphanBody, 'utf8')

  await withUnreadableFile(t, orphanFile, async () => {
    assert.throws(() => readFileSync(orphanFile, 'utf8'), (err) => ['EBUSY', 'EACCES', 'EPERM'].includes(err.code))

    const st = runInstallCli(home, 'status', '--json')
    assert.equal(st.status, 0, st.stderr)
    const stJson = JSON.parse(st.stdout)
    assert.equal(stJson.ok, true)
    assert.equal(stJson.legacy.detected, false)
    assert.deepEqual(stJson.legacy.paths, [])
    assert.deepEqual(stJson.legacy.advisoryPaths, [])

    const synced = runInstallCli(home, 'sync', '--hosts', 'codex', '--json')
    assert.equal(synced.status, 0, synced.stderr)
    assert.equal(JSON.parse(synced.stdout).ok, true)

    const cleaned = runInstallCli(home, 'cleanup-legacy', '--confirm', '--json')
    assert.equal(cleaned.status, 0, cleaned.stderr)
    const cleanedJson = JSON.parse(cleaned.stdout)
    assert.equal(cleanedJson.ok, true)
    assert.deepEqual(cleanedJson.removedPaths, [])
  })

  assert.equal(readFileSync(orphanFile, 'utf8'), orphanBody)
})

test('saveRouting validates sparse and legacy inputs, preserves key order, and rejects mixed or invalid arguments', (t) => {
  const home = makeTempHome(t)
  const configPath = join(home, '.config', 'pstack-orca', 'config.json')

  assert.equal(saveRouting({ home, worker: '../bad', reviewers: [], judge: 'auto' }).code, 'invalid_config')
  assert.equal(saveRouting({ home, worker: 'current', reviewers: ['Bad_ID'], judge: 'auto' }).code, 'invalid_config')
  assert.equal(saveRouting({ home, routing: { code: { agent: 'claude', effort: 'high' } } }).code, 'invalid_config')
  assert.equal(saveRouting({ home, routing: {}, worker: 'codex' }).code, 'invalid_config')
  assert.equal(existsSync(configPath), false)

  const legacySaved = saveRouting({ home, worker: 'current', reviewers: ['claude'], judge: 'auto' })
  assert.equal(legacySaved.ok, true)
  assert.deepEqual(legacySaved.routing, { reviewers: [{ agent: 'claude' }] })

  const sparse = {
    code: { agent: 'claude', model: 'opus' },
    reviewers: [
      { agent: 'claude', model: 'fable', effort: 'high' },
      { agent: 'claude', model: 'opus', effort: 'high' },
    ],
  }
  const saved = saveRouting({ home, routing: sparse })
  assert.equal(saved.ok, true)
  assert.deepEqual(saved.routing, sparse)

  const disk = JSON.parse(readFileSync(configPath, 'utf8'))
  assert.deepEqual(disk.routing, sparse)
  assert.deepEqual(Object.keys(disk), ['version', 'routing'])
  assert.equal(existsSync(join(home, '.config', 'pstack-orca', 'install-state.json')), false)

  assert.equal(syncHosts({ home, hosts: ['unknown'] }).code, 'invalid_hosts')
})

for (const action of ['sync', 'autoResyncIfNeeded']) {
  test(`${action} migrates legacy worker routing on disk`, (t) => {
    const home = makeTempHome(t)
    const hosts = ['codex']
    assert.equal(syncHosts({ home, hosts }).ok, true)
    const configPath = join(home, '.config', 'pstack-orca', 'config.json')
    const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
    const config = JSON.parse(readFileSync(configPath, 'utf8'))
    const state = JSON.parse(readFileSync(statePath, 'utf8'))
    state.pluginVersion = '0.6.0'
    config.routing = { worker: 'codex', reviewers: ['claude'], judge: 'claude' }
    writeFileSync(configPath, JSON.stringify(config))
    writeFileSync(statePath, JSON.stringify(state))

    const expected = {
      code: { agent: 'codex' },
      judgment: { agent: 'codex' },
      swarm: { agent: 'codex' },
      reviewers: [{ agent: 'claude' }],
      judge: [{ agent: 'claude' }],
    }
    assert.deepEqual(statusReport({ home }).routing, expected)
    assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')).routing, config.routing)

    const result = action === 'sync' ? syncHosts({ home, hosts }) : autoResyncIfNeeded({ home })
    assert.deepEqual(result.synced, hosts)
    assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')).routing, expected)
  })
}

test('hand-broken routing runs as default, reports routingError, survives sync/remove/autoResync, and clears on saveRouting', (t) => {
  const home = makeTempHome(t)
  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  const broken = { code: { agent: 'claude' }, reviewer: [{ agent: 'codex' }] }

  assert.equal(syncHosts({ home, hosts: ['codex'] }).ok, true)
  const cfg = JSON.parse(readFileSync(configPath, 'utf8'))
  const state = JSON.parse(readFileSync(statePath, 'utf8'))
  cfg.routing = broken
  state.pluginVersion = '0.6.0'
  writeFileSync(configPath, JSON.stringify(cfg, null, 2), 'utf8')
  writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8')

  const st = statusReport({ home })
  assert.equal(st.ok, true)
  assert.deepEqual(st.routing, {})
  assert.match(st.routingError, /reviewer/)

  const resync = autoResyncIfNeeded({ home })
  assert.equal(resync.ok, true)
  assert.equal(resync.autoResynced, true)
  assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')).routing, broken)

  assert.equal(syncHosts({ home, hosts: ['codex'] }).ok, true)
  assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')).routing, broken)

  assert.equal(removeHosts({ home, hosts: ['codex'] }).ok, true)
  assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')).routing, broken)

  assert.equal(saveRouting({ home, routing: { code: { agent: 'claude' } } }).ok, true)
  assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')).routing, { code: { agent: 'claude' } })
  assert.equal(statusReport({ home }).routingError, undefined)
})

test('malformed JSON in config.json or install-state.json returns invalid_config across all operations without overwriting disk', (t) => {
  for (const name of ['config.json', 'install-state.json']) {
    const home = makeTempHome(t)
    const targetPath = join(home, '.config', 'pstack-orca', name)
    const raw = '{ "version": 1, "broken": { bad json '
    mkdirSync(dirname(targetPath), { recursive: true })
    writeFileSync(targetPath, raw, 'utf8')

    for (const res of [
      statusReport({ home }),
      syncHosts({ home, hosts: ['claude'] }),
      removeHosts({ home, hosts: ['claude'] }),
      saveRouting({ home, routing: {} }),
      autoResyncIfNeeded({ home }),
    ]) {
      assert.equal(res.ok, false)
      assert.equal(res.code, 'invalid_config')
      assert.equal(readFileSync(targetPath, 'utf8'), raw)
    }
  }
})

test('CLI save-routing supports --routing-file, --reset, legacy flags, rejects mixed flags, and formats human output', (t) => {
  const home = makeTempHome(t)
  const routingFile = join(home, 'routing.json')
  writeFileSync(
    routingFile,
    JSON.stringify({
      code: { agent: 'claude', model: 'opus' },
      reviewers: [
        { agent: 'claude', model: 'fable', effort: 'high' },
        { agent: 'codex' },
      ],
    }),
    'utf8'
  )

  const fromFile = runInstallCli(home, 'save-routing', '--routing-file', routingFile)
  assert.equal(fromFile.status, 0, fromFile.stderr)
  assert.match(fromFile.stdout, /Saved routing: code=claude\/opus \| reviewers=claude\/fable\/high,codex \| others default/)

  const mixed = runInstallCli(home, 'save-routing', '--routing-file', routingFile, '--worker', 'codex')
  assert.equal(mixed.status, 1)
  assert.match(mixed.stderr, /ERROR \[invalid_config\]/)

  const mixedReset = runInstallCli(home, 'save-routing', '--reset', '--judge', 'auto')
  assert.equal(mixedReset.status, 1)
  assert.match(mixedReset.stderr, /ERROR \[invalid_config\]/)

  const legacyRes = runInstallCli(home, 'save-routing', '--worker', 'codex', '--reviewers', 'claude,antigravity', '--judge', 'auto')
  assert.equal(legacyRes.status, 0, legacyRes.stderr)
  assert.match(legacyRes.stdout, /Saved routing: code=codex \| judgment=codex \| swarm=codex \| reviewers=claude,antigravity \| others default/)

  const resetRes = runInstallCli(home, 'save-routing', '--reset')
  assert.equal(resetRes.status, 0, resetRes.stderr)
  assert.match(resetRes.stdout, /Saved routing: all default/)

  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const cfg = JSON.parse(readFileSync(configPath, 'utf8'))
  cfg.routing = { reviewer: [{ agent: 'codex' }] }
  writeFileSync(configPath, JSON.stringify(cfg, null, 2), 'utf8')
  const brokenHuman = runInstallCli(home, 'status')
  assert.equal(brokenHuman.status, 0)
  assert.match(brokenHuman.stdout, /Routing:\s+all default \(ignored invalid routing: .*reviewer.*\)/)
})

test('saveRouting and CLI persist per-slot reviewer fallback chains, canonicalize 1-seat slots, and reject malformed slots fail-closed', (t) => {
  const home = makeTempHome(t)
  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const routingFile = join(home, 'slot-routing.json')
  const badFile = join(home, 'bad-slot-routing.json')
  writeFileSync(
    routingFile,
    JSON.stringify({
      judge: [{ agent: 'codex' }],
      reviewers: [
        [{ agent: 'codex' }],
        [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus', effort: 'high' }],
      ],
    }),
    'utf8'
  )
  writeFileSync(
    badFile,
    JSON.stringify({
      reviewers: [{ agent: 'codex' }, []],
    }),
    'utf8'
  )

  const saved = runInstallCli(home, 'save-routing', '--routing-file', routingFile)
  assert.equal(saved.status, 0, saved.stderr)
  assert.match(saved.stdout, /Saved routing: reviewers=codex,antigravity>claude\/opus\/high \| judge=codex \| others default/)

  const onDisk = JSON.parse(readFileSync(configPath, 'utf8'))
  assert.deepEqual(onDisk, {
    version: 1,
    routing: {
      judge: [{ agent: 'codex' }],
      reviewers: [
        { agent: 'codex' },
        [{ agent: 'antigravity' }, { agent: 'claude', model: 'opus', effort: 'high' }],
      ],
    },
  })
  assert.deepEqual(statusReport({ home }).routing, onDisk.routing)

  const beforeBad = readFileSync(configPath, 'utf8')
  const rejected = runInstallCli(home, 'save-routing', '--routing-file', badFile)
  assert.equal(rejected.status, 1)
  assert.match(rejected.stderr, /ERROR \[invalid_config\]/)
  assert.equal(readFileSync(configPath, 'utf8'), beforeBad)
})

test('CLI save-routing and disk status reject empty-key-first unsupported fields without altering prior files', (t) => {
  const home = makeTempHome(t)
  assert.equal(syncHosts({ home, hosts: ['codex'] }).ok, true)

  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  const validFile = join(home, 'valid-routing.json')
  writeFileSync(
    validFile,
    JSON.stringify({
      judge: [{ agent: 'codex' }],
      reviewers: [{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: 'claude' }]],
    }),
    'utf8'
  )
  assert.equal(runInstallCli(home, 'save-routing', '--routing-file', validFile, '--json').status, 0)

  const priorConfigBytes = readFileSync(configPath)
  const priorStateBytes = readFileSync(statePath)

  const invalidCases = [
    '{"":1}',
    '{"":1,"bad":true}',
    '{"":1,"__proto__":{}}',
    '{"":1,"constructor":{}}',
    '{"code":{"":1,"agent":"claude"}}',
    '{"code":{"":1,"bad":true,"agent":"claude"}}',
    '{"code":{"":1,"__proto__":{},"agent":"claude"}}',
    '{"code":{"":1,"constructor":{},"agent":"claude"}}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":1,"agent":"claude"}]]}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":1,"bad":true,"agent":"claude"}]]}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":true,"agent":"claude","__proto__":{}}]]}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":1,"constructor":{},"agent":"claude"}]]}',
  ]

  for (let i = 0; i < invalidCases.length; i += 1) {
    const badPath = join(home, `empty-key-${i}.json`)
    writeFileSync(badPath, invalidCases[i], 'utf8')
    const res = runInstallCli(home, 'save-routing', '--routing-file', badPath, '--json')
    assert.equal(res.status, 1, invalidCases[i])
    const body = JSON.parse(res.stdout)
    assert.equal(body.ok, false, invalidCases[i])
    assert.equal(body.code, 'invalid_config', invalidCases[i])
    assert.deepEqual(readFileSync(configPath), priorConfigBytes, invalidCases[i])
    assert.deepEqual(readFileSync(statePath), priorStateBytes, invalidCases[i])
  }

  for (const rawRouting of [
    '{"":1,"__proto__":{}}',
    '{"code":{"":1,"constructor":{},"agent":"claude"}}',
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"":true,"agent":"claude","__proto__":{}}]]}',
  ]) {
    const rawDisk = `{"version":1,"routing":${rawRouting}}`
    writeFileSync(configPath, rawDisk, 'utf8')
    const st = runInstallCli(home, 'status', '--json')
    assert.equal(st.status, 0, st.stderr)
    const stJson = JSON.parse(st.stdout)
    assert.equal(stJson.ok, true)
    assert.deepEqual(stJson.routing, {})
    assert.match(stJson.routingError, /Unsupported/)

    const synced = syncHosts({ home, hosts: ['codex'] })
    assert.equal(synced.ok, true)
    assert.equal(readFileSync(configPath, 'utf8'), rawDisk)
  }
})

test('CLI save-routing and disk status handle non-coercible objects without TypeError and preserve disk files', (t) => {
  const home = makeTempHome(t)
  assert.equal(syncHosts({ home, hosts: ['codex'] }).ok, true)

  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  const validFile = join(home, 'valid-routing.json')
  writeFileSync(
    validFile,
    JSON.stringify({
      judge: [{ agent: 'codex' }],
      reviewers: [{ agent: 'codex' }, [{ agent: 'antigravity' }, { agent: 'claude' }]],
    }),
    'utf8'
  )
  assert.equal(runInstallCli(home, 'save-routing', '--routing-file', validFile, '--json').status, 0)

  const priorConfigBytes = readFileSync(configPath)
  const priorStateBytes = readFileSync(statePath)

  const badObjects = [
    '{"toString":0}',
    '{"valueOf":0,"toString":null}',
  ]
  const invalidCases = badObjects.flatMap((bad) => [
    `{"code":{"agent":${bad}}}`,
    `{"code":{"agent":"codex","model":${bad}}}`,
    `{"code":{"agent":"codex","model":"gpt-5.4","effort":${bad}}}`,
    `{"reviewers":[{"agent":${bad}}]}`,
    `{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"agent":${bad}}]]}`,
    `{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"agent":"claude","model":${bad}}]]}`,
    `{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"agent":"claude","model":"opus","effort":${bad}}]]}`,
    `{"worker":${bad},"reviewers":[],"judge":"auto"}`,
    `{"worker":"current","reviewers":[${bad}],"judge":"auto"}`,
    `{"worker":"current","reviewers":[],"judge":${bad}}`,
  ])

  for (let i = 0; i < invalidCases.length; i += 1) {
    const badPath = join(home, `non-coercible-${i}.json`)
    writeFileSync(badPath, invalidCases[i], 'utf8')
    const res = runInstallCli(home, 'save-routing', '--routing-file', badPath, '--json')
    assert.equal(res.status, 1, invalidCases[i])
    const body = JSON.parse(res.stdout)
    assert.equal(body.ok, false, invalidCases[i])
    assert.equal(body.code, 'invalid_config', invalidCases[i])
    assert.deepEqual(readFileSync(configPath), priorConfigBytes, invalidCases[i])
    assert.deepEqual(readFileSync(statePath), priorStateBytes, invalidCases[i])
  }

  for (const rawRouting of [
    '{"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"agent":{"toString":0}}]]}',
    '{"reviewers":[{"agent":{"valueOf":0,"toString":null}}]}',
    '{"code":{"agent":"codex","model":{"toString":0}}}',
    '{"code":{"agent":"codex","model":"gpt-5.4","effort":{"valueOf":0,"toString":null}}}',
    '{"worker":{"toString":0},"reviewers":[],"judge":"auto"}',
  ]) {
    const rawDisk = `{"version":1,"routing":${rawRouting}}`
    writeFileSync(configPath, rawDisk, 'utf8')
    const st = runInstallCli(home, 'status', '--json')
    assert.equal(st.status, 0, st.stderr)
    const stJson = JSON.parse(st.stdout)
    assert.equal(stJson.ok, true)
    assert.deepEqual(stJson.routing, {})
    assert.match(stJson.routingError, /Invalid/)

    const syncCli = runInstallCli(home, 'sync', '--hosts', 'codex', '--json')
    assert.equal(syncCli.status, 0, syncCli.stderr)
    assert.equal(readFileSync(configPath, 'utf8'), rawDisk)
  }
})

function installedFixture(t, hosts = ['codex']) {
  const home = makeTempHome(t)
  assert.deepEqual(syncHosts({ home, hosts }).skipped, [])
  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  const readConfig = () => JSON.parse(readFileSync(configPath, 'utf8'))
  const readState = () => JSON.parse(readFileSync(statePath, 'utf8'))
  const config = readConfig()
  const state = readState()
  const save = () => {
    writeFileSync(configPath, JSON.stringify(config))
    writeFileSync(statePath, JSON.stringify(state))
  }
  const skill = (name) => join(home, '.agents', 'skills', name, 'SKILL.md').replaceAll('\\', '/')
  return { home, config, state, read: readState, readConfig, readState, save, skill }
}

test('same-version activation persists valid legacy routing exactly once for installed hosts', (t) => {
  const { home, config, state, readConfig, save } = installedFixture(t)
  config.routing = { worker: 'codex', reviewers: ['claude'], judge: 'claude' }
  save()
  const expected = statusReport({ home }).routing
  assert.equal(expected.code.agent, 'codex')
  assert.deepEqual(readConfig(), config)
  assert.deepEqual(autoResyncIfNeeded({ home }).synced, ['codex'])
  assert.deepEqual(readConfig(), { ...config, routing: expected })
  assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')

  config.routing.worker = 'bad id'
  save()
  assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')
  assert.deepEqual(readConfig(), config)
  config.routing.worker = 'codex'
  state.installed = {}
  save()
  assert.equal(autoResyncIfNeeded({ home }).reason, 'no_hosts')
  assert.deepEqual(readConfig(), config)
})

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')

for (const hosts of [['codex', 'antigravity'], ['antigravity', 'codex']]) {
  test('single-host upgrade refreshes both owners with ' + hosts[0] + ' installed first', (t) => {
    const { home, state, read, save, skill } = installedFixture(t, hosts)
    const path = skill('pstack-autopilot')
    const desired = readFileSync(path)
    writeFileSync(path, 'previous bundle')
    for (const id of hosts) state.installed[id].files[path] = hash('previous bundle')
    save()
    assert.equal(syncHosts({ home, hosts: ['codex'] }).writtenFiles, 1)
    assert.deepEqual(readFileSync(path), desired)
    for (const id of hosts) assert.equal(read().installed[id].files[path], hash(desired))
    assert.deepEqual(syncHosts({ home, hosts: ['antigravity'] }).skipped, [])
    assert.equal(removeHosts({ home, hosts: ['codex'] }).ok, true)
    assert.equal(existsSync(path), true)
    assert.deepEqual(removeHosts({ home, hosts: ['antigravity'] }).keptModified, [])
    assert.equal(existsSync(path), false)
  })
}

test('interrupted upgrade repairs stale ownership without rewriting the desired bytes', (t) => {
  const hosts = ['codex', 'antigravity']
  const { home, state, read, save, skill } = installedFixture(t, hosts)
  const path = skill('pstack-autopilot')
  const desired = hash(readFileSync(path))
  for (const id of hosts) state.installed[id].files[path] = hash('previous bundle')
  save()
  const result = autoResyncIfNeeded({ home })
  assert.equal(result.writtenFiles, 0)
  assert.deepEqual(result.skipped, [])
  for (const id of hosts) assert.equal(read().installed[id].files[path], desired)
  assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')
})

test('a blocked ancestor allows other updates, settles, and recovers when cleared', (t) => {
  const { home, state, save, skill } = installedFixture(t)
  const blocked = skill('pstack-autopilot')
  const blockedDecisions = join(dirname(blocked), 'decisions.md').replaceAll('\\', '/')
  const missing = skill('teach')
  for (const path of [blocked, blockedDecisions, missing]) {
    delete state.installed.codex.files[path]
    rmSync(path)
  }
  save()
  const parent = dirname(blocked)
  rmdirSync(parent)
  writeFileSync(parent, 'mine')
  const result = autoResyncIfNeeded({ home })
  assert.equal(result.ok, true, result.message)
  assert.deepEqual(
    result.skipped.sort((a, b) => a.path.localeCompare(b.path)),
    [blocked, blockedDecisions]
      .sort((a, b) => a.localeCompare(b))
      .map((path) => ({ path, reason: 'existing_unmanaged_file' }))
  )
  assert.equal(existsSync(missing), true)
  assert.equal(readFileSync(parent, 'utf8'), 'mine')
  assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')
  rmSync(parent)
  assert.equal(autoResyncIfNeeded({ home }).writtenFiles, 2)
  assert.equal(existsSync(blocked), true)
  assert.equal(existsSync(blockedDecisions), true)
  assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')
})

for (const [ancestor, affected, unaffected] of [
  ['.codex', '.codex/agents/poteto-agent.toml', '.agents/skills/teach/SKILL.md'],
  ['.agents', '.agents/skills/teach/SKILL.md', '.codex/agents/poteto-agent.toml'],
  ['.gemini', '.gemini/config/agents/poteto-agent.md', '.codex/agents/poteto-agent.toml'],
  ['.gemini/config', '.gemini/config/agents/poteto-agent.md', '.agents/skills/teach/SKILL.md'],
]) {
  test(`activation settles and recovers from a file at ${ancestor}`, (t) => {
    const home = makeTempHome(t)
    const configPath = join(home, '.config', 'pstack-orca', 'config.json')
    const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
    mkdirSync(dirname(configPath), { recursive: true })
    const installed = { codex: { files: {} }, antigravity: { files: {} } }
    writeFileSync(configPath, JSON.stringify({ version: 1, pluginVersion: 'old', installed }))
    const blocker = join(home, ancestor)
    mkdirSync(dirname(blocker), { recursive: true })
    writeFileSync(blocker, 'mine')

    const first = autoResyncIfNeeded({ home })
    const second = autoResyncIfNeeded({ home })
    assert.deepEqual([first.code ?? first.ok, second.code ?? second.reason], [true, 'up_to_date'])
    const dest = join(home, affected).replaceAll('\\', '/')
    assert.ok(first.skipped.some((s) => s.path === dest && s.reason === 'existing_unmanaged_file'))
    assert.equal(readFileSync(blocker, 'utf8'), 'mine')
    assert.equal(existsSync(join(home, unaffected)), true)
    assert.equal(JSON.parse(readFileSync(statePath, 'utf8')).pluginVersion, PLUGIN_VERSION)
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(configPath, 'utf8'))), ['version', 'routing'])

    rmSync(blocker)
    assert.deepEqual(autoResyncIfNeeded({ home }).skipped, [])
    assert.equal(existsSync(dest), true)
    assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')
  })
}

test('a link above the host directory blocks removal and sync outside home', (t) => {
  const { home } = installedFixture(t)
  const outside = makeTempHome(t)
  const root = join(home, '.codex')
  const role = join('agents', 'poteto-agent.toml')
  mkdirSync(join(outside, 'agents'))
  writeFileSync(join(outside, role), readFileSync(join(root, role)))
  rmSync(root, { recursive: true })
  symlinkSync(outside, root, process.platform === 'win32' ? 'junction' : 'dir')
  const hosts = ['codex']
  assert.equal(removeHosts({ home, hosts }).ok, true)
  assert.equal(existsSync(join(outside, role)), true)
  const result = syncHosts({ home, hosts })
  assert.deepEqual(result.skipped.map((s) => s.reason), ['symlink_refused', 'symlink_refused'])
  assert.deepEqual(walkFiles(outside), [join(outside, role)])
})

test('remove deletes managed files with differently cased home', (t) => {
  const { home, state, read } = installedFixture(t)
  const alias = home.replace('pstack-install-test-', 'PSTACK-INSTALL-TEST-')
  if (!existsSync(alias)) return t.skip('case-sensitive filesystem')
  const files = Object.keys(state.installed.codex.files)
  const result = removeHosts({ home: alias, hosts: ['codex'] })
  assert.equal(result.deletedFiles, files.length)
  assert.deepEqual(result.keptModified, [])
  assert.deepEqual(files.filter((path) => existsSync(path)), [])
  assert.deepEqual(read().installed, {})
})

test('sync deletes retired files with differently cased home', (t) => {
  const { home, state, save, read, skill } = installedFixture(t)
  const alias = home.replace('pstack-install-test-', 'PSTACK-INSTALL-TEST-')
  if (!existsSync(alias)) return t.skip('case-sensitive filesystem')
  const retired = skill('retired')
  mkdirSync(dirname(retired))
  writeFileSync(retired, 'old')
  state.installed.codex.files[retired] = hash('old')
  save()
  assert.deepEqual(syncHosts({ home: alias, hosts: ['codex'] }).skipped, [])
  assert.equal(existsSync(retired), false)
  assert.equal(read().installed.codex.files[retired], undefined)
})

test('equivalent manifest paths neither retrigger activation nor lose modified ownership', (t) => {
  const { home, state, read, save, skill } = installedFixture(t)
  const path = skill('teach')
  const files = state.installed.codex.files
  const expected = files[path]
  const alias = ['win32', 'darwin'].includes(process.platform)
    ? path.replace(/[a-zA-Z]/, (c) => c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())
    : path.replace('/skills/', '/skills/./')
  files[alias] = expected
  delete files[path]
  save()
  assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')
  writeFileSync(path, 'mine')
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(syncHosts({ home, hosts: ['codex'] }).skipped, [{ path, reason: 'user_modified_file' }])
    assert.equal(read().installed.codex.files[path], expected)
  }
  assert.equal(readFileSync(path, 'utf8'), 'mine')
})

test('retired bundle files disappear only after their last owner syncs and only if unchanged', (t) => {
  const hosts = ['codex', 'antigravity']
  const { home, state, read, save, skill } = installedFixture(t, hosts)
  const retired = skill('retired')
  const modified = skill('retired-custom')
  for (const path of [retired, modified]) {
    mkdirSync(dirname(path))
    writeFileSync(path, path === modified ? 'mine' : 'old')
    for (const id of hosts) state.installed[id].files[path] = hash('old')
  }
  save()
  assert.equal(syncHosts({ home, hosts: ['codex'] }).ok, true)
  assert.equal(read().installed.codex.files[retired], undefined)
  assert.equal(readFileSync(retired, 'utf8'), 'old')
  assert.equal(syncHosts({ home, hosts: ['antigravity'] }).ok, true)
  assert.equal(existsSync(retired), false)
  assert.equal(readFileSync(modified, 'utf8'), 'mine')
  assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')
})

test('autoResyncIfNeeded is idempotent and updates drifted unmodified files', (t) => {
  const home = makeTempHome(t)
  assert.equal(autoResyncIfNeeded({ home }).synced, false)
  assert.equal(syncHosts({ home, hosts: ['codex'] }).ok, true)
  assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')

  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  const state = JSON.parse(readFileSync(statePath, 'utf8'))
  state.pluginVersion = '0.6.0'
  writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8')

  const resync = autoResyncIfNeeded({ home })
  assert.equal(resync.ok, true)
  assert.equal(resync.autoResynced, true)
  assert.equal(JSON.parse(readFileSync(statePath, 'utf8')).pluginVersion, PLUGIN_VERSION)
})

test('a new bundle path alone triggers one activation without normalizing saved routing', (t) => {
  const home = makeTempHome(t)
  const hosts = ['antigravity', 'codex']
  assert.deepEqual(syncHosts({ home, hosts }).skipped, [])
  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const state = JSON.parse(readFileSync(statePath, 'utf8'))
  config.routing = { code: [{ agent: 'codex' }] }
  const added = join(home, '.agents', 'skills', 'pstack-autopilot', 'SKILL.md').replaceAll('\\', '/')
  for (const id of hosts) delete state.installed[id].files[added]
  rmSync(added)
  writeFileSync(configPath, JSON.stringify(config))
  writeFileSync(statePath, JSON.stringify(state))

  const result = autoResyncIfNeeded({ home })
  assert.deepEqual(result.synced, hosts)
  assert.equal(result.writtenFiles, 1)
  assert.deepEqual(result.skipped, [])
  const afterConfig = JSON.parse(readFileSync(configPath, 'utf8'))
  const afterState = JSON.parse(readFileSync(statePath, 'utf8'))
  assert.deepEqual(afterConfig.routing, config.routing)
  assert.deepEqual(statusReport({ home }).routing, { code: { agent: 'codex' } })
  for (const id of hosts) assert.ok(afterState.installed[id].files[added])
  assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')
})

test('same-version activation adds missing paths once and leaves conflicts alone', (t) => {
  const home = makeTempHome(t)
  const hosts = ['claude']
  const routing = { code: { agent: 'codex' }, judge: [{ agent: 'claude' }] }
  assert.equal(saveRouting({ home, routing }).ok, true)
  assert.deepEqual(syncHosts({ home, hosts }).skipped, [])
  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  const state = JSON.parse(readFileSync(statePath, 'utf8'))
  const skill = (name) => join(home, '.claude', 'skills', name, 'SKILL.md').replaceAll('\\', '/')
  const files = state.installed.claude.files
  const added = skill('pstack-autopilot')
  const expected = readFileSync(added)
  delete files[added]
  rmSync(added)
  const unmanaged = skill('teach')
  delete files[unmanaged]
  writeFileSync(unmanaged, 'mine')
  const modified = skill('how')
  files[modified] = '0'.repeat(64)
  writeFileSync(modified, 'custom')
  const linked = skill('arena')
  const outside = makeTempHome(t)
  rmSync(dirname(linked), { recursive: true })
  symlinkSync(outside, dirname(linked), process.platform === 'win32' ? 'junction' : 'dir')
  writeFileSync(statePath, JSON.stringify(state))

  const result = autoResyncIfNeeded({ home })
  assert.deepEqual(result.synced, hosts)
  assert.equal(result.writtenFiles, 1)
  assert.deepEqual(result.skipped.sort((a, b) => a.path.localeCompare(b.path)), [
    { path: linked, reason: 'symlink_refused' },
    { path: modified, reason: 'user_modified_file' },
    { path: unmanaged, reason: 'existing_unmanaged_file' },
  ])
  assert.deepEqual(readFileSync(added), expected)
  const afterConfig = JSON.parse(readFileSync(configPath, 'utf8'))
  const afterState = JSON.parse(readFileSync(statePath, 'utf8'))
  assert.deepEqual(Object.keys(afterConfig), ['version', 'routing'])
  assert.deepEqual(afterConfig.routing, routing)
  assert.deepEqual(Object.keys(afterState), ['version', 'pluginVersion', 'installed'])
  assert.deepEqual(Object.keys(afterState.installed), hosts)
  assert.equal(afterState.pluginVersion, PLUGIN_VERSION)
  assert.ok(afterState.installed.claude.files[added])
  assert.equal(autoResyncIfNeeded({ home }).synced, false)
  assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')
  assert.equal(readFileSync(modified, 'utf8'), 'custom')
  assert.equal(readFileSync(unmanaged, 'utf8'), 'mine')
  assert.deepEqual(readdirSync(outside), [])
})

test('syncHosts recovers idempotently from an interrupted first sync and preserves unmanaged files', (t) => {
  const home = makeTempHome(t)
  const seed = syncHosts({ home, hosts: ['codex'] })
  assert.equal(seed.ok, true)
  const totalCodexFiles = seed.writtenFiles

  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  rmSync(configPath)
  rmSync(statePath)

  const missingFiles = [
    join(home, '.codex', 'agents', 'comment-sicko.toml'),
    join(home, '.agents', 'skills', 'why', 'SKILL.md'),
    join(home, '.agents', 'skills', 'why', 'agents', 'openai.yaml'),
  ]
  for (const file of missingFiles) rmSync(file)

  const unmanaged = join(home, '.agents', 'skills', 'teach', 'SKILL.md')
  writeFileSync(unmanaged, '# custom teach\n', 'utf8')

  const adoptedFiles = [
    join(home, '.agents', 'skills', 'poteto-mode', 'SKILL.md'),
    join(home, '.agents', 'skills', 'arena', 'agents', 'openai.yaml'),
    join(home, '.codex', 'agents', 'poteto-agent.toml'),
  ]

  const res = syncHosts({ home, hosts: ['codex'] })
  assert.equal(res.ok, true)
  assert.equal(res.writtenFiles, missingFiles.length)
  assert.equal(res.skipped.length, 1)
  assert.equal(res.skipped[0].reason, 'existing_unmanaged_file')
  assert.equal(res.skipped[0].path, unmanaged.replaceAll('\\', '/'))

  const state = JSON.parse(readFileSync(statePath, 'utf8'))
  const tracked = state.installed.codex.files
  assert.equal(Object.keys(tracked).length, totalCodexFiles - 1)
  for (const file of adoptedFiles) {
    assert.ok(tracked[file.replaceAll('\\', '/')])
  }
  assert.equal(tracked[unmanaged.replaceAll('\\', '/')], undefined)

  const status = statusReport({ home })
  assert.equal(status.ok, true)
  const codexStatus = status.firstClassHosts.find((h) => h.id === 'codex')
  assert.equal(codexStatus.installed, true)
  assert.equal(codexStatus.fileCount, totalCodexFiles - 1)

  const rmRes = removeHosts({ home, hosts: ['codex'] })
  assert.equal(rmRes.ok, true)
  assert.equal(rmRes.deletedFiles, totalCodexFiles - 1)
  for (const file of [...adoptedFiles, ...missingFiles]) {
    assert.equal(existsSync(file), false)
  }
  assert.equal(readFileSync(unmanaged, 'utf8'), '# custom teach\n')
})

test('byte-identical case-alias file is not adopted and stays skipped as existing_unmanaged_file', (t) => {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return
  const home = makeTempHome(t)
  const upperDir = join(home, '.agents', 'skills', 'Teach')
  const upperFile = join(upperDir, 'SKILL.md')
  const desiredBytes = readFileSync(new URL('../tree/skills/teach/SKILL.md', import.meta.url))
  mkdirSync(upperDir, { recursive: true })
  writeFileSync(upperFile, desiredBytes)

  const lowerKey = join(home, '.agents', 'skills', 'teach', 'SKILL.md').replaceAll('\\', '/')
  const syncRes = syncHosts({ home, hosts: ['codex'] })
  assert.equal(syncRes.ok, true)
  assert.equal(syncRes.skipped.length, 1)
  assert.equal(syncRes.skipped[0].reason, 'existing_unmanaged_file')
  assert.equal(syncRes.skipped[0].path, lowerKey)

  const state = JSON.parse(readFileSync(join(home, '.config', 'pstack-orca', 'install-state.json'), 'utf8'))
  assert.equal(state.installed.codex.files[lowerKey], undefined)
  assert.equal(state.installed.codex.files[upperFile.replaceAll('\\', '/')], undefined)

  const rmRes = removeHosts({ home, hosts: ['codex'] })
  assert.equal(rmRes.ok, true)
  assert.equal(existsSync(upperFile), true)
  assert.deepEqual(readFileSync(upperFile), desiredBytes)
})

test('synced orca.md enforces lead-delegation redline and pre-commit gates and mandatory blockers', (t) => {
  const home = makeTempHome(t)
  assert.equal(syncHosts({ home, hosts: ['codex', 'antigravity', 'claude'] }).ok, true)

  for (const rel of [
    join(home, '.agents', 'skills', 'poteto-mode', 'orca.md'),
    join(home, '.claude', 'skills', 'poteto-mode', 'orca.md'),
  ]) {
    const text = readFileSync(rel, 'utf8')
    assert.match(text, /Mandatory verification, independent review and authorization.*BLOCKED/)
    assert.match(text, /never substitute lead-session edits/i)
    assert.match(text, /Delegate implementation edits[\s\S]*poteto-agent/i)
    assert.match(text, /Before `git commit` or final review, run `deslop` and apply `comment-sicko` on non-trivial diffs or when `routing\.swarm` overrides it/i)
  }
})

test('pilot workflows survive shared removal and leave no managed files after final remove', t => {
  const home = makeTempHome(t)
  const run = (command, hosts) => {
    const result = runInstallCli(home, command, '--hosts', hosts, '--json')
    assert.equal(result.status, 0, result.stderr)
    const output = JSON.parse(result.stdout)
    assert.equal(output.ok, true)
    return output
  }
  const paths = [
    ...['deslop', 'control-ui', 'control-cli', 'poteto-mode', 'poteto-help', 'pstack-autopilot'].map(name => name + '/SKILL.md'),
    ...['authoring-a-skill', 'feature', 'bug-fix', 'opening-a-pr', 'shipping'].map(name => 'poteto-mode/playbooks/' + name + '.md'),
    'pstack-autopilot/decisions.md',
    'poteto-mode/orca.md',
  ]
  assert.deepEqual(run('sync', 'codex,antigravity,claude').skipped, [])
  for (const root of ['.agents', '.claude']) {
    for (const path of paths) {
      const body = file => readFileSync(file, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '')
      assert.equal(body(join(home, root, 'skills', path)), body(join('tree/skills', path)))
    }
  }
  for (const name of ['control-ui', 'control-cli']) {
    assert.match(readFileSync(join(home, '.agents/skills', name, 'agents/openai.yaml'), 'utf8'), /allow_implicit_invocation: false/)
  }
  assert.equal(run('remove', 'codex').keptSharedFiles, 181)
  for (const path of paths) assert.ok(existsSync(join(home, '.agents/skills', path)))
  assert.deepEqual(run('remove', 'antigravity,claude').keptModified, [])
  for (const root of ['.agents', '.claude']) assert.deepEqual(walkFiles(join(home, root, 'skills')), [])
})

function makeLegacyMonolithicHome(t, { hosts = ['codex', 'claude'], routing = { code: { agent: 'codex', model: 'gpt-5.4', effort: 'high' }, judge: [{ agent: 'claude' }] }, pluginVersion = PLUGIN_VERSION } = {}) {
  const home = makeTempHome(t)
  assert.deepEqual(syncHosts({ home, hosts }).skipped, [])
  const dir = join(home, '.config', 'pstack-orca')
  const configPath = join(dir, 'config.json')
  const statePath = join(dir, 'install-state.json')
  const state = JSON.parse(readFileSync(statePath, 'utf8'))
  const legacy = {
    version: 1,
    pluginVersion,
    routing,
    installed: state.installed,
  }
  rmSync(statePath)
  writeFileSync(configPath, `${JSON.stringify(legacy, null, 2)}\n`, 'utf8')
  return { home, configPath, statePath, legacy }
}

test('fresh sync splits lightweight config.json (<1 KB) from install-state.json', (t) => {
  const home = makeTempHome(t)
  const res = syncHosts({ home, hosts: ['codex', 'antigravity', 'claude'] })
  assert.equal(res.ok, true)
  assert.deepEqual(res.skipped, [])

  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  const configRaw = readFileSync(configPath, 'utf8')
  const stateRaw = readFileSync(statePath, 'utf8')
  assert.ok(Buffer.byteLength(configRaw) < 1024, `expected config.json < 1 KB, got ${Buffer.byteLength(configRaw)} bytes`)
  assert.ok(Buffer.byteLength(stateRaw) > 10_000)

  const config = JSON.parse(configRaw)
  const state = JSON.parse(stateRaw)
  assert.deepEqual(Object.keys(config), ['version', 'routing'])
  assert.deepEqual(config, { version: 1, routing: {} })
  assert.deepEqual(Object.keys(state), ['version', 'pluginVersion', 'installed'])
  assert.equal(state.pluginVersion, PLUGIN_VERSION)
  assert.deepEqual(Object.keys(state.installed).sort(), ['antigravity', 'claude', 'codex'])
})

test('statusReport reads legacy monolithic config.json seamlessly without mutating disk', (t) => {
  const { home, configPath, statePath, legacy } = makeLegacyMonolithicHome(t)
  const beforeRaw = readFileSync(configPath, 'utf8')

  const st = statusReport({ home })
  assert.equal(st.ok, true)
  assert.deepEqual(st.routing, legacy.routing)
  assert.equal(st.firstClassHosts.find((h) => h.id === 'codex').installed, true)
  assert.equal(st.firstClassHosts.find((h) => h.id === 'codex').fileCount, Object.keys(legacy.installed.codex.files).length)
  assert.equal(st.firstClassHosts.find((h) => h.id === 'claude').installed, true)
  assert.equal(st.firstClassHosts.find((h) => h.id === 'antigravity').installed, false)
  assert.equal(existsSync(statePath), false)
  assert.equal(readFileSync(configPath, 'utf8'), beforeRaw)
})

for (const mode of ['sync', 'remove', 'save-routing', 'autoResyncIfNeeded']) {
  test(`${mode} atomically migrates legacy monolithic config.json without data loss and writes install-state.json first`, (t) => {
    const { home, configPath, statePath, legacy } = makeLegacyMonolithicHome(t)
    const renames = []
    const origRename = fs.renameSync
    const spy = t.mock.method(fs, 'renameSync', (from, to) => {
      renames.push(to.replaceAll('\\', '/'))
      return origRename(from, to)
    })
    syncBuiltinESMExports()
    t.after(() => {
      spy.mock.restore()
      syncBuiltinESMExports()
    })

    const nextRouting = { judgment: { agent: 'claude' }, swarm: { agent: 'antigravity' } }
    let res
    if (mode === 'sync') res = syncHosts({ home, hosts: ['codex'] })
    else if (mode === 'remove') res = removeHosts({ home, hosts: ['codex'] })
    else if (mode === 'save-routing') res = saveRouting({ home, routing: nextRouting })
    else res = autoResyncIfNeeded({ home })

    assert.equal(res.ok, true, res.message)
    if (mode === 'autoResyncIfNeeded') {
      assert.equal(res.autoResynced, true)
      assert.equal(res.writtenFiles, 0)
    }

    const stateIdx = renames.indexOf(statePath.replaceAll('\\', '/'))
    const configIdx = renames.indexOf(configPath.replaceAll('\\', '/'))
    assert.ok(stateIdx !== -1 && configIdx !== -1, `expected renames to both files, got: ${renames.join(', ')}`)
    assert.ok(stateIdx < configIdx, `expected install-state.json before config.json, got order ${stateIdx} vs ${configIdx}`)

    const configRaw = readFileSync(configPath, 'utf8')
    assert.ok(Buffer.byteLength(configRaw) < 1024)
    const afterConfig = JSON.parse(configRaw)
    const afterState = JSON.parse(readFileSync(statePath, 'utf8'))
    assert.deepEqual(Object.keys(afterConfig), ['version', 'routing'])
    assert.deepEqual(Object.keys(afterState), ['version', 'pluginVersion', 'installed'])
    assert.deepEqual(afterConfig.routing, mode === 'save-routing' ? nextRouting : legacy.routing)
    assert.equal(afterState.pluginVersion, PLUGIN_VERSION)

    if (mode === 'remove') {
      assert.equal(afterState.installed.codex, undefined)
      assert.deepEqual(afterState.installed.claude, legacy.installed.claude)
    } else {
      assert.deepEqual(afterState.installed, legacy.installed)
    }

    if (mode === 'autoResyncIfNeeded') {
      assert.equal(autoResyncIfNeeded({ home }).reason, 'up_to_date')
    }
  })
}

test('crash after writing install-state.json and before slimming config.json loses no data and recovers cleanly', (t) => {
  const { home, configPath, statePath, legacy } = makeLegacyMonolithicHome(t, { hosts: ['codex', 'claude'] })
  const origRename = fs.renameSync
  const spy = t.mock.method(fs, 'renameSync', (from, to) => {
    if (to.replaceAll('\\', '/') === configPath.replaceAll('\\', '/')) {
      const err = new Error('simulated crash before slimming config.json')
      err.code = 'EIO'
      throw err
    }
    return origRename(from, to)
  })
  syncBuiltinESMExports()
  t.after(() => {
    spy.mock.restore()
    syncBuiltinESMExports()
  })

  const crashed = removeHosts({ home, hosts: ['codex'] })
  assert.equal(crashed.ok, false)
  assert.equal(crashed.code, 'io_error')

  spy.mock.restore()
  syncBuiltinESMExports()

  assert.equal(existsSync(statePath), true)
  const persistedState = JSON.parse(readFileSync(statePath, 'utf8'))
  assert.equal(persistedState.installed.codex, undefined)
  assert.deepEqual(persistedState.installed.claude, legacy.installed.claude)
  assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')).routing, legacy.routing)

  const st = statusReport({ home })
  assert.equal(st.ok, true)
  assert.deepEqual(st.routing, legacy.routing)
  assert.equal(st.firstClassHosts.find((h) => h.id === 'codex').installed, false)
  assert.equal(st.firstClassHosts.find((h) => h.id === 'claude').installed, true)

  const newRouting = { code: { agent: 'claude' } }
  assert.equal(saveRouting({ home, routing: newRouting }).ok, true)
  assert.deepEqual(JSON.parse(readFileSync(configPath, 'utf8')), { version: 1, routing: newRouting })
  assert.deepEqual(JSON.parse(readFileSync(statePath, 'utf8')), persistedState)
})

test('symlinked config.json or install-state.json is refused across all operations without mutating target', (t) => {
  const outside = makeTempHome(t)
  const target = join(outside, 'target.json')
  writeFileSync(target, '{"version":1,"routing":{}}\n', 'utf8')

  for (const name of ['config.json', 'install-state.json']) {
    const home = makeTempHome(t)
    const dir = join(home, '.config', 'pstack-orca')
    mkdirSync(dir, { recursive: true })
    const linkPath = join(dir, name)
    try {
      symlinkSync(target, linkPath, 'file')
    } catch (err) {
      if (process.platform === 'win32' && err.code === 'EPERM') {
        symlinkSync(outside, linkPath, 'junction')
      } else {
        throw err
      }
    }

    for (const res of [
      statusReport({ home }),
      syncHosts({ home, hosts: ['claude'] }),
      removeHosts({ home, hosts: ['claude'] }),
      saveRouting({ home, routing: {} }),
      autoResyncIfNeeded({ home }),
    ]) {
      assert.equal(res.ok, false, `${name} should fail`)
      assert.equal(res.code, 'invalid_config', `${name} expected invalid_config, got ${res.code}`)
    }
    assert.equal(readFileSync(target, 'utf8'), '{"version":1,"routing":{}}\n')
  }
})

test('structurally invalid install-state.json fails closed without destroying legacy config.json', (t) => {
  const malformedStates = [
    { label: 'installed array', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: [] } },
    { label: 'missing installed key', payload: { version: 1, pluginVersion: PLUGIN_VERSION } },
    { label: 'installed null', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: null } },
    { label: 'host entry null', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: null } } },
    { label: 'host entry missing files', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: {} } } },
    { label: 'host files array', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: [] } } } },
    { label: 'non-string digest', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': 123 } } } } },
    { label: 'truncated 63-char hex digest', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': 'a'.repeat(63) } } } } },
    { label: '65-char hex digest', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': 'a'.repeat(65) } } } } },
    { label: 'non-hex 64-char digest', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': 'g'.repeat(64) } } } } },
    { label: 'uppercase hex digest', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': 'A'.repeat(64) } } } } },
    { label: 'empty string digest', payload: { version: 1, pluginVersion: PLUGIN_VERSION, installed: { codex: { files: { '/a': '' } } } } },
    { label: 'non-string pluginVersion', payload: { version: 1, pluginVersion: 7, installed: {} } },
    { label: 'invalid version', payload: { version: 2, pluginVersion: PLUGIN_VERSION, installed: {} } },
  ]

  for (const { label, payload } of malformedStates) {
    const { home, configPath, statePath } = makeLegacyMonolithicHome(t, { hosts: ['codex'] })
    const legacyRaw = readFileSync(configPath, 'utf8')
    const stateRaw = `${JSON.stringify(payload, null, 2)}\n`
    writeFileSync(statePath, stateRaw, 'utf8')

    for (const res of [
      statusReport({ home }),
      saveRouting({ home, routing: { code: { agent: 'claude' } } }),
      syncHosts({ home, hosts: ['codex'] }),
      removeHosts({ home, hosts: ['codex'] }),
      autoResyncIfNeeded({ home }),
    ]) {
      assert.equal(res.ok, false, `${label}: expected failure`)
      assert.equal(res.code, 'invalid_config', `${label}: expected invalid_config, got ${res.code}`)
      assert.equal(readFileSync(configPath, 'utf8'), legacyRaw, `${label}: config.json must stay untouched`)
      assert.equal(readFileSync(statePath, 'utf8'), stateRaw, `${label}: install-state.json must stay untouched`)
    }
  }
})

test('structurally invalid legacy config.json installed map fails closed without overwriting disk', (t) => {
  const home = makeTempHome(t)
  const configPath = join(home, '.config', 'pstack-orca', 'config.json')
  const statePath = join(home, '.config', 'pstack-orca', 'install-state.json')
  mkdirSync(dirname(configPath), { recursive: true })
  const raw = JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, routing: {}, installed: [] }, null, 2)
  writeFileSync(configPath, raw, 'utf8')

  for (const res of [
    statusReport({ home }),
    saveRouting({ home, routing: { code: { agent: 'codex' } } }),
    syncHosts({ home, hosts: ['claude'] }),
    removeHosts({ home, hosts: ['claude'] }),
    autoResyncIfNeeded({ home }),
  ]) {
    assert.equal(res.ok, false)
    assert.equal(res.code, 'invalid_config')
    assert.equal(readFileSync(configPath, 'utf8'), raw)
    assert.equal(existsSync(statePath), false)
  }
})

test('install-state.json with valid empty installed object is accepted as zero installed hosts', (t) => {
  const home = makeTempHome(t)
  const dir = join(home, '.config', 'pstack-orca')
  const configPath = join(dir, 'config.json')
  const statePath = join(dir, 'install-state.json')
  mkdirSync(dir, { recursive: true })
  writeFileSync(configPath, JSON.stringify({ version: 1, routing: { code: { agent: 'codex' } } }, null, 2), 'utf8')
  writeFileSync(statePath, JSON.stringify({ version: 1, pluginVersion: PLUGIN_VERSION, installed: {} }, null, 2), 'utf8')

  const st = statusReport({ home })
  assert.equal(st.ok, true)
  assert.deepEqual(st.routing, { code: { agent: 'codex' } })
  for (const host of st.firstClassHosts) {
    assert.equal(host.installed, false)
    assert.equal(host.fileCount, 0)
  }
  assert.equal(saveRouting({ home, routing: { judgment: { agent: 'claude' } } }).ok, true)
  assert.deepEqual(JSON.parse(readFileSync(statePath, 'utf8')).installed, {})
  assert.deepEqual(autoResyncIfNeeded({ home }), { ok: true, synced: false, reason: 'no_hosts' })
})

test('autoResyncIfNeeded slims legacy config.json after a crash during last-host removal', (t) => {
  const { home, configPath, statePath, legacy } = makeLegacyMonolithicHome(t, { hosts: ['codex'] })
  const origRename = fs.renameSync
  const spy = t.mock.method(fs, 'renameSync', (from, to) => {
    if (to.replaceAll('\\', '/') === configPath.replaceAll('\\', '/')) {
      const err = new Error('simulated crash before slimming config.json on last-host remove')
      err.code = 'EIO'
      throw err
    }
    return origRename(from, to)
  })
  syncBuiltinESMExports()
  t.after(() => {
    spy.mock.restore()
    syncBuiltinESMExports()
  })

  const crashed = removeHosts({ home, hosts: ['codex'] })
  assert.equal(crashed.ok, false)
  assert.equal(crashed.code, 'io_error')
  spy.mock.restore()
  syncBuiltinESMExports()

  const persistedStateRaw = readFileSync(statePath, 'utf8')
  assert.deepEqual(JSON.parse(persistedStateRaw).installed, {})
  assert.equal(Object.hasOwn(JSON.parse(readFileSync(configPath, 'utf8')), 'installed'), true)

  const recovered = autoResyncIfNeeded({ home })
  assert.equal(recovered.ok, true)
  assert.equal(recovered.synced, false)
  assert.equal(recovered.reason, 'no_hosts')
  assert.equal(recovered.migratedConfig, true)

  const slimRaw = readFileSync(configPath, 'utf8')
  assert.ok(Buffer.byteLength(slimRaw) < 1024)
  assert.deepEqual(JSON.parse(slimRaw), { version: 1, routing: legacy.routing })
  assert.equal(readFileSync(statePath, 'utf8'), persistedStateRaw)
  assert.deepEqual(autoResyncIfNeeded({ home }), { ok: true, synced: false, reason: 'no_hosts' })
})

test('autoResyncIfNeeded migrates a legacy zero-host monolithic config.json atomically', (t) => {
  const home = makeTempHome(t)
  const dir = join(home, '.config', 'pstack-orca')
  const configPath = join(dir, 'config.json')
  const statePath = join(dir, 'install-state.json')
  const routing = { code: { agent: 'codex', model: 'gpt-5.4', effort: 'high' } }
  mkdirSync(dir, { recursive: true })
  writeFileSync(configPath, `${JSON.stringify({ version: 1, pluginVersion: '0.7.1', routing, installed: {} }, null, 2)}\n`, 'utf8')

  const renames = []
  const origRename = fs.renameSync
  const spy = t.mock.method(fs, 'renameSync', (from, to) => {
    renames.push(to.replaceAll('\\', '/'))
    return origRename(from, to)
  })
  syncBuiltinESMExports()
  t.after(() => {
    spy.mock.restore()
    syncBuiltinESMExports()
  })

  const migrated = autoResyncIfNeeded({ home })
  assert.equal(migrated.ok, true)
  assert.equal(migrated.synced, false)
  assert.equal(migrated.reason, 'no_hosts')
  assert.equal(migrated.migratedConfig, true)

  const stateIdx = renames.indexOf(statePath.replaceAll('\\', '/'))
  const configIdx = renames.indexOf(configPath.replaceAll('\\', '/'))
  assert.ok(stateIdx !== -1 && configIdx !== -1 && stateIdx < configIdx)

  const slimRaw = readFileSync(configPath, 'utf8')
  assert.ok(Buffer.byteLength(slimRaw) < 1024)
  assert.deepEqual(JSON.parse(slimRaw), { version: 1, routing })
  assert.deepEqual(JSON.parse(readFileSync(statePath, 'utf8')), {
    version: 1,
    pluginVersion: '0.7.1',
    installed: {},
  })

  const second = autoResyncIfNeeded({ home })
  assert.deepEqual(second, { ok: true, synced: false, reason: 'no_hosts' })
})
