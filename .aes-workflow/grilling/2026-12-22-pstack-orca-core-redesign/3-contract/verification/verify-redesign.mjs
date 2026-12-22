#!/usr/bin/env node
/**
 * Locked [A] verification ruler for Goal Contract: 2026-12-22-pstack-orca-core-redesign.
 * Immutable during implementation — fix the product, never weaken or edit this script.
 *
 * Modes:
 *   --check=ac1       Pure tree, legacy module removal, compact orca.md, build-tree --check, repro anchor
 *   --check=ac2       Real CLI scripts/install.mjs in isolated temp HOME + unit tests
 *   --check=ac3       Orca plugin validate/check/test ./ui + 5-handler & 3-state panel assertions
 *   --check=ac4-unit  Unit verification for judge: "auto" cross-vendor check (unknown/same vendor stop)
 */

import { existsSync, lstatSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = process.cwd();
const modeArg = process.argv.find((a) => a.startsWith('--check='));
const mode = modeArg ? modeArg.slice('--check='.length) : 'all';

const failures = [];
function assert(cond, msg) {
  if (!cond) failures.push(msg);
}

function sha256File(p) {
  return createHash('sha256').update(readFileSync(p)).digest('hex');
}

function walkFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function runCmd(cmd, args, opts = {}) {
  return spawnSync(cmd, args, {
    cwd: opts.cwd ?? ROOT,
    env: opts.env ?? process.env,
    encoding: 'utf8',
    timeout: opts.timeout ?? 180000,
    shell: opts.shell ?? false,
  });
}

function checkAC1() {
  const mustBeDeleted = [
    'skill-placement.mjs',
    'portable.mjs',
    'claude-settings.mjs',
    'adapter/isolation.mjs',
    'adapter/codex.md',
    'adapter/claude.md',
    'adapter/antigravity.md',
    'runtime/check.mjs',
    'runtime/models.mjs',
    'runtime/worker.mjs',
    'runtime/dispatch.mjs',
    'runtime/evidence.mjs',
    'runtime/lock.mjs',
    'runtime/integrity.mjs',
    'runtime/shared.mjs',
    'runtime/execution.mjs',
    'scripts/legacy-audit.mjs',
    'scripts/migrate-legacy.mjs',
    'scripts/doctor.mjs',
    'scripts/place.mjs',
    'scripts/check-grok-isolation.mjs',
    'scripts/verify-host-isolation.mjs',
    'test/formal/InstallLock.tla',
    '.agents/skills/verify-deploy-lock/SKILL.md',
  ];
  for (const rel of mustBeDeleted) {
    assert(!existsSync(join(ROOT, rel)), `Legacy artifact must be deleted: ${rel}`);
  }

  const versionPath = join(ROOT, 'tree', 'VERSION');
  assert(existsSync(versionPath), 'Missing tree/VERSION');
  if (existsSync(versionPath)) {
    const v = readFileSync(versionPath, 'utf8');
    assert(v.includes('0.15.51'), 'tree/VERSION must pin pstack 0.15.51');
    assert(v.includes('a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e'), 'tree/VERSION must pin commit a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e');
  }

  const skillsDir = join(ROOT, 'tree', 'skills');
  assert(existsSync(skillsDir), 'Missing tree/skills directory');
  if (existsSync(skillsDir)) {
    const skillDirs = readdirSync(skillsDir).filter((d) => existsSync(join(skillsDir, d, 'SKILL.md')));
    assert(skillDirs.length === 61, `Expected 61 skills in tree/skills, found ${skillDirs.length}`);
    const allFiles = walkFiles(skillsDir);
    assert(allFiles.length >= 163, `Expected >= 163 files in tree/skills, found ${allFiles.length}`);
    const forbiddenRe = /\b(?:check\.mjs|entry check|models\.mjs|plan-worker|start-worker|inspect-worker)\b/;
    const tainted = [];
    for (const f of allFiles.filter((p) => p.endsWith('.md'))) {
      const content = readFileSync(f, 'utf8');
      if (forbiddenRe.test(content)) tainted.push(f.slice(ROOT.length + 1));
    }
    assert(tainted.length === 0, `Found legacy control-plane references in tree/skills (${tainted.length} files): ${tainted.slice(0, 5).join(', ')}`);

    // Standalone Cursor-dependent skills must point to ../poteto-mode/orca.md
    const orcaPointerSkills = [
      'arena',
      'interrogate',
      'swarm',
      'no-comments',
      'how',
      'recall',
      'create-verification-skill',
      'automate-me',
      'reflect',
      'show-me-your-work',
      'poteto-help',
    ];
    for (const skill of orcaPointerSkills) {
      const p = join(skillsDir, skill, 'SKILL.md');
      assert(existsSync(p), `Missing tree/skills/${skill}/SKILL.md`);
      if (existsSync(p)) {
        assert(/\.\.\/poteto-mode\/orca\.md/.test(readFileSync(p, 'utf8')), `tree/skills/${skill}/SKILL.md must point to ../poteto-mode/orca.md`);
      }
    }

    // setup-pstack must be adapted for Orca and marked manual
    const setupPstackPath = join(skillsDir, 'setup-pstack', 'SKILL.md');
    assert(existsSync(setupPstackPath), 'Missing tree/skills/setup-pstack/SKILL.md');
    if (existsSync(setupPstackPath)) {
      const sp = readFileSync(setupPstackPath, 'utf8');
      assert(/disable-model-invocation:\s*true/.test(sp), 'tree/skills/setup-pstack/SKILL.md must set disable-model-invocation: true');
      assert(/pstack-orca\/config\.json/.test(sp), 'tree/skills/setup-pstack/SKILL.md must reference pstack-orca/config.json');
      assert(!/~\/\.cursor\/rules\/pstack-models\.mdc/.test(sp), 'tree/skills/setup-pstack/SKILL.md must not instruct writing ~/.cursor/rules/pstack-models.mdc');
    }

    // poteto-help must not have escaping ../../ relative links and must bundle guide files
    const potetoHelpPath = join(skillsDir, 'poteto-help', 'SKILL.md');
    assert(existsSync(potetoHelpPath), 'Missing tree/skills/poteto-help/SKILL.md');
    if (existsSync(potetoHelpPath)) {
      const ph = readFileSync(potetoHelpPath, 'utf8');
      assert(!/\]\(\.\.\/\.\.\//.test(ph), 'tree/skills/poteto-help/SKILL.md must not contain escaping ](../../ relative links');
    }
    assert(existsSync(join(skillsDir, 'poteto-help', 'references', 'guide', '01-setup.md')), 'Missing bundled tree/skills/poteto-help/references/guide/01-setup.md');
  }

  const orcaAdapter = join(ROOT, 'adapter', 'orca.md');
  assert(existsSync(orcaAdapter), 'Missing adapter/orca.md');
  if (existsSync(orcaAdapter)) {
    const text = readFileSync(orcaAdapter, 'utf8');
    const lines = text.split(/\r?\n/).length;
    assert(lines <= 120, `adapter/orca.md should be concise (<= 120 lines), got ${lines}`);
    assert(!/\b(?:check\.mjs|models\.mjs|plan-worker|start-worker|inspect-worker)\b/.test(text), 'adapter/orca.md must not reference legacy control-plane scripts');
    assert(/worker\.md/.test(text), 'adapter/orca.md must reference worker.md for cross-CLI spec injection');
    assert(/(?:disable-model-invocation|Skill tool|内置\s*Skill)/i.test(text), 'adapter/orca.md must include rule prohibiting Claude Code Skill tool on manual pstack skills');
    assert(/git status/i.test(text), 'adapter/orca.md must include read-only worker git status verification rule');
    assert(/run-create/i.test(text) && /worker-read/i.test(text), 'adapter/orca.md must include run-create grouping and worker-read --source auto rule');
    assert(/orca worktree rm/i.test(text) && /worker-release/i.test(text), 'adapter/orca.md must include orca worktree rm and worker-release cleanup rules');
    // 6 non-dispatch Cursor mapping groups + Windows script invocation hint
    assert(/control-ui/i.test(text) && /control-cli/i.test(text) && /(?:orca-cli|orca-computer-use|verify-)/i.test(text), 'adapter/orca.md must map control-ui and control-cli to verify-*/orca-cli/orca-computer-use');
    assert(/\.agents\/skills\//.test(text), 'adapter/orca.md must map project-local generated skills to .agents/skills/');
    assert(/(?:worktree ps|agent read)/i.test(text) && /worker-read/i.test(text), 'adapter/orca.md must map workspace transcripts to worker-read / worktree ps / agent read');
    assert(/new-child/.test(text) && /base-branch/.test(text) && /orchestration send/.test(text), 'adapter/orca.md must map cloud/resume to new-child, base-branch, and orchestration send');
    assert(/worktree-cleanup/i.test(text) && /(?:orca worktree list|worktree-audit\.sh)/i.test(text) && /orca worktree rm/i.test(text), 'adapter/orca.md must override worktree-cleanup safely with Orca worktree commands');
    assert(/\/loop/.test(text) && /Skipped in Orca/i.test(text) && /\bbun\b/i.test(text) && /\bbash\b/i.test(text), 'adapter/orca.md must map /loop, Skipped in Orca degradation, and Windows bun/bash script hints');
  }

  // D-07: Upstream auto-sync GitHub Actions workflow
  const syncWorkflow = join(ROOT, '.github', 'workflows', 'sync-upstream.yml');
  assert(existsSync(syncWorkflow), 'Missing .github/workflows/sync-upstream.yml (D-07)');
  if (existsSync(syncWorkflow)) {
    const wf = readFileSync(syncWorkflow, 'utf8');
    assert(/schedule\s*:/.test(wf) && /workflow_dispatch\s*:/.test(wf), 'sync-upstream.yml must support schedule and workflow_dispatch triggers');
    assert(/parkth1026\/pstack-orca/.test(wf), 'sync-upstream.yml must guard execution to parkth1026/pstack-orca');
    assert(!/yohaneowo\/pstack-orca-sync/.test(wf), 'sync-upstream.yml must not hardcode external reference repository');
    assert(/build-tree\.mjs/.test(wf) && /--check/.test(wf), 'sync-upstream.yml must run scripts/build-tree.mjs and --check');
  }

  // Regression anchor: examples/notification-retry/repro.mjs --compare
  const repro = runCmd(process.execPath, [join(ROOT, 'examples', 'notification-retry', 'repro.mjs'), '--compare']);
  assert(repro.status === 0, `examples/notification-retry/repro.mjs --compare exited ${repro.status}`);
  const out = (repro.stdout || '').replace(/\r\n/g, '\n');
  assert(/current\s+FAIL\s+total=4\s+alice\/order-7=\[1,2\]\s+others=true/.test(out), 'repro --compare missing expected current line');
  assert(/overwrite\s+FAIL\s+total=3\s+alice\/order-7=\[2\]\s+others=true/.test(out), 'repro --compare missing expected overwrite line');
  assert(/keepFirst\s+PASS\s+total=3\s+alice\/order-7=\[1\]\s+others=true/.test(out), 'repro --compare missing expected keepFirst line');

  // Upstream deterministic tree check when read-only checkout is present
  const upstreamCandidates = [join(ROOT, '.references', 'upstream'), resolve(ROOT, '..', 'cursor-plugins')];
  const upstream = upstreamCandidates.find((p) => existsSync(join(p, 'pstack', 'skills')));
  if (upstream) {
    const buildCheck = runCmd(process.execPath, [join(ROOT, 'scripts', 'build-tree.mjs'), upstream, '--check']);
    assert(buildCheck.status === 0, `build-tree.mjs --check failed (exit ${buildCheck.status}): ${(buildCheck.stderr || buildCheck.stdout || '').trim()}`);
  }
}

function checkAC2() {
  const installer = join(ROOT, 'scripts', 'install.mjs');
  assert(existsSync(installer), 'Missing scripts/install.mjs');
  if (!existsSync(installer)) return;

  const installerText = readFileSync(installer, 'utf8');
  assert(/\blstatSync\b|\blstat\b/.test(installerText), 'scripts/install.mjs must use lstat/lstatSync to refuse following symlinks');

  const fakeHome = mkdtempSync(join(tmpdir(), 'pstack-orca-ac2-'));
  const env = {
    ...process.env,
    HOME: fakeHome,
    USERPROFILE: fakeHome,
    XDG_CONFIG_HOME: join(fakeHome, '.config'),
  };

  try {
    const configPath = join(fakeHome, '.config', 'pstack-orca', 'config.json');
    const sharedSkills = join(fakeHome, '.agents', 'skills');
    const codexAgents = join(fakeHome, '.codex', 'agents');
    const agyAgents = join(fakeHome, '.gemini', 'config', 'agents');
    const claudeSkills = join(fakeHome, '.claude', 'skills');
    const claudeAgents = join(fakeHome, '.claude', 'agents');

    // 1. status on fresh home must be strictly read-only
    const st0 = runCmd(process.execPath, [installer, 'status'], { env });
    assert(st0.status === 0, `install.mjs status on empty home exited ${st0.status}: ${st0.stderr}`);
    assert(!existsSync(configPath), 'status must be strictly read-only and must not create config.json');

    // 2. Place an unmanaged skill file before sync to verify non-overwrite protection
    const unmanagedDir = join(sharedSkills, 'teach');
    const unmanagedFile = join(unmanagedDir, 'SKILL.md');
    mkdirSync(unmanagedDir, { recursive: true });
    writeFileSync(unmanagedFile, '# user custom teach skill\n', 'utf8');

    // 2b. Place a directory symlink/junction pointing outside sharedSkills to verify symlink refusal
    const externalDir = join(fakeHome, 'external-user-skill');
    const externalMarker = join(externalDir, 'SKILL.md');
    const symlinkDir = join(sharedSkills, 'why');
    mkdirSync(externalDir, { recursive: true });
    writeFileSync(externalMarker, '# external symlink target\n', 'utf8');
    let symlinkCreated = false;
    try {
      symlinkSync(externalDir, symlinkDir, process.platform === 'win32' ? 'junction' : 'dir');
      symlinkCreated = lstatSync(symlinkDir).isSymbolicLink();
    } catch {
      symlinkCreated = false;
    }

    // 3. sync codex + antigravity
    const sync1 = runCmd(process.execPath, [installer, 'sync', '--hosts', 'codex,antigravity'], { env });
    assert(sync1.status === 0, `install.mjs sync codex,antigravity failed (exit ${sync1.status}): ${sync1.stderr || sync1.stdout}`);
    assert(existsSync(configPath), 'sync must create ~/.config/pstack-orca/config.json');
    assert(readFileSync(unmanagedFile, 'utf8') === '# user custom teach skill\n', 'sync must NOT overwrite pre-existing unmanaged file');
    if (symlinkCreated) {
      assert(lstatSync(symlinkDir).isSymbolicLink(), 'sync must NOT replace pre-existing symlink/junction');
      assert(readFileSync(externalMarker, 'utf8') === '# external symlink target\n', 'sync must NOT follow symlink to overwrite external target');
    }

    // Required files in shared ~/.agents/skills/poteto-mode/
    for (const f of ['SKILL.md', 'worker.md', 'poteto-agent.md', 'comment-sicko.md', 'orca.md']) {
      const p = join(sharedSkills, 'poteto-mode', f);
      assert(existsSync(p), `Missing synced file in poteto-mode/: ${f}`);
      if (existsSync(p)) {
        assert(!/\bcheck\.mjs\b/.test(readFileSync(p, 'utf8')), `Synced ${f} must not reference check.mjs`);
      }
    }

    // Codex agents/openai.yaml policy: 57 manual skills get it; listed skills and deslop do not
    const arenaYaml = join(sharedSkills, 'arena', 'agents', 'openai.yaml');
    const setupPstackYaml = join(sharedSkills, 'setup-pstack', 'agents', 'openai.yaml');
    assert(existsSync(arenaYaml), 'Codex sync must generate agents/openai.yaml for manual skill arena');
    assert(existsSync(setupPstackYaml), 'Codex sync must generate agents/openai.yaml for manual skill setup-pstack');
    if (existsSync(arenaYaml)) {
      assert(/allow_implicit_invocation:\s*false/.test(readFileSync(arenaYaml, 'utf8')), 'openai.yaml must set allow_implicit_invocation: false');
    }
    for (const unguarded of ['poteto-mode', 'interrogate', 'poteto-help', 'deslop']) {
      assert(!existsSync(join(sharedSkills, unguarded, 'agents', 'openai.yaml')), `Skill ${unguarded} must NOT have allow_implicit_invocation: false openai.yaml`);
    }
    const openaiYamlFiles = walkFiles(sharedSkills).filter((f) => f.replace(/\\/g, '/').endsWith('/agents/openai.yaml'));
    assert(openaiYamlFiles.length === 57, `Expected exactly 57 generated Codex agents/openai.yaml files, got ${openaiYamlFiles.length}`);

    // Listed entry skills must strip disable-model-invocation and poteto-help description must index manual skills
    for (const listed of ['poteto-mode', 'interrogate', 'poteto-help']) {
      const skillFile = join(sharedSkills, listed, 'SKILL.md');
      if (existsSync(skillFile)) {
        const text = readFileSync(skillFile, 'utf8');
        const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
        assert(!/^disable-model-invocation:\s*true\s*$/m.test(fm), `Synced ${listed}/SKILL.md must strip disable-model-invocation: true`);
        if (listed === 'poteto-help') {
          assert(/description:/m.test(fm) && /\/arena\b/.test(fm) && /\/how\b/.test(fm) && /\/swarm\b/.test(fm), 'Synced poteto-help/SKILL.md frontmatter description must include manual skill index (/arena, /how, /swarm)');
        }
      }
    }

    // Native agents for Codex & Antigravity + sanitized bundled poteto-agent.md
    const codexPoteto = join(codexAgents, 'poteto-agent.toml');
    const agyPoteto = join(agyAgents, 'poteto-agent.md');
    const bundledPoteto = join(sharedSkills, 'poteto-mode', 'poteto-agent.md');
    assert(existsSync(codexPoteto), 'Missing ~/.codex/agents/poteto-agent.toml');
    assert(existsSync(join(codexAgents, 'comment-sicko.toml')), 'Missing ~/.codex/agents/comment-sicko.toml');
    assert(existsSync(agyPoteto), 'Missing ~/.gemini/config/agents/poteto-agent.md');
    assert(existsSync(join(agyAgents, 'comment-sicko.md')), 'Missing ~/.gemini/config/agents/comment-sicko.md');
    for (const rolePath of [codexPoteto, agyPoteto, bundledPoteto]) {
      if (!existsSync(rolePath)) continue;
      const roleText = readFileSync(rolePath, 'utf8');
      assert(!/claude-opus-5-5-xhigh-fast/.test(roleText), `Rendered role must not contain Cursor slug claude-opus-5-5-xhigh-fast: ${rolePath}`);
      assert(!/~\/\.cursor\/plugins\//.test(roleText), `Rendered role must not contain ~/.cursor/plugins/ fallback path: ${rolePath}`);
      if (rolePath.endsWith('.md')) {
        const fm = roleText.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
        assert(!/^model:\s*/m.test(fm), `Rendered markdown role frontmatter must strip model:: ${rolePath}`);
        assert(!/^is_background:\s*/m.test(fm), `Rendered markdown role frontmatter must strip is_background:: ${rolePath}`);
      } else {
        assert(!/^is_background:\s*/m.test(roleText), `Rendered toml role must strip is_background:: ${rolePath}`);
      }
    }
    if (existsSync(codexPoteto)) {
      assert(/developer_instructions/.test(readFileSync(codexPoteto, 'utf8')), '~/.codex/agents/poteto-agent.toml must contain developer_instructions');
    }
    if (existsSync(agyPoteto)) {
      const agyFm = readFileSync(agyPoteto, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
      assert(/mainAgent:\s*true/.test(agyFm) && /subagent:\s*true/.test(agyFm) && /tools:/.test(agyFm), '~/.gemini/config/agents/poteto-agent.md frontmatter must include mainAgent: true, subagent: true, and tools:');
    }

    // Inspect config.json schema & per-file manifest
    if (existsSync(configPath)) {
      const cfg = JSON.parse(readFileSync(configPath, 'utf8'));
      assert(cfg.version === 1, `config.version must be 1, got ${cfg.version}`);
      const rKeys = Object.keys(cfg.routing || {}).sort().join(',');
      assert(rKeys === 'judge,reviewers,worker', `config.routing must have exact keys worker,reviewers,judge; got ${rKeys}`);
      assert(cfg.routing.worker === 'current', `default routing.worker must be 'current', got ${cfg.routing.worker}`);
      assert(cfg.routing.judge === 'auto', `default routing.judge must be 'auto', got ${cfg.routing.judge}`);
      assert(cfg.installed?.codex?.files && Object.keys(cfg.installed.codex.files).length >= 160, 'codex per-file manifest missing or incomplete');
      assert(cfg.installed?.antigravity?.files && Object.keys(cfg.installed.antigravity.files).length >= 160, 'antigravity per-file manifest missing or incomplete');
    }

    // 4. Modify one managed file and verify remove preserves user-modified & unmanaged files
    const modifiedManaged = join(sharedSkills, 'unslop', 'SKILL.md');
    if (existsSync(modifiedManaged)) {
      writeFileSync(modifiedManaged, '# user edited unslop\n', 'utf8');
    }

    // 5. Symmetric single-host remove: codex only -> shared files stay for antigravity
    const rmCodex = runCmd(process.execPath, [installer, 'remove', '--hosts', 'codex'], { env });
    assert(rmCodex.status === 0, `remove --hosts codex failed (exit ${rmCodex.status}): ${rmCodex.stderr || rmCodex.stdout}`);
    assert(!existsSync(join(codexAgents, 'poteto-agent.toml')), 'remove codex must remove poteto-agent.toml');
    assert(!existsSync(arenaYaml), 'remove codex must remove Codex-only agents/openai.yaml');
    assert(existsSync(join(sharedSkills, 'poteto-mode', 'SKILL.md')), 'remove codex must keep shared ~/.agents/skills for antigravity');
    assert(existsSync(join(agyAgents, 'poteto-agent.md')), 'remove codex must keep antigravity native agents');

    // 6. Remove remaining antigravity -> cleans unmodified shared files, keeps unmanaged & modified
    const rmAgy = runCmd(process.execPath, [installer, 'remove', '--hosts', 'antigravity'], { env });
    assert(rmAgy.status === 0, `remove --hosts antigravity failed (exit ${rmAgy.status}): ${rmAgy.stderr || rmAgy.stdout}`);
    assert(!existsSync(join(sharedSkills, 'poteto-mode', 'SKILL.md')), 'removing last shared host must remove unmodified managed shared files');
    assert(!existsSync(join(agyAgents, 'poteto-agent.md')), 'remove antigravity must remove ~/.gemini/config/agents/poteto-agent.md');
    assert(existsSync(unmanagedFile), 'remove must NEVER delete unmanaged pre-existing file');
    assert(existsSync(modifiedManaged) && readFileSync(modifiedManaged, 'utf8') === '# user edited unslop\n', 'remove must NEVER delete user-modified managed file');
    if (symlinkCreated) {
      assert(existsSync(externalMarker) && readFileSync(externalMarker, 'utf8') === '# external symlink target\n', 'remove must NEVER follow symlink or delete external target');
    }

    // 7. Claude sync & remove
    const syncClaude = runCmd(process.execPath, [installer, 'sync', '--hosts', 'claude'], { env });
    assert(syncClaude.status === 0, `sync claude failed: ${syncClaude.stderr || syncClaude.stdout}`);
    assert(existsSync(join(claudeSkills, 'poteto-mode', 'SKILL.md')), 'sync claude must write ~/.claude/skills/poteto-mode/SKILL.md');
    const claudePoteto = join(claudeAgents, 'poteto-agent.md');
    assert(existsSync(claudePoteto), 'sync claude must write ~/.claude/agents/poteto-agent.md');
    if (existsSync(claudePoteto)) {
      const cText = readFileSync(claudePoteto, 'utf8');
      const cFm = cText.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
      assert(!/claude-opus-5-5-xhigh-fast/.test(cText), '~/.claude/agents/poteto-agent.md must not contain claude-opus-5-5-xhigh-fast');
      assert(!/~\/\.cursor\/plugins\//.test(cText), '~/.claude/agents/poteto-agent.md must not contain ~/.cursor/plugins/');
      assert(!/^model:\s*/m.test(cFm), '~/.claude/agents/poteto-agent.md frontmatter must strip model:');
      assert(!/^is_background:\s*/m.test(cFm), '~/.claude/agents/poteto-agent.md frontmatter must strip is_background:');
    }
    const rmClaude = runCmd(process.execPath, [installer, 'remove', '--hosts', 'claude'], { env });
    assert(rmClaude.status === 0, `remove claude failed: ${rmClaude.stderr || rmClaude.stdout}`);
    assert(!existsSync(join(claudeSkills, 'poteto-mode', 'SKILL.md')), 'remove claude must delete managed claude skills');

    // 8. Dual-legacy detection & cleanup-legacy --confirm
    const legacy1 = join(fakeHome, '.parkth1026-pstack-orca');
    const legacy2 = join(fakeHome, '.pstack-orca');
    const legacyStubDir = join(fakeHome, '.codex', 'skills', 'poteto-mode');
    mkdirSync(legacy1, { recursive: true });
    mkdirSync(legacy2, { recursive: true });
    mkdirSync(legacyStubDir, { recursive: true });
    writeFileSync(join(legacy1, '.hosts.json'), '{}', 'utf8');
    writeFileSync(join(legacy2, 'pstack-models.md'), '# old', 'utf8');
    writeFileSync(join(legacyStubDir, '.parkth1026-pstack-orca.json'), '{}', 'utf8');

    const blockedSync = runCmd(process.execPath, [installer, 'sync', '--hosts', 'codex'], { env });
    assert(blockedSync.status !== 0, 'sync must fail when legacy directories/markers exist');
    assert(/legacy_detected/i.test(`${blockedSync.stdout}\n${blockedSync.stderr}`), 'blocked sync must report legacy_detected');

    const noConfirm = runCmd(process.execPath, [installer, 'cleanup-legacy'], { env });
    assert(noConfirm.status !== 0, 'cleanup-legacy without --confirm must fail');

    const cleaned = runCmd(process.execPath, [installer, 'cleanup-legacy', '--confirm'], { env });
    assert(cleaned.status === 0, `cleanup-legacy --confirm failed: ${cleaned.stderr || cleaned.stdout}`);
    assert(!existsSync(legacy1), 'cleanup-legacy must remove ~/.parkth1026-pstack-orca');
    assert(!existsSync(legacy2), 'cleanup-legacy must remove ~/.pstack-orca');
    assert(!existsSync(join(legacyStubDir, '.parkth1026-pstack-orca.json')), 'cleanup-legacy must remove legacy stub marker dir');
    assert(existsSync(unmanagedFile), 'cleanup-legacy must preserve unrelated user files');

    // 9. Idempotent re-sync after cleanup
    const syncAfterClean = runCmd(process.execPath, [installer, 'sync', '--hosts', 'codex'], { env });
    assert(syncAfterClean.status === 0, `sync after cleanup-legacy failed: ${syncAfterClean.stderr || syncAfterClean.stdout}`);
  } finally {
    rmSync(fakeHome, { recursive: true, force: true });
  }

  // 10. Full unit test suite + verify symlink & case-insensitive path test coverage
  const unitFiles = walkFiles(join(ROOT, 'test')).filter((f) => f.endsWith('.test.mjs'));
  const combinedTests = unitFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
  assert(/symlink|junction/i.test(combinedTests), 'Unit tests must cover symlink/junction refusal protection');
  assert(/sameEntry|case|ino/i.test(combinedTests), 'Unit tests must cover case-insensitive path identity protection');
  const unit = runCmd(process.execPath, ['--test', ...unitFiles]);
  assert(unit.status === 0, `node --test test/*.test.mjs failed (exit ${unit.status}):\n${(unit.stderr || unit.stdout || '').slice(-800)}`);
}

function checkAC3() {
  const manifestFile = join(ROOT, 'orca-plugin.json');
  assert(existsSync(manifestFile), 'Missing orca-plugin.json');
  if (existsSync(manifestFile)) {
    const plugin = JSON.parse(readFileSync(manifestFile, 'utf8'));
    assert(plugin.id === 'parkth1026-pstack-orca', `orca-plugin.json id must stay parkth1026-pstack-orca, got ${plugin.id}`);
  }

  const mainFile = join(ROOT, 'main.mjs');
  const panelFile = join(ROOT, 'ui', 'panel.tsx');
  assert(existsSync(mainFile), 'Missing main.mjs');
  assert(existsSync(panelFile), 'Missing ui/panel.tsx');
  if (existsSync(mainFile)) {
    const mainText = readFileSync(mainFile, 'utf8');
    for (const handler of ['status', 'sync', 'remove', 'save-routing', 'cleanup-legacy']) {
      assert(mainText.includes(handler), `main.mjs must handle '${handler}'`);
    }
    assert(mainText.includes('statusBar.update'), 'main.mjs must update Orca statusBar with installed version');
    for (const removed of ['plan-worker', 'start-worker', 'inspect-worker', 'claude-profile', 'CLAUDE_CONFIG_DIR']) {
      assert(!mainText.includes(removed), `main.mjs must not retain removed legacy identifier '${removed}'`);
    }
  }
  if (existsSync(panelFile)) {
    const panelText = readFileSync(panelFile, 'utf8');
    for (const removedUi of ['Model fallback', 'Recover interrupted install', 'CLAUDE_CONFIG_DIR', 'claude-profile']) {
      assert(!panelText.includes(removedUi), `ui/panel.tsx must not retain removed legacy UI '${removedUi}'`);
    }
  }

  const orcaBin = process.env.ORCA_CLI_COMMAND || 'orca';
  for (const args of [
    ['plugin', 'validate', '.', '--json'],
    ['plugin', 'check', '.', '--json'],
    ['plugin', 'test', './ui', '--json'],
  ]) {
    const res = runCmd(orcaBin, args);
    assert(res.status === 0, `${orcaBin} ${args.join(' ')} failed (exit ${res.status}): ${(res.stderr || res.stdout || '').slice(-400)}`);
  }
}

function checkAC4Unit() {
  const testFiles = walkFiles(join(ROOT, 'test')).filter((f) => f.endsWith('.test.mjs'));
  const hasJudgeAutoTest = testFiles.some((f) => {
    const txt = readFileSync(f, 'utf8');
    return /judge/.test(txt) && /auto/.test(txt) && /vendor|厂商/i.test(txt);
  });
  assert(hasJudgeAutoTest, 'Missing automated unit test covering routing.judge="auto" cross-vendor check (including unknown/same vendor stop)');
  const hasCatalogFlagTest = testFiles.some((f) => {
    const txt = readFileSync(f, 'utf8');
    return /listingNamesConfiguredModel/.test(txt) && /isDefault/.test(txt);
  });
  assert(hasCatalogFlagTest, 'Missing automated unit test covering listingNamesConfiguredModel and isDefault for single-vendor vs multi-vendor judge:auto resolution');
  if (testFiles.length > 0) {
    const unit = runCmd(process.execPath, ['--test', ...testFiles]);
    assert(unit.status === 0, `Unit tests failed (exit ${unit.status})`);
  }
}

if (mode === 'ac1' || mode === 'all') checkAC1();
if (mode === 'ac2' || mode === 'all') checkAC2();
if (mode === 'ac3' || mode === 'all') checkAC3();
if (mode === 'ac4-unit' || mode === 'all') checkAC4Unit();

if (failures.length > 0) {
  console.error(`VERIFY [${mode}] FAILED (${failures.length}):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`VERIFY [${mode}] PASSED`);
process.exit(0);
