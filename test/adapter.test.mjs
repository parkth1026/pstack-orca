import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const ADAPTER_SRC = join(ROOT, 'adapter', 'orca.md')
const ADAPTER_TREE = join(ROOT, 'tree', 'docs', 'harness', 'orca.md')
const BUILD_TREE = join(ROOT, 'scripts', 'build-tree.mjs')
const HOSTS = ['orca', 'codex', 'claude', 'antigravity']
const tree = (path) => readFileSync(join(ROOT, 'tree', path), 'utf8')
const adapter = (host) => tree('docs/harness/' + host + '.md')
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)])

test('adapter/orca.md and tree/docs/harness/orca.md are byte-for-byte identical', () => {
  const src = readFileSync(ADAPTER_SRC)
  const built = readFileSync(ADAPTER_TREE)
  assert.ok(src.equals(built), 'tree/docs/harness/orca.md drifted from adapter/orca.md')
})

test('adapter/orca.md covers every Cursor TERMS key checked by scripts/build-tree.mjs', () => {
  const adapter = readFileSync(ADAPTER_SRC, 'utf8')
  const buildScript = readFileSync(BUILD_TREE, 'utf8')
  const keys = [...buildScript.matchAll(/\{\s*key:\s*(?:'([^']+)'|"([^"]+)")/g)].map((m) => m[1] ?? m[2])
  assert.ok(keys.length >= 25, `expected TERMS entries in build-tree.mjs, found ${keys.length}`)
  const routeKey = buildScript.match(/const ROUTE_KEY = "([^"]+)"/)?.[1]
  assert.ok(routeKey, 'expected ROUTE_KEY in build-tree.mjs')

  for (const key of [...keys, routeKey]) {
    assert.ok(adapter.includes(key), `adapter/orca.md is missing required TERMS key: ${key}`)
  }
})

test('adapter/orca.md uses native orca agent models discovery and Antigravity --model + --effort', () => {
  const adapter = readFileSync(ADAPTER_SRC, 'utf8')
  assert.ok(adapter.includes('orca agent installed --worktree current --json'))
  assert.ok(adapter.includes('orca agent models --agent <agent> --worktree current --json'))
  assert.ok(adapter.includes('antigravity gemini-4-neon xhigh'))
  assert.ok(adapter.includes('--agent antigravity --model gemini-4-neon --effort xhigh'))
  assert.ok(adapter.includes('--agent <agent> --model <model> --effort <effort>'))

  assert.doesNotMatch(adapter, /Orca has no command that lists models/i)
  assert.doesNotMatch(adapter, /Antigravity model ids carry their effort/i)
  assert.doesNotMatch(adapter, /models_cache\.json/)
})

test('Orca workers use the installed planner rather than the route preview alone', () => {
  const policy = adapter('orca')
  assert.match(policy, /plan-worker <actual-host>/)
  assert.match(policy, /verify-worker <actual-host>/)
  assert.match(policy, /start-worker <actual-host>/)
  assert.match(policy, /inspect-worker <actual-host>/)
  assert.doesNotMatch(policy, /worker-start --environment|Write the brief to a file/)
  assert.match(tree('skills/no-comments/SKILL.md'), /start-worker.*no-comments/)
  assert.match(policy, /specSha256/)
  assert.match(policy, /A brief cannot enforce/)
  for (const skill of ['poteto-mode', 'interrogate', 'swarm', 'arena'])
    assert.match(tree('skills/' + skill + '/SKILL.md'), /plan-worker/)
  assert.match(tree('skills/poteto-mode/SKILL.md'), /poteto-agent even with `inherit-parent` or `auto`/)
  assert.match(tree('skills/setup-pstack/SKILL.md'), /parent model required/)
  for (const host of HOSTS.slice(1)) assert.doesNotMatch(adapter(host), /plan-worker|verify-worker/)
})

test('dispatch is bound to the release and validated for all hosts', () => {
  const adapter = tree('docs/harness/orca.md')
  for (const required of ['runtime/models.mjs" route', '`poteto-agent`', '`comment-sicko`', 'OMP', 'ZCode', 'current-cli', 'inherit-parent', 'sha256']) {
    assert.ok(adapter.includes(required), required)
  }
  assert.doesNotMatch(adapter, /pstack-orca:/)
  assert.doesNotMatch(adapter, /Before reading any skill/)
  assert.match(adapter, /orca skills get orchestration.*not pstack entries/)
  assert.match(adapter, /actual-host.*never .orca./)
  assert.doesNotMatch(adapter, /--agent (?:grok|cursor)|orca search|\.cursor\/(?!skills\/)/i)
  assert.match(tree('agents/poteto-agent.md'), /<pstack>\/skills\/poteto-mode\/SKILL\.md/)
  assert.doesNotMatch(tree('skills/poteto-mode/SKILL.md'), /an explicit model per role/i)
  assert.match(tree('skills/poteto-mode/SKILL.md'), /a verified route per role/)
  assert.match(tree('skills/poteto-mode/SKILL.md'), /--named <agent>/)
  assert.match(tree('skills/arena/SKILL.md'), /For Arena only \(skip this judge check in Interrogate\)/)
  assert.match(tree('skills/arena/SKILL.md'), /judge\.kind: "static"/)
  assert.match(tree('skills/arena/SKILL.md'), /judge\.kind: "dynamic"/)
  assert.match(adapter, /--named <agent>/)
  assert.match(adapter, /`--role` is mandatory/)
  for (const name of ['swarm', 'arena', 'poteto-mode', 'interrogate']) {
    const body = tree('skills/' + name + '/SKILL.md')
    assert.match(body, /runtime\/models.mjs" read/)
    assert.match(body, /runtime\/models.mjs" route/)
    assert.doesNotMatch(body, /closest valid slug|nearest valid slug|omit .model./i)
  }
})

test('setup writes only private configuration and ends with a one-time verification check', () => {
  const setup = tree('skills/setup-pstack/SKILL.md')
  assert.match(setup, /runtime\/models.mjs" setup <actual-host>/)
  assert.match(setup, /--confirm <token>/)
  assert.match(setup, /unchanged/)
  assert.match(setup, /needs-attention.*alternatives/)
  assert.match(setup, /default to `current-cli`.*no parent ID/)
  assert.match(setup, /budgetAffects/)
  assert.match(setup, /legacyPinned/)
  assert.match(setup, /seats share a model.*Customize/)
  assert.match(setup, /one confirmation/i)
  assert.match(setup, /custom/)
  assert.match(setup, /\/poteto-mode/)
  assert.doesNotMatch(setup, /pstack-orca:poteto-mode/)
  assert.doesNotMatch(setup, /runtime\/models.mjs" write|### \d+\. Offer|Ask the user to select entries/)
  assert.doesNotMatch(setup, /alwaysApply|grok-|\.mdc/)
  assert.match(setup, /After `saved` or `unchanged`, check the current project for a `verify-\*` skill under `\.agents\/skills\/`, `\.claude\/skills\/` or `\.cursor\/skills\/`\./)
  assert.match(setup, /mention `\/create-verification-skill` once, and `\/create-formal-verification-skill` when relevant/)
})

test('project skills use the roots every host scans, never a private project directory', () => {
  for (const path of walk(join(ROOT, 'tree'))) {
    assert.ok(!readFileSync(path, 'utf8').includes('.pstack-orca/'), relative(ROOT, path).split('\\').join('/') + ' names .pstack-orca/')
  }
  const skill = (name) => tree('skills/' + name + '/SKILL.md')
  assert.match(skill('create-verification-skill'), /Write `\.agents\/skills\/verify-<app>\/SKILL\.md`/)
  assert.match(skill('create-verification-skill'), /Create `\.agents\/skills\/verify-<app>\/features\/README\.md`/)
  assert.match(skill('create-verification-skill'), /`\.claude\/skills\/verify-<app>\/SKILL\.md` pointing to `\.agents\/skills\/verify-<app>\/SKILL\.md` and `\.agents\/skills\/verify-<app>\/`/)
  assert.match(skill('create-formal-verification-skill'), /project-local skill in `\.agents\/skills\/<name>\/SKILL\.md`/)
  assert.match(skill('create-formal-verification-skill'), /`\.claude\/skills\/<name>\/SKILL\.md` pointing to `\.agents\/skills\/<name>\/SKILL\.md` and `\.agents\/skills\/<name>\/`/)
  assert.match(skill('automate-me'), /Look recursively in `\.agents\/skills\/`, `\.claude\/skills\/` and `\.cursor\/skills\/` for `\*-mode\/SKILL\.md`/)
  assert.match(skill('automate-me'), /use `\.agents\/skills\/<handle>\/<handle>-mode\/SKILL\.md`.*default to `\.agents\/skills\/<handle>-mode\/SKILL\.md` in the project/)
  assert.match(skill('automate-me'), /`\.claude\/skills\/<handle>-mode\/SKILL\.md` pointing to that canonical `\.agents\/skills\/`/)
  assert.doesNotMatch(skill('automate-me'), /standalone Claude Code|or `\.claude\/skills\/<handle>-mode\/SKILL\.md`/)
  for (const name of ['create-verification-skill', 'create-formal-verification-skill', 'automate-me']) {
    const body = skill(name)
    assert.match(body, /plain UTF-8 regular file without symlinks, junctions, or hard links/, name)
    assert.match(body, /`name`, `description`, and any `disable-model-invocation: true`/, name)
    assert.match(body, /two-sentence delegating body.*reading the canonical `SKILL\.md` under `\.agents\/skills\/` from the repository root in full.*resolving.*`features\/`, `scripts\/`, and `references\/`.*canonical `\.agents\/skills\/` directory/, name)
  }

  assert.match(skill('maintain-verification-skill'), /usually `\.agents\/skills\/verify-\*\/`, `\.claude\/skills\/verify-\*\/`, or `\.cursor\/skills\/verify-\*\/`/)
  assert.match(skill('maintain-formal-verification-skill'), /search `\.agents\/skills\/`, `\.claude\/skills\/` and `\.cursor\/skills\/` in this project for a project skill/)
  for (const [label, section] of [
    ['maintain-verification-skill', skill('maintain-verification-skill')],
    ['maintain-formal-verification-skill', skill('maintain-formal-verification-skill')],
    ['automate-me step 0', skill('automate-me').split('### 1.')[0]],
    ['reflect', skill('reflect')],
  ]) {
    assert.match(section, /Treat a `\.claude\/skills\/` delegating stub and its canonical `\.agents\/skills\/` target as one skill\./, label)
    assert.match(section, /Edit the canonical `\.agents\/skills\/` skill.*sync the `\.claude\/skills\/` stub frontmatter when frontmatter changes\./, label)
  }

  for (const path of ['skills/no-prose/SKILL.md', 'docs/guide/09-make-it-yours.md']) {
    assert.match(tree(path), /`\.agents\/skills\/\*\*`, `\.claude\/skills\/\*\*`, `\.cursor\/skills\/\*\*`/)
  }
  assert.match(tree('docs/guide/06-verify-and-ship.md'), /It writes `\.agents\/skills\/verify-<app>\/` and a delegating stub at `\.claude\/skills\/verify-<app>\/SKILL\.md`/)
  assert.match(tree('docs/guide/06-verify-and-ship.md'), /project-local skill in `\.agents\/skills\/<name>\/SKILL\.md` with a delegating stub at `\.claude\/skills\/<name>\/SKILL\.md`/)
  assert.match(tree('docs/guide/09-make-it-yours.md'), /drafts the canonical skill at `\.agents\/skills\/<your-name>-mode\/SKILL\.md` with a delegating stub at `\.claude\/skills\/<your-name>-mode\/SKILL\.md`/)

  const orca = adapter('orca')
  assert.match(orca, /`control-ui`.*`verify-<app>` under `\.agents\/skills\/`, `\.claude\/skills\/` or `\.cursor\/skills\/`/)
  assert.match(orca, /`control-cli`.*verification skill under `\.agents\/skills\/`, `\.claude\/skills\/` or `\.cursor\/skills\/`/)
  for (const host of HOSTS) {
    const body = adapter(host)
    assert.match(body, /Write new project skills to `\.agents\/skills\/<name>\/SKILL\.md` at the current project root as the canonical skill directory/, host)
    assert.match(body, /plain UTF-8 regular-file delegating stub to `\.claude\/skills\/<name>\/SKILL\.md` without symlinks, junctions, or hard links/, host)
    assert.match(body, /`name`, `description`, and any `disable-model-invocation: true`.*stub YAML frontmatter/, host)
    assert.match(body, /two-sentence.*reading `\.agents\/skills\/<name>\/SKILL\.md` from the repository root in full.*resolving `features\/`, `scripts\/`, and `references\/` from `\.agents\/skills\/<name>\/`/, host)
    assert.match(body, /Locate existing project skills under `\.agents\/skills\/`, `\.claude\/skills\/`, or `\.cursor\/skills\/`\./, host)
    assert.doesNotMatch(body, /Write new project skills under `\.claude\/skills\/<name>\/SKILL\.md`|when native Claude Code slash discovery is needed/, host)
  }
  assert.match(adapter('codex'), /Never modify the installed release or host configuration\./)
  assert.doesNotMatch(adapter('codex'), /other agents' files/)
})

test('project skills are edited in place after approval and never shadow a bundled skill', () => {
  const reflect = tree('skills/reflect/SKILL.md')
  assert.match(reflect, /existing project skill under `\.agents\/skills\/<skill>\/`, `\.claude\/skills\/<skill>\/` or `\.cursor\/skills\/<skill>\/` is edited in place after approval/)
  assert.match(reflect, /distinct project-specific name under `\.agents\/skills\/` with its matching `\.claude\/skills\/` delegating stub/)
  assert.doesNotMatch(reflect, /Copy a release skill/)
  for (const host of HOSTS) {
    const body = adapter(host)
    assert.match(body, /Treat a `\.claude\/skills\/` delegating stub and its `\.agents\/skills\/` target as one skill\./, host)
    assert.match(body, /Edit the canonical project skill in place only after approval, and keep the `\.claude\/skills\/` stub frontmatter synced when frontmatter changes\./, host)
    assert.match(body, /Never modify a bundled pstack skill.*distinct project-specific name under `\.agents\/skills\/` with its matching `\.claude\/skills\/` delegating stub/, host)
    assert.doesNotMatch(body, /distinct project-specific name under `\.claude\/skills\/`/, host)
  }
})

test('decision trail and run notes stay in the current project root', () => {
  const trail = tree('skills/show-me-your-work/SKILL.md')
  assert.match(trail, /Keep it at `decisions.tsv` in the work dir, or `\.audit\/<task-slug>\.tsv`/)
  assert.match(trail, /A run is one agent conversation, including its later turns and any summary of it\./)
  assert.match(trail, /its first row has phase `start`/)
  const orca = adapter('orca')
  assert.match(orca, /show-me-your-work.*decisions\.tsv.*\.audit\/<task-slug>\.tsv/s)
  assert.match(orca, /autopilot-full.*pause-safely.*only under `\.audit\/`/s)
  for (const host of HOSTS) assert.match(adapter(host), /run logs and resume files under `\.audit\/` at the current project root/)
})

test('transcript access stays inside the current workspace', () => {
  const orca = adapter('orca')
  assert.match(orca, /orca orchestration worker-read --dispatch <dispatch_id> --source auto/)
  assert.match(orca, /orca worktree ps --json` and read with `orca agent read <orcaSessionId>` \(excluding `grok` and `cursor` sessions\)/)
  assert.match(orca, /Never search across projects with Orca's global search, or scan other projects' session directories\./)
  for (const host of HOSTS) {
    assert.doesNotMatch(adapter(host), /--agent[= ]+["']?(?:grok|cursor)|orca search|\.pstack-orca[\\/]/, host)
  }
  assert.match(adapter('claude'), /~\/\.claude\/projects\/<slug>\/\*\.jsonl`, where `<slug>` is the resolved workspace path with every character outside `A-Za-z0-9` replaced by `-`; before using any `\.jsonl` file there, verify its recorded `cwd` matches this workspace\. Never glob across sibling project folders or read another project's transcripts\./)
  for (const host of ['codex', 'antigravity']) {
    assert.match(adapter(host), /current session's evidence and transcripts supplied for this workspace\. Never scan global session stores across projects\./)
  }
  for (const path of ['skills/automate-me/SKILL.md', 'skills/reflect/SKILL.md', 'skills/recall/SKILL.md', 'skills/show-me-your-work/SKILL.md']) {
    const body = tree(path)
    assert.match(body, /Use only this workspace's transcripts.*Never read another project's transcripts or search across projects\./, path)
    assert.doesNotMatch(body, /Never search session stores|agent-transcripts|~\/\.cursor/, path)
  }
})

test('compiler refuses host-global and private project paths and keeps workspace paths', async () => {
  const { isolate } = await import('../adapter/isolation.mjs')
  for (const text of [
    'read ~/.cursor/rules/foo', 'write .Grok\\skills\\x', 'orca agent --agent grok', 'read ~/.claude/rules/pstack-models.md',
    'grep agent-transcripts/', 'use grok-4', 'remove ~/Library/Application Support/Cursor',
    'write ~/.agents/skills/foo', 'read ~/.cursor/skills/foo', 'glob ~/.claude/projects/*/', '%USERPROFILE%\\.claude\\skills\\foo',
    'read .cursor/rules/foo.mdc', 'write .pstack-orca/skills/verify-app/SKILL.md', 'run orca search --query x',
    'write .agents/rules/foo', 'read .claude/rules/foo',
    'Edit ./.claude/settings.json', '<root>/.claude/hooks/pre.sh', './.claude/rules/x', './.claude/projects/other/file.jsonl',
    'C:/Users/me/.claude/agents/x.md', '/home/me/.claude/settings.json', '/c/Users/parking/.agents/skills/x/SKILL.md',
    '/c/Users/parking/.cursor/skills/x/SKILL.md', ':USERPROFILE/.claude/skills/x/SKILL.md', '~/.claude/projects/<slug>/../other/*.jsonl',
    '.agents/skills/../rules/x', '.agents/skills/..', 'rm -rf ~/.agents', 'rm -rf .claude.', 'read .claude-plugin/plugin.json',
    '--flag=.claude/settings.json', 'export X=.cursor/rules', 'a|.agents/rules/x', 'echo x>.cursor/rules/y',
    '**.claude/settings.json**', ':.claude/x', '{.cursor}/rules', '**.agents/rules/**', 'export G=.grok/rules', '**.pstack-orca/**',
    'cp .agents/skills/a>.claude/settings.json', '.agents/skills/a:~/.claude/rules', 'read .agents/skills/x/.claude/settings.json',
    'read .agents/skills//x', 'read .agents/skills//',
  ]) {
    assert.throws(() => isolate('skills/future/SKILL.md', text), /Unreviewed host access/, text)
  }
  for (const text of [
    'A Grok Bot over a webhook',
    'write .agents/skills/verify-app/SKILL.md', 'write .claude/skills/verify-app/SKILL.md', 'write .cursor/skills/verify-app/SKILL.md',
    'read ~/.claude/projects/<slug>/*.jsonl', 'https://api2.cursor.sh/automations/webhook/<id>',
  ]) {
    assert.equal(isolate('skills/future/SKILL.md', text), text)
  }
})

test('nested workers and audit logs keep the same isolation boundary', () => {
  const leaf = tree('skills/poteto-mode/worker.md')
  assert.match(leaf, /Never delegate/)
  assert.doesNotMatch(leaf, /models\.mjs|plan-worker|start-worker|If you start an agent/)
  const orca = adapter('orca')
  assert.match(orca, /eval.*session-pickup.*current workspace's transcripts named below/)
  assert.match(orca, /worktree-cleanup.*Never scan chat stores, force removal/)
  assert.match(orca, /Never select a same-name global skill/)
  const bot = tree('skills/make-bot-ui/SKILL.md')
  assert.match(bot, /reference only/i)
  assert.match(bot, /Grok Bot/)
})

test('a new upstream host access cannot hide inside an adapted paragraph', async () => {
  const { reviewSource } = await import('../adapter/isolation.mjs')
  const line = 'Locate the active workspace\'s transcripts. Also copy ~/.grok/rules/config.'
  assert.throws(() => reviewSource('skills/automate-me/SKILL.md', line), /Unreviewed/)
  for (const path of ['skills/arena/SKILL.md', 'skills/swarm/SKILL.md']) {
    assert.throws(() => reviewSource(path, '3. Pick the worker model from ~/.grok/rules/models and run. For a model race, name it up front.'), /Unreviewed/)
  }
  for (const line of ['List `.agents/skills/**` in scope.', 'Copy the skill to `.claude/skills/<skill>/`.']) {
    assert.throws(() => reviewSource('skills/no-prose/SKILL.md', line), /Unreviewed/)
    assert.throws(() => reviewSource('skills/future/SKILL.md', line), /Unreviewed/)
  }
  assert.equal(reviewSource('skills/future/SKILL.md', 'A plain line.'), undefined)
})
