import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { LIST_ROLES, SINGLE_ROLES } from '../scripts/routing.mjs'
import { checkChangelogPolicy, parseArgs, stepBuildTreeCheck } from '../scripts/verify.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const normalize = (text) => text.replace(/\r\n/g, '\n')
const readText = (rel) => normalize(readFileSync(join(ROOT, rel), 'utf8'))
const lineCount = (text) => text.replace(/\n$/, '').split('\n').length
const COUNT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const ARTIFACTS_SHARE_SPAN_RE = /`orca artifacts share\b[^`]*`/g
const ARTIFACTS_SHARE_WITH_FILE_RE =
  /^`orca artifacts share(?:\s+--?[A-Za-z0-9-]+(?:=\S+)?)*(?:\s+--)?\s+(?:'[^-\s'][^']*'|"[^-\s"][^"]*"|[^-\s`'"][^`\s'"]*)(?:\s+--?[A-Za-z0-9-]+(?:=\S+)?)*`$/

const assertArtifactsShareInvocations = (text, label, minCount = 1) => {
  const spans = [...text.matchAll(ARTIFACTS_SHARE_SPAN_RE)].map((m) => m[0])
  assert.ok(spans.length >= minCount, `${label} must include at least ${minCount} \`orca artifacts share\` invocation(s) (got ${spans.length})`)
  for (const span of spans) {
    assert.match(span, ARTIFACTS_SHARE_WITH_FILE_RE, `${label} must pass a positional file argument in ${span}`)
  }
}

const HANDLER_DOCS = [
  'AGENTS.md',
  'docs/reference.md',
  'docs/reference.zh-CN.md',
  '.agents/skills/verify-pstack-orca/SKILL.md',
  '.agents/skills/verify-pstack-orca/features/plugin-ui.md',
]

const ROLE_DOCS = [
  'README.md',
  'README.zh-CN.md',
  'AGENTS.md',
  'docs/reference.md',
  'docs/reference.zh-CN.md',
  'docs/adr/0001-orca-agent-cli.md',
  'adapter/orca.md',
]

const VERSION_FILES = [
  ['docs/reference.md', /"pluginVersion":\s*"(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)"/g],
  ['docs/reference.zh-CN.md', /"pluginVersion":\s*"(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)"/g],
  ['.agents/skills/verify-pstack-orca/features/plugin-ui.md', /version:\s*"(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)"/g],
]

test('main.mjs registered panel handlers and exact count match all docs', () => {
  const handlers = [...readText('main.mjs').matchAll(/orca\.panels\.handle\(\s*'([^']+)'/g)].map((m) => m[1]).sort()
  assert.deepEqual(handlers, ['agent-models', 'cleanup-legacy', 'open-guide', 'remove', 'save-routing', 'status', 'sync'])
  const countRe = new RegExp(`(?:\\b${handlers.length}\\b|\\b${COUNT_WORDS[handlers.length]}\\b)\\s*(?:panel\\s+|个面板)?(?:handlers?|接口)`, 'i')
  for (const rel of HANDLER_DOCS) {
    const text = readText(rel)
    assert.match(text, countRe, `${rel} must state exact handler count (${handlers.length})`)
    for (const h of handlers) assert.ok(text.includes(`\`${h}\``), `${rel} missing handler \`${h}\``)
  }
})

test('routing role keys match all English, Chinese, ADR, and adapter docs', () => {
  const roles = [...SINGLE_ROLES, ...LIST_ROLES]
  for (const rel of ROLE_DOCS) {
    const text = readText(rel)
    for (const role of roles) assert.ok(text.includes(`\`${role}\``), `${rel} missing role \`${role}\``)
  }
})

test('the local autopilot is portable, linked and identical to its bundled copy', () => {
  const source = readFileSync(join(ROOT, 'local-skills/pstack-autopilot/SKILL.md'))
  const decisionsSource = readFileSync(join(ROOT, 'local-skills/pstack-autopilot/decisions.md'))
  const dir = join(ROOT, 'tree/skills/pstack-autopilot')
  assert.deepEqual(readFileSync(join(dir, 'SKILL.md')), source)
  assert.deepEqual(readFileSync(join(dir, 'decisions.md')), decisionsSource)
  const text = normalize(source.toString('utf8'))
  const decisionsText = normalize(decisionsSource.toString('utf8'))
  assert.match(text, /^---\nname: pstack-autopilot\ndescription: .+\n---\n/)
  assert.ok(lineCount(text) <= 100)
  assert.match(text, /\]\(decisions\.md\)/)
  for (const body of [text, decisionsText]) {
    assert.doesNotMatch(body, /workflow-interview|bot-secretary/i)
    for (const [, link] of body.matchAll(/\]\(([^)]+)\)/g)) assert.ok(readFileSync(join(dir, link)).length)
  }
  for (const file of ['pstack-autopilot/SKILL.md', 'poteto-mode/orca.md', 'setup-pstack/SKILL.md', 'poteto-help/SKILL.md']) {
    assert.match(readText('tree/skills/' + file), /\$XDG_CONFIG_HOME\/pstack-orca\/config\.json.*~\/\.config\/pstack-orca\/config\.json/)
  }
  const shell = readText('docs/orca-bot-contract.md').match(/```markdown\n([\s\S]+?)\n```/)[1]
  assert.ok([3, 4].includes(shell.split('\n').length))
  assert.match(shell, /pstack-autopilot/)
  assert.doesNotMatch(shell, /workflow-interview|bot-secretary/i)
  const contract = readText('docs/orca-bot-contract.md')
  assert.ok(lineCount(contract) <= 30, 'docs/orca-bot-contract.md should stay a thin migration pointer')
  assert.match(contract, /143a8ed77e98d76363615b4bc451c5f7e27f1f0c\/docs\/orca-bot-contract\.md/)
})

test('autopilot encodes no-blind-box decision triage, 3-tier artifacts, Orca channels, and 4-layer audit trail', () => {
  const skill = readText('tree/skills/pstack-autopilot/SKILL.md')
  const decisions = readText('tree/skills/pstack-autopilot/decisions.md')
  assert.ok(lineCount(skill) <= 100, `SKILL.md must stay <= 100 lines (got ${lineCount(skill)})`)
  assert.match(skill, /no blind box|blind-box/i)
  assert.match(skill, />70%.*4-layer audit trail/i)
  assert.match(skill, /::orca-visual.*Needs you --file/i)

  assert.match(decisions, /product direction.*requirement boundaries.*deliverable shape.*user-visible impact/i)
  assert.match(decisions, /NEVER burden users with low-level engineering trivia/i)
  assert.match(decisions, /Reversible[\s\S]*Within scope[\s\S]*Zero red-line[\s\S]*>70%/)
  assert.match(decisions, /<=70%/)
  assert.match(decisions, /summing to `100%`/)
  assert.match(decisions, /\*\*Tier 1\*\*[\s\S]*Needs you[\s\S]*100%/)
  assert.match(decisions, /\*\*Tier 2\*\*[\s\S]*standalone interactive HTML visual comparison report/i)
  assert.match(decisions, /\*\*Tier 3\*\*[\s\S]*High-fidelity preview[\s\S]*near-final interactive standalone HTML UI\/UX prototype/i)
  assert.match(decisions, /ORCA_CHAT_SCRATCH_DIR[\s\S]*< 512 KB[\s\S]*::orca-visual\{file=/)
  assert.match(decisions, /unset or unwritable:[\s\S]*skip `::orca-visual` completely/i)
  assert.match(decisions, /PNG\/WebP[\s\S]*<img src=[\s\S]*no external CDN scripts[\s\S]*--file/i)
  assert.match(decisions, /orca bot item set <n> --status needs-you --comment-file .* --file .* --ask .* --option .* --recommended <k>/)
  assert.match(decisions, /orca bot post --to owner --text .*ONLY with explicit owner opt-in \/ prior channel authorization/i)
  assert.match(decisions, /stay inside the active Orca chat and Item timeline[\s\S]*never send unauthorized external DMs by default/i)
  assert.match(decisions, /Waking Slack threads[\s\S]*orca bot reply --text .* --file .* --choice .*Slack threads only/i)
  assert.match(decisions, /Waking Feishu \/ Lark chats[\s\S]*orca bot reply --text .* --file .*never.*--choice/i)
  assert.doesNotMatch(decisions, /Slack \/ Feishu threads.*--choice/i)
  assertArtifactsShareInvocations(decisions, 'decisions.md', 2)
  assert.doesNotMatch(decisions, /explicitly requests\*\* an external share link/i)
  assert.match(decisions, /Call `orca artifacts share (?:'<report\.html>'|<file>)` \*\*ONLY when the user explicitly asks to publish through Orca\*\*, never auto-sharing internal drafts or reports\./)
  assert.match(decisions, /A generic request for "a link", "a page", or an external URL is \*\*not\*\* authorization to publish through Orca, and if the user names another host or provider, honor the user's named provider instead\./)
  assert.match(decisions, /On `artifact_sharing_disabled` or `sharing_unavailable_on_host`, nothing was uploaded; do not retry, and deliver the file another way\./)
  assert.match(decisions, /Layer 1[\s\S]*orca bot item comment <n> --text .*In progress[\s\S]*Chosen default[\s\S]*Observed evidence[\s\S]*Rejected alternative[\s\S]*User impact & rollback cost/)
  assert.match(decisions, /Layer 2[\s\S]*Autonomous Decisions Rollup/)
  assert.match(decisions, /Layer 3[\s\S]*--status needs-you --comment .*orca bot post --to owner --text .*ONLY with explicit owner opt-in[\s\S]*Manual sessions[\s\S]*non-blocking inline summary\/preview/i)
  assert.match(decisions, /Layer 4[\s\S]*ORCA_CHAT_SCRATCH_DIR.*chat lifetime[\s\S]*orca bot item link <n> <ref>.*mutable reference[\s\S]*orca bot item comment <n> --text .* --file .*frozen snapshot[\s\S]*stable out-of-repo path[\s\S]*Manual sessions[\s\S]*out-of-repo evidence index/i)

  const refEn = readText('docs/reference.md')
  const refZh = readText('docs/reference.zh-CN.md')
  assert.match(refEn, /unset or unwritable, skip `::orca-visual` completely/i)
  assert.match(refEn, /--choice` buttons .*Slack threads only/i)
  assert.match(refEn, /orca bot post --to owner --text .*explicit owner opt-in/i)
  assertArtifactsShareInvocations(refEn, 'docs/reference.md', 1)
  assert.doesNotMatch(refEn, /orca artifacts share` is used only when explicitly requested/i)
  assert.match(refEn, /`orca artifacts share (?:'<report\.html>'|<file>)` is used only when the user explicitly asks to publish through Orca \(never auto-share;/)
  assert.match(refEn, /a generic request for "a link", "a page", or an external URL is not authorization, and any user-named host or provider wins;/)
  assert.match(refEn, /on `artifact_sharing_disabled` or `sharing_unavailable_on_host`, nothing was uploaded, so do not retry and deliver the file another way\)\./)
  assert.match(refEn, /mutable reference[\s\S]*frozen snapshots via `orca bot item comment <n> --text .* --file .*orca bot item link <n> <ref>[\s\S]*manual sessions.*out-of-repo evidence index/i)
  assert.match(refZh, /未设置或不可写，则完全跳过 `::orca-visual`/)
  assert.match(refZh, /--choice` 按钮.*仅支持 Slack 线程/)
  assert.match(refZh, /orca bot post --to owner --text .*仅在主人明确开启\/预先授权外部私信时可用/)
  assertArtifactsShareInvocations(refZh, 'docs/reference.zh-CN.md', 1)
  assert.doesNotMatch(refZh, /仅在用户明确要求外链时调用/)
  assert.match(refZh, /`orca artifacts share (?:'<report\.html>'|<file>)` 仅在用户明确要求通过 Orca 发布时调用（绝不自动分享；/)
  assert.match(refZh, /仅要求“链接”“页面”或外链不构成通过 Orca 发布的授权，若用户指定其他托管方或平台则优先遵循用户指定的平台；/)
  assert.match(refZh, /遇到 `artifact_sharing_disabled` 或 `sharing_unavailable_on_host` 时未上传任何内容，禁止重试并改用其他方式交付文件）。/)
  assert.match(refZh, /可变引用[\s\S]*orca bot item comment <n> --text .* --file .*不可变快照[\s\S]*orca bot item link <n> <ref>[\s\S]*手动会话维护仓外证据索引/)
})

test('assertArtifactsShareInvocations validates every backticked invocation individually', () => {
  assert.doesNotThrow(() => {
    assertArtifactsShareInvocations(
      "Heading (`orca artifacts share '<report.html>'`) and body `orca artifacts share <file>`",
      'valid',
      2,
    )
    assertArtifactsShareInvocations("`orca artifacts share --json '<report.html>'`", 'with-flag', 1)
  })
  assert.throws(() => assertArtifactsShareInvocations('no invocation here', 'empty', 1))
  assert.throws(() => assertArtifactsShareInvocations("`orca artifacts share '<report.html>'`", 'too-few', 2))
  assert.throws(() => assertArtifactsShareInvocations('`orca artifacts share`', 'bare', 1))
  assert.throws(() => assertArtifactsShareInvocations('`orca artifacts share --json`', 'flags-only', 1))
  assert.throws(() => assertArtifactsShareInvocations("`orca artifacts share ''`", 'empty-quoted', 1))
  assert.throws(() =>
    assertArtifactsShareInvocations(
      "Heading (`orca artifacts share '<report.html>'`) and Call `orca artifacts share --json`",
      'masked-body',
      2,
    ),
  )
})

test('control-ui matches its tree copy and includes the four-field acceptance disclosure', () => {
  const source = readFileSync(join(ROOT, 'local-skills/control-ui/SKILL.md'))
  assert.deepEqual(readFileSync(join(ROOT, 'tree/skills/control-ui/SKILL.md')), source)
  const text = normalize(source.toString('utf8'))
  for (const field of ['build version', 'runtime environment', 'data source', 'unverified surfaces']) {
    assert.ok(text.includes(`\`${field}\``), `control-ui missing acceptance field: ${field}`)
  }
})

test('autopilot enforces Wave 2 orchestration boundaries without bloat or legacy contradictions', () => {
  const text = readText('tree/skills/pstack-autopilot/SKILL.md')
  assert.match(text, /caller's declared decision channel/i)
  assert.match(text, /outcome: succeeded.*PASS.*FAIL.*INCONCLUSIVE.*Countersign/i)
  assert.match(text, /Default `helper quota` to `0`/i)
  assert.match(text, /default to continuing the original author\/worktree for targeted repair/i)
  assert.match(text, /forbid blind judges from reading author conclusions.*figure-it-out\/SKILL\.md/i)
  assert.match(text, /must never extend across human approval waits/i)
  assert.match(text, /Forbid repository file edits while permitting out-of-repo scratch and evidence outputs/i)
  assert.match(text, /exact code `SHA` and environment fingerprint match/i)
  assert.match(text, /Verify the base SHA and actual launch receipt after any fallback\./)
})

test('autopilot selects one judge and requires the same gates for both passing verdicts', () => {
  const text = readText('tree/skills/pstack-autopilot/SKILL.md')
  const review = text.split('## Review the frozen change')[1].split('## Recover and deliver')[0]
  const seat = review.split('\n').find((line) => line.includes('single-seat blind review'))
  assert.match(seat, /`routing\.judge`/)
  assert.doesNotMatch(seat, /routing\.reviewers/)
  assert.match(review, /`routing\.reviewers`.*full Arena and Interrogate panels, never subset/)
  assert.match(review, /evaluate each reviewer slot independently.*agent_unconfigured/i)
  assert.match(review, /^- `PASS` and `PASS\+NOTES` clear review only when all required checks exit 0 with zero gates relaxed/m)
  assert.doesNotMatch(review, /only `?PASS`? (?:for|clears)/i)
})

test('adapter/orca.md matches tree copy byte-for-byte, blocks missing prerequisites, and isolates Phase C judge fallback', () => {
  const srcBytes = readFileSync(join(ROOT, 'adapter/orca.md'))
  assert.equal(srcBytes.equals(readFileSync(join(ROOT, 'tree/skills/poteto-mode/orca.md'))), true)
  const text = normalize(srcBytes.toString('utf8'))
  assert.match(text, /Mandatory verification, independent review and authorization.*BLOCKED/)
  assert.match(text, /selected `code` author, implement directly/)
  assert.match(text, /Unavailable model\/CLI fallback:[\s\S]*For single roles \(`code`, `judgment`, `swarm`\)/)
  assert.match(text, /List roles do not use this default fallback[\s\S]*`judge` follows Arena Phase C \(never falling back to a same-vendor default\)/)
  assert.match(text, /Evaluate each slot independently and start at most one worker per slot[\s\S]*agent_unconfigured/)
  assert.match(text, /`<skillsDir>` maps by target `--agent`:.*~\/\.claude\/skills.*~\/\.agents\/skills/)
  assert.match(text, /never mix `--item` with `--on` and never pass `--worktree current`/)
  assert.match(text, /zero-read project Bots/i)
  assert.doesNotMatch(text, /even on first-pass success/i)
})

test('orca-plugin.json version matches docs and UI fixtures without stale drift', () => {
  const { version } = JSON.parse(readText('orca-plugin.json'))
  for (const [rel, re] of VERSION_FILES) {
    const matches = [...readText(rel).matchAll(re)].map((m) => m[1])
    assert.ok(matches.length > 0, `${rel} has no version assertion`)
    for (const found of matches) assert.equal(found, version, `${rel} has stale version ${found} (expected ${version})`)
  }
})

test('checkChangelogPolicy enforces ## Unreleased by default and strict --release matching', () => {
  const sample = '# Changelog\n\n## Unreleased\n\n## [0.7.0] - 2026-12-16\n'
  const crlfSample = sample.replace(/\n/g, '\r\n')
  assert.equal(checkChangelogPolicy({ changelogText: sample, pluginVersion: '0.7.0' }).ok, true)
  assert.equal(checkChangelogPolicy({ changelogText: crlfSample, pluginVersion: '0.7.0' }).ok, true)
  assert.equal(checkChangelogPolicy({ changelogText: '# Changelog\n\n## [0.7.0]\n', pluginVersion: '0.7.0' }).ok, false)
  assert.equal(checkChangelogPolicy({ changelogText: sample, pluginVersion: '0.7.0', releaseVersion: '0.7.0' }).ok, true)
  assert.equal(checkChangelogPolicy({ changelogText: crlfSample, pluginVersion: '0.7.0', releaseVersion: '0.7.0' }).ok, true)
  assert.equal(checkChangelogPolicy({ changelogText: sample, pluginVersion: '0.7.0', releaseVersion: '0.8.0' }).ok, false)
  assert.equal(checkChangelogPolicy({ changelogText: '# Changelog\n\n## Unreleased\n', pluginVersion: '0.8.0', releaseVersion: '0.8.0' }).ok, false)
  assert.equal(checkChangelogPolicy({ changelogText: sample, pluginVersion: '0.7.0', releaseVersion: '' }).ok, false)
  assert.equal(checkChangelogPolicy({ changelogText: sample, pluginVersion: '0.7.0', releaseVersion: 'bad' }).ok, false)
})

test('verify.mjs fails closed on unknown flags, positional args, and explicit missing --upstream', () => {
  const verifyCli = join(ROOT, 'scripts', 'verify.mjs')
  const badFlag = spawnSync(process.execPath, [verifyCli, '--releas=0.8.0', '--json'], { cwd: ROOT, encoding: 'utf8', windowsHide: true })
  assert.equal(badFlag.status, 1)
  assert.equal(JSON.parse(badFlag.stdout).ok, false)

  const positional = spawnSync(process.execPath, [verifyCli, 'extra', '--json'], { cwd: ROOT, encoding: 'utf8', windowsHide: true })
  assert.equal(positional.status, 1)
  assert.equal(JSON.parse(positional.stdout).ok, false)

  assert.equal(parseArgs(['--upstream', '/missing-upstream']).opts.upstream, '/missing-upstream')
  assert.equal(parseArgs(['--upstream']).opts.upstream, '')

  const missingPath = stepBuildTreeCheck(join(ROOT, '.definitely-missing-upstream'))
  assert.equal(missingPath.status, 'fail')
  assert.equal(missingPath.exitCode, 1)

  const emptyPath = stepBuildTreeCheck('')
  assert.equal(emptyPath.status, 'fail')
  assert.equal(emptyPath.exitCode, 1)
})
