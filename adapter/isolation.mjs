import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { nativeHosts } from '../runtime/execution.mjs';

const read = '`node "<pstack>/runtime/models.mjs" read`';
const route = '`node "<pstack>/runtime/models.mjs" route <actual-host> --role "<role label>" <target|current-cli|auto|inherit-parent|peer-1|peer-2> [model [effort]]`';
const native = 'In ' + Object.keys(nativeHosts).map(host => '`' + host + '-native`').join(' / ') + ' mode';
const catalog = 'In `orca` or `catalog` mode run ' + read + ' for this role. Before each catalog dispatch run ' + route + ' with its exact configured entry. Use this route for preview. In Orca use `plan-worker` then `start-worker` in the verified adapter. Only the coordinator dispatches. Stop on failure or mismatch.';
const dispatch = native + ' follow the verified adapter, check the native role and inherit the parent model and effort. Skip all catalog instructions. ' + catalog;
const review = 'For a plain review, stay read-only and local. Skip no-comments and all editing steps. Respect the requested scope. Report findings with file, line, evidence and impact, or say no verified findings. Do not start Arena, require another vendor or simulate reviewers.';
const history = "Use only this workspace's transcripts: those the user supplied, the current session, or the sources the adapter names for the verified mode. Never read another project's transcripts or search across projects.";
const stub = 'Write the stub as a plain UTF-8 regular file without symlinks, junctions, or hard links. Copy `name`, `description`, and any `disable-model-invocation: true` field from the canonical YAML frontmatter so the stub frontmatter matches. Write a two-sentence delegating body that instructs reading the canonical `SKILL.md` under `.agents/skills/` from the repository root in full and resolving `features/`, `scripts/`, and `references/` relative to that canonical `.agents/skills/` directory.';
const dedupe = 'Treat a `.claude/skills/` delegating stub and its canonical `.agents/skills/` target as one skill. Edit the canonical `.agents/skills/` skill in place and sync the `.claude/skills/` stub frontmatter when frontmatter changes.';
const install = 'Open **pstack setup**, select agents, preview the paths and confirm. For private Claude Code, launch with the CLAUDE_CONFIG_DIR shown in status. Open a new Orca chat. Codex uses `$poteto-mode`. Claude Code, Antigravity CLI, OMP and ZCode use `/poteto-mode`. For other agents, open the pstack status, copy the portable SKILL.md path and ask the agent to read it with its Orca ID and the skill name `poteto-mode`.';
const config = 'In Orca run `/setup-pstack` once (`$setup-pstack` in Codex, or `setup-pstack` through the portable entry). Review the recommended budget and grouped roles, or customize them. Repeat to check existing settings without rewriting them. Run setup before the first dispatch. If a shared role becomes unavailable, stop only that role.';
const setup = readFileSync(new URL('./setup-pstack.md', import.meta.url), 'utf8').trimEnd();

const rules = {
  'skills/poteto-mode/worker.md': [
    [/^You are working/, 'Run the exact entry check in your brief before opening task files. Stop on an unknown host, source or release mismatch. No kickoff may override isolation. In Orca use only the verified release and the instructions assigned to your role. Leave model selection, setup, dispatch and the playbook to the coordinator. ' + native + ' verify the role, adapter and parent entry and inherit the parent model and effort.\n\nYou are working'],
    [/^- If you start an agent, .*$/m, '- Never delegate, start another worker or run the parent playbook.'],
  ],
  'skills/no-comments/SKILL.md': [
    ['1. Spawn `Task`', '1. In Orca use the verified adapter for `plan-worker` and `start-worker` with workflow `no-comments` and an explicit file or diff scope. Skip this step on a read-only review. The generated brief contains the role body. Outside Orca spawn `Task`'],
  ],
  'skills/make-bot-ui/SKILL.md': [
    ['Use when building', 'Upstream reference only. Describes building'],
    ['Build a page the user clicks.', 'This upstream recipe is reference only. For local UI work use a mock endpoint. Stop before routine creation, external calls, credential collection or deployment. Do not execute the recipe below.\n\nBuild a page the user clicks.'],
  ],
  'agents/poteto-agent.md': [
    [/^model: .*?\r?\n/m, ''],
    [/Use the absolute path your parent gave you\..*?stop and tell your parent\./, 'Read `<pstack>/skills/poteto-mode/SKILL.md` only from the verified private release. Stop and tell your parent if that source is unavailable or ambiguous.'],
  ],
  'skills/setup-pstack/SKILL.md': [
    [/writes an always-applied rule that overrides the skill defaults/, 'saves private role settings'],
    [/^Write `~\/\.cursor\/rules\/pstack-models\.mdc`[\s\S]*?^### 8\. Offer a formal verification skill[\s\S]*$/m, setup + '\n'],
  ],
  'skills/poteto-mode/SKILL.md': [
    ['Before review → **no-comments**.', 'Before review → **no-comments** except for a read-only review.'],
    [/^- Starting any agent, .*$/m, '- In Orca submit the task only. The managed `start-worker` command supplies the entire kickoff. Outside Orca start every delegate brief with the absolute path in `Read <path>/worker.md before anything else.` and follow the verified host adapter.'],
    ['and an explicit model per role, Project workers included.', 'and a verified route per role, Project workers included.'],
    [/^\*\*Use `subagent_type:.*?^(\*\*Defaults for every .*?Project workers included\.).*?(Each code playbook .*?`swarm workers`\.).*?^You own every subagent/ms,
      'The parent owns the playbook and every dispatch. ' + native + ' verify the role before dispatch and follow only the selected adapter. Inherit model and effort. Skip all catalog defaults. A delegate never starts another agent.\n\n' +
      '- Standalone Codex uses `spawn_agent` with `agent_type="poteto-agent"` and `fork_turns="none"`.\n' +
      '- Standalone Claude Code uses `Agent` with `subagent_type: "poteto-agent"`.\n' +
      '- Standalone Antigravity CLI uses `invoke_subagent` with the registered `poteto-agent`.\n\n' +
      '**Catalog-based sessions only.** In Orca use `plan-worker` in the verified adapter. For `current-cli`, use the active CLI defaults without a parent model. Direct playbook delegates use poteto-agent even with `inherit-parent` or `auto`. These choices inherit the exact parent model without changing the role. Routed skills set their own role. In other catalog sessions use poteto-agent for direct delegates. $1 $2 ' + catalog + ' Panel seats keep their configured level. Verification uses `swarm workers`. User-named review hosts use `node "<pstack>/runtime/models.mjs" route <actual-host> --named <agent>` (host-default passthrough), un-named multi-host plan or code reviews use `interrogate reviewers`, and `arena cross-judge pool` is reserved exclusively for Arena Phase C. To change the catalog configuration, run `/setup-pstack` and confirm the new table first.\n\nYou own every subagent'],
    [/^## Non-negotiables/m, native + ' apply the following rules before all triggers below. ' + review + ' For bug fixes and features follow the original playbook with the verified host adapter determining tool, model and delegation rules.\n\n$&'],
  ],
  'skills/swarm/SKILL.md': [
    [/^3\. Pick the worker model .*?(For a model race, .*?up front\.).*$/m, '3. ' + dispatch + ' For catalog sessions use `swarm workers`. $1'],
    [/^Spawn all N workers .*$/m, native + ' use only the verified local role in the adapter. Stop if a required model race or cloud environment is unavailable. In catalog sessions use the following instructions. $&'],
    [/, left unset for `auto` or `inherit-parent`/, ' returned by the runtime'],
  ],
  'skills/arena/SKILL.md': [
    [/^Open a todolist/m, native + ' stop here before any fan-out. A cross-vendor judge is unavailable. Never simulate a second vendor.\n\n$&'],
    [/^3\. Pick the runners .*$/m, '3. For Arena only (skip this judge check in Interrogate), before fan-out, verify through `arena cross-judge pool` routes that the configured pool has at least one `judge.kind: "static"` seat from a known `judge.vendor` different from the actual parent. If none qualifies or the parent vendor is unknown, stop Arena before spending on candidates. Use `arena runners`. Keep at least two runners. ' + catalog + ' Assign more seats for multiple design directions if configured.'],
    [/^After all Phase B candidates complete, .*?(While you read in Phase D, .*)$/m, 'After all Phase B candidates complete, choose one readonly judge from `arena cross-judge pool` in order, preferring an eligible seat whose host or model was not a Phase B runner when another eligible seat exists. Require a known vendor different from the parent. Fable counts as Claude. Exclude `current-cli`, `auto`, `inherit-parent`, and defaults-only hosts. ' + catalog + ' For a `dynamic` seat (`judge.kind: "dynamic"`), verify from the `start-worker` result (`receipt.model`) that the effective model is allowed and from a known vendor different from the parent; otherwise stop that worker and fall back to the next eligible seat. $1'],
  ],
  'skills/interrogate/SKILL.md': [
    [/^Adversaries try/m, native + ' skip the panel instructions below. ' + review + ' If a multi-vendor review is explicitly required, report it unavailable and stop.\n\n$&'],
    ['Read the `interrogate reviewers` line in place of `arena runners`.', 'Use `interrogate reviewers` in place of `arena runners`. ' + catalog],
  ],
  'skills/poteto-help/SKILL.md': [
    [/^- No `~\/\.cursor\/rules\/pstack-models\.mdc`.*$/m, '- ' + native + ' use the command from the verified adapter. Do not offer setup, read model settings or suggest Cursor shortcuts. For other modes check ' + read + '. Missing settings block catalog delegation until `/setup-pstack` runs.'],
    [', and mention once that a Custom Mode keeps it on', ''],
    [/^Whether `\/poteto-mode` stays on[\s\S]*?(?=^## Pick a skill)/m, 'Use the command and registered role from the selected adapter for each new task.\n\n'],
    ['It was started with Enter. Start it as a Custom Mode, or start each task with `/poteto-mode`.', 'Start each task with the command in your adapter.'],
    ['When the model rule is missing', 'Only in catalog-based sessions, when the model rule is missing'],
    ['pick a model for each role and a reasoning budget now', 'review the recommended budget and roles now'],
    ['Pick a model for each role and a reasoning budget', 'Check settings or confirm a recommended budget'],
    ['every role keeps its default model', 'delegation remains unavailable'],
    ['The rule from `/setup-pstack` applies to new chats. Start one.', 'In native mode check the host session model. In catalog sessions check the private settings and dispatch result.'],
  ],
  'skills/automate-me/SKILL.md': [
    [/^Look recursively for `\.cursor\/skills\/\*\*\/\*-mode\/SKILL\.md` and `~\/\.cursor\/skills\/\*-mode\/SKILL\.md` matching/m, 'Look recursively in `.agents/skills/`, `.claude/skills/` and `.cursor/skills/` for `*-mode/SKILL.md` matching'],
    ['(`.cursor/skills/<handle>/`), not only at the top level.', '(such as `.agents/skills/<handle>/`), not only at the top level. ' + dedupe],
    [/^- Path: preserve an existing mode skill's category\..*$/m, "- Path: preserve an existing mode skill's category under `.agents/skills/`. For a new mode, use `.agents/skills/<handle>/<handle>-mode/SKILL.md` when the repo has an established personal category for that handle, or default to `.agents/skills/<handle>-mode/SKILL.md` in the project. Also write `.claude/skills/<handle>-mode/SKILL.md` pointing to that canonical `.agents/skills/` skill file and directory. " + stub],
    [/^Locate the active workspace's transcripts.*$/m, history],
    [/Cursor's built-in `create-skill`/g, "the adapter's `create-skill` guidance"],
  ],
  'skills/reflect/SKILL.md': [
    ['Read the whole transcript.', history + ' Read the whole current transcript.'],
    [/^Never edit a skill under .*$/m, "Before approval show the destination in this project: an existing project skill under `.agents/skills/<skill>/`, `.claude/skills/<skill>/` or `.cursor/skills/<skill>/` is edited in place after approval. " + dedupe + " Never modify a bundled pstack skill in the release, write one to a user-level skill directory, or copy one into a project skill directory under its bundled name. A project customization of a bundled skill uses a distinct project-specific name under `.agents/skills/` with its matching `.claude/skills/` delegating stub. Never overwrite an unrelated skill, open a PR or push."],
  ],
  'skills/create-formal-verification-skill/SKILL.md': [
    ['Write a project-local skill with', 'Write a project-local skill in `.agents/skills/<name>/SKILL.md` with'],
    ['leave no placeholders.', 'leave no placeholders. Also write `.claude/skills/<name>/SKILL.md` pointing to `.agents/skills/<name>/SKILL.md` and `.agents/skills/<name>/`. ' + stub],
  ],
  'skills/create-verification-skill/SKILL.md': [
    ['(`.cursor/skills/verify-<app>/`)', '(`.agents/skills/verify-<app>/`)'],
    ['Write `.cursor/skills/verify-<app>/SKILL.md`', 'Write `.agents/skills/verify-<app>/SKILL.md`'],
    [/^## 3\. Seed the feature map/m, 'Also write `.claude/skills/verify-<app>/SKILL.md` pointing to `.agents/skills/verify-<app>/SKILL.md` and `.agents/skills/verify-<app>/`. ' + stub + '\n\n## 3. Seed the feature map'],
    ['Create `.cursor/skills/verify-<app>/features/README.md`', 'Create `.agents/skills/verify-<app>/features/README.md`'],
  ],
  'skills/maintain-verification-skill/SKILL.md': [
    ['(usually `.cursor/skills/verify-*/`).', '(usually `.agents/skills/verify-*/`, `.claude/skills/verify-*/`, or `.cursor/skills/verify-*/`). ' + dedupe],
  ],
  'skills/maintain-formal-verification-skill/SKILL.md': [
    ['find it by what it does: a project skill that runs a model checker, a prover, or another verifier against named code.', 'search `.agents/skills/`, `.claude/skills/` and `.cursor/skills/` in this project for a project skill that runs a model checker, a prover, or another verifier against named code. ' + dedupe],
  ],
  'skills/no-prose/SKILL.md': [
    ['`.cursor/rules/**`, `.cursor/skills/**`', '`.agents/skills/**`, `.claude/skills/**`, `.cursor/skills/**`'],
  ],
  'skills/recall/SKILL.md': [
    ["Never read another project's transcripts without being asked", "Never read another project's transcripts"],
    [/^Transcripts live at .*$/m, history]],
  'skills/show-me-your-work/SKILL.md': [
    [/Read this run's transcript under .*?unrelated private chats\./, history]],
  'skills/poteto-mode/scripts/worktree-audit.sh': [
    [/, and the most recent chat that\r?\n# operated in it\./, '. Chat usage is unknown.'],
    [/# GNU coreutils[\s\S]*?(?=# PR state)/, ''],
    [/# Transcripts dir:[\s\S]*?(?=echo "# base:)/, ''],
    [/\t# Most recent chat[\s\S]*?(?=\tcase "\$dirty")/, '\tlast="unknown"\n\n'],
    [/\t\t\tif \[ "\$recent"[\s\S]*?fi ;;/, '\t\t\tbucket=review ;;'],
  ],
  'README.md': [
    ['pick a reasoning budget, and choose which models you want.', 'in Orca before the first dispatch.'],
    ['you want to pick which models pstack uses per role. detects your models and writes a config rule.', 'check the current model routes or choose a budget.'],
    [/out of the box, code delegates.*$/m, 'native roles inherit the parent model and effort. Catalog-based sessions use the confirmed private role table.'],
    [/^## install[\s\S]*?(?=^## get started)/m, '## install\n\n' + install + '\n\n'],
    [/^install `cursor-team-kit`.*$/m, 'See the adapter returned by the entry check for bundled tools.'],
    [/^models are configurable too\.[\s\S]*?(?=^## automations)/m, config + '\n\n'],
    [/^to set it up, point cursor .*$/m, 'This upstream automation is unavailable in this release.'],
  ],
  'docs/guide/01-setup.md': [
    [/^In this page .*?\r?\n\r?\n## Install the plugin/m, 'In Orca, open the command palette. Start a new chat after installing.\n\n## Install'],
    ['## Pick your models', '## Pick your models for catalog-based sessions'],
    ['## Keep the cost in check', '## Keep the cost in check for catalog-based sessions'],
    ['Pick something real but small,', 'In Codex use `$poteto-mode` for the example below. Pick something real but small,'],
    [/^In a Cursor chat,[\s\S]*?(?=^## Pick)/m, install + '\n\n'],
    [/^Run:\s+```text[\s\S]*?(?=^## Accept)/m, config + '\n\nUse `large` for xhigh, `medium` for high and `small` for medium reasoning. Verify aliases and each panel seat through the adapter before dispatch.\n\n'],
    [/^## Accept the verification offers[\s\S]*?(?=^## Keep the cost)/m, '## Optional verification\n\nYou can add a project check later with `/create-verification-skill` or a formal check with `/create-formal-verification-skill`. See [Verify and ship](./06-verify-and-ship.md).\n\n'],
    ["so it runs on the chat's own model.", "to use the verified host default, which may differ from this chat's model."],
    [/^From here you can type normal follow-ups\..*$/m, 'Use the same command again in a new chat.'],
  ],
  'docs/guide/06-verify-and-ship.md': [
    ['It writes `.cursor/skills/verify-<app>/`, agent-facing instructions', 'It writes `.agents/skills/verify-<app>/` and a delegating stub at `.claude/skills/verify-<app>/SKILL.md`. The canonical directory holds agent-facing instructions'],
    ['It writes a project-local skill that tells', 'It writes a project-local skill in `.agents/skills/<name>/SKILL.md` with a delegating stub at `.claude/skills/<name>/SKILL.md`. The skill tells'],
  ],
  'docs/guide/07-overnight.md': [[/Point an agent at its .*?to set it up\./, 'This upstream automation is unavailable in this release.']],
  'docs/guide/09-make-it-yours.md': [
    ['It drafts `.cursor/skills/<your-name>-mode/SKILL.md` through Cursor\'s built-in `create-skill` flow', 'It drafts the canonical skill at `.agents/skills/<your-name>-mode/SKILL.md` with a delegating stub at `.claude/skills/<your-name>-mode/SKILL.md`'],
    ['`.cursor/rules/**`, `.cursor/skills/**`', '`.agents/skills/**`, `.claude/skills/**`, `.cursor/skills/**`']],
};

const sourceRestricted = /\.(?:cursor|grok|claude|agents)[\\/]|\.cursor-plugin|agent-transcripts|pstack-models\.mdc?\b|--agent(?:=|\s+)["']?(?:grok|cursor)|\b(?:grok|cursor)-(?:\d|opus|sonnet|gpt)|Application Support[\\/]Cursor|\/plugin (?:install|marketplace)|\/add-plugin\b|(?:dispatch|delegate|route|fallback|fall back|spawn)\s+(?:to\s+)?(?:grok|cursor)\b/i;
const outputRestricted = /(?:^|[^a-z0-9_-])\.(?:grok|pstack-orca)(?![a-z0-9_-])|\.(?:cursor|claude)-plugin|agent-transcripts|pstack-models\.mdc?\b|--agent(?:=|\s+)["']?(?:grok|cursor)|\b(?:grok|cursor)-(?:\d|opus|sonnet|gpt)|Application Support[\\/]Cursor|\/plugin (?:install|marketplace)|\/add-plugin\b|(?:dispatch|delegate|route|fallback|fall back|spawn)\s+(?:to\s+)?(?:grok|cursor)\b|\borca search\b/i;
const agentDir = /(?:^|[^a-z0-9_-])\.(?:agents|claude|cursor)(?![a-z0-9_-])/i;
const skillPathSegment = /^(?:[A-Za-z0-9_*-]|<[A-Za-z0-9_-]+>)(?:[A-Za-z0-9._*-]|<[A-Za-z0-9_-]+>)*$/;

function isWorkspaceAgentPath(token) {
  if (token === '~/.claude/projects/<slug>/*.jsonl') return true;
  const match = /^\.(?:agents|claude|cursor)\/skills\/(.*)$/.exec(token);
  if (!match) return false;
  const segments = match[1].split('/');
  if (segments.at(-1) === '') segments.pop();
  return segments.every(segment => skillPathSegment.test(segment));
}

function isRestrictedOutputLine(line) {
  return outputRestricted.test(line) || line.split(/[\s`"'\(\)\[\],;]+/).some(token => agentDir.test(token) && !isWorkspaceAgentPath(token));
}

const reviewedSourceDigests = {
  'README.md': '6ebf1a6cbf5bbd1a751cea22',
  'agents/poteto-agent.md': 'a89d15933e34272f4a05c795',
  'docs/guide/01-setup.md': '6417b8eb6dd4ce422ea1b74a',
  'docs/guide/06-verify-and-ship.md': '682fdac032164d79e48c0036',
  'docs/guide/09-make-it-yours.md': 'aa5a040a19626fc2edd8ab01',
  'skills/arena/SKILL.md': 'dc038957839ec38d824149a1',
  'skills/automate-me/SKILL.md': 'd90238c7f457f27bc6e737da',
  'skills/create-verification-skill/SKILL.md': 'f33fc9adeced34342b1ec7cd',
  'skills/maintain-verification-skill/SKILL.md': '65fdb23aac291fa187e9840f',
  'skills/no-prose/SKILL.md': '38d72cf093fcaecaf66b4f8a',
  'skills/poteto-help/SKILL.md': '5ae6b4271a71accf8011877d',
  'skills/poteto-mode/SKILL.md': '88f38a30b2bb7db9eddb6966',
  'skills/poteto-mode/playbooks/eval.md': 'd2387653fc741141fa007f57',
  'skills/poteto-mode/playbooks/session-pickup.md': 'b169dea94d2b7fdd945e1aba',
  'skills/poteto-mode/playbooks/worktree-cleanup.md': '9edf2845d93a5f91b5ad4463',
  'skills/poteto-mode/scripts/worktree-audit.sh': '663a4aea0712ec3aea5fa5dd',
  'skills/recall/SKILL.md': 'b0b24cde22bed1d2de89c6d5',
  'skills/reflect/SKILL.md': '08d70818a9ad1d65ba6d5a6b',
  'skills/setup-pstack/SKILL.md': 'e08c37febe0179514c4e9919',
  'skills/show-me-your-work/SKILL.md': '22d6f51492086b26e2bb848b',
  'skills/swarm/SKILL.md': '38caa6e05f80f50985f1372a',
};

export function reviewSource(path, source) {
  const lines = source.split(/\r?\n/).filter(line => sourceRestricted.test(line));
  if (!lines.length && !Object.hasOwn(reviewedSourceDigests, path)) return;
  const hash = createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 24);
  if (reviewedSourceDigests[path] !== hash) {
    throw new Error('Unreviewed host access in ' + path + ' (' + hash + '):\n' + lines.join('\n'));
  }
}

export function isolate(path, source) {
  let text = source;
  for (const [pattern, value] of rules[path] ?? []) {
    const next = text.replace(pattern, value);
    if (next === text) throw new Error('Review upstream change in ' + path + ': ' + pattern);
    text = next;
  }
  const suspect = text.split('\n').find(isRestrictedOutputLine);
  if (suspect) throw new Error('Unreviewed host access in ' + path + ': ' + suspect);
  return text;
}
