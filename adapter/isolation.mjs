import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { nativeHosts } from '../runtime/execution.mjs';

const read = '`node "<pstack>/runtime/models.mjs" read`';
const route = '`node "<pstack>/runtime/models.mjs" route <actual-host> --role "<role label>" <target|auto|inherit-parent|peer-1|peer-2> [model [effort]]`';
const native = 'In ' + Object.keys(nativeHosts).map(host => '`' + host + '-native`').join(' / ') + ' mode';
const catalog = 'In `orca` or `catalog` mode run ' + read + ' for this role. Before each catalog dispatch run ' + route + ' with its exact configured entry. Use only the returned agent, model and effort. Stop on failure or mismatch.';
const dispatch = native + ' follow the verified adapter, check the native role and inherit the parent model and effort. Skip all catalog instructions. ' + catalog;
const review = 'For a plain review, stay read-only and local. Skip no-comments and all editing steps. Respect the requested scope. Report findings with file, line, evidence and impact, or say no verified findings. Do not start Arena, require another vendor or simulate reviewers.';
const history = 'Use only transcripts explicitly supplied by the user or current session for this workspace, verified actual host and identical private release. Stop the history step if provenance is unknown. Never search session stores.';
const install = 'Enable the pstack Orca plugin (or run **pstack: Install or update skills for my agents**). Open a new Orca chat. Codex uses `$poteto-mode`; Claude Code, Antigravity CLI, OMP and ZCode use `/poteto-mode`.';
const config = 'In Orca run `/setup-pstack` once (`$setup-pstack` in Codex). Review the recommended budget and grouped roles, or customize them. Repeat to check existing settings without rewriting them. Run setup before the first dispatch. If a shared role becomes unavailable, stop only that role.';
const setup = readFileSync(new URL('./setup-pstack.md', import.meta.url), 'utf8').trimEnd();

const rules = {
  'skills/poteto-mode/worker.md': [
    [/^You are working/, 'Read the rest of the brief for your actual host and exact entry check before taking action. Only the agent name can be the host. Orca is the mode. Run that check and read the returned adapter from the verified absolute release supplied with the brief. Stop if the source or actual host is unknown. No kickoff may override isolation. ' + native + ' verify the role and parent entry before reading task files. Inherit the parent model and effort. Skip setup and catalog instructions. Never delegate or run the parent playbook. ' + catalog + '\n\nYou are working'],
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
    ['and an explicit model per role, Project workers included.', 'and a verified route per role, Project workers included.'],
    [/^\*\*Use `subagent_type:.*?^(\*\*Defaults for every .*?Project workers included\.).*?(Each code playbook .*?`swarm workers`\.).*?^You own every subagent/ms,
      'The parent owns the playbook and every dispatch. ' + native + ' verify the role before dispatch and follow only the selected adapter. Inherit model and effort. Skip all catalog defaults. A delegate never starts another agent.\n\n' +
      '- Standalone Codex uses `spawn_agent` with `agent_type="poteto-agent"` and `fork_turns="none"`.\n' +
      '- Standalone Claude Code uses `Agent` with `subagent_type: "poteto-agent"`.\n' +
      '- Standalone Antigravity CLI uses `invoke_subagent` with the registered `poteto-agent`.\n\n' +
      '**Catalog-based sessions only.** Use poteto-agent for playbook delegates. Routed skills set their own role. $1 $2 ' + catalog + ' Panel seats keep their configured level. Verification uses `swarm workers`. To change the catalog configuration, run `/setup-pstack` and confirm the new table first.\n\nYou own every subagent'],
    [/^## Non-negotiables/m, native + ' apply the following rules before all triggers below. ' + review + ' For bug fixes and features follow the original playbook with the verified host adapter determining tool, model and delegation rules.\n\n$&'],
  ],
  'skills/swarm/SKILL.md': [
    [/^3\. Pick the worker model .*?(For a model race, .*?up front\.).*$/m, '3. ' + dispatch + ' For catalog sessions use `swarm workers`. $1'],
    [/^Spawn all N workers .*$/m, native + ' use only the verified local role in the adapter. Stop if a required model race or cloud environment is unavailable. In catalog sessions use the following instructions. $&'],
    [/, left unset for `auto` or `inherit-parent`/, ' returned by the runtime'],
  ],
  'skills/arena/SKILL.md': [
    [/^Open a todolist/m, native + ' stop here before any fan-out. A cross-vendor judge is unavailable. Never simulate a second vendor.\n\n$&'],
    [/^3\. Pick the runners .*$/m, '3. For Arena only (skip this judge check in Interrogate), before fan-out, verify that the configured pool has a judge from a known vendor different from the actual parent. If none qualifies or the parent vendor is unknown, stop Arena before spending on candidates. Use `arena runners`. Keep at least two runners. ' + catalog + ' Assign more seats for multiple design directions if configured.'],
    [/^After all Phase B candidates complete, .*?(While you read in Phase D, .*)$/m, 'After all Phase B candidates complete, choose one readonly judge from `arena cross-judge pool` in order. Require a known vendor different from the parent. Fable counts as Claude. Exclude bare hosts and aliases. ' + catalog + ' $1'],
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
    [/ and `~\/\.cursor\/skills\/\*-mode\/SKILL\.md`/, ''],
    [/ \(or `~\/\.cursor\/skills\/<handle>-mode\/`.*?\)/, ''],
    [/^Locate the active workspace's transcripts.*$/m, history],
    [/Cursor's built-in `create-skill`/g, 'the adapter’s `create-skill` guidance'],
  ],
  'skills/reflect/SKILL.md': [
    ['Read the whole transcript.', history + ' Read the whole current transcript.'],
    [/^Never edit a skill under .*$/m, 'Before approval show the destination `.pstack-orca/skills/<skill>/` in this project. Edit only a confirmed project copy. Copy a release skill there only after approval. Never modify the release, overwrite an unrelated skill, open a PR or push.'],
  ],
  'skills/create-formal-verification-skill/SKILL.md': [
    ['Write a project-local skill with', 'Write a project-local skill in `.pstack-orca/skills/<name>/SKILL.md` with'],
  ],
  'skills/maintain-formal-verification-skill/SKILL.md': [
    ['find it by what it does:', 'search only `.pstack-orca/skills/` in this project for'],
  ],
  'skills/recall/SKILL.md': [
    ["Never read another project's transcripts without being asked", "Never read another project's transcripts"],
    [/^Transcripts live at .*$/m, history]],
  'skills/show-me-your-work/SKILL.md': [
    [/^By default the log is .*$/m, 'Use a fresh project log at ".pstack-orca/runs/<host>/<release>/<run-id>/decisions.tsv". Never reuse a log from a different run. Leave it out of git.'],
    [/^A run is one agent conversation.*$/m, 'A run is one agent conversation. Begin with a start row that records host, release and run ID. A pickup, replacement agent or new chat starts a new run.'],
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
  'docs/guide/07-overnight.md': [[/Point an agent at its .*?to set it up\./, 'This upstream automation is unavailable in this release.']],
  'docs/guide/09-make-it-yours.md': [[/through Cursor's built-in `create-skill` flow/, 'in this project']],
};

const projectSkills = new Set([
  'skills/automate-me/SKILL.md', 'skills/no-prose/SKILL.md',
  'skills/create-verification-skill/SKILL.md', 'skills/maintain-verification-skill/SKILL.md',
  'docs/guide/01-setup.md', 'docs/guide/06-verify-and-ship.md', 'docs/guide/09-make-it-yours.md',
]);

const restricted = /\.(?:cursor|grok|claude|agents)[\\/]|\.cursor-plugin|agent-transcripts|pstack-models\.mdc?\b|--agent(?:=|\s+)["']?(?:grok|cursor)|\b(?:grok|cursor)-(?:\d|opus|sonnet|gpt)|Application Support[\\/]Cursor|\/plugin (?:install|marketplace)|\/add-plugin\b|(?:dispatch|delegate|route|fallback|fall back|spawn)\s+(?:to\s+)?(?:grok|cursor)\b/i;

// Pin the reviewed lines before replacing whole paragraphs. A new access in a
// known section must also be reviewed, even if the rewrite would erase it.
const reviewed = {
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
  const lines = source.split(/\r?\n/).filter(line => restricted.test(line));
  if (!lines.length && !Object.hasOwn(reviewed, path)) return;
  const hash = createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 24);
  if (reviewed[path] !== hash) {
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
  if (projectSkills.has(path)) {
    text = text.replaceAll('`.cursor/rules/**`, ', '').replaceAll('`.cursor/skills/', '`.pstack-orca/skills/');
  }
  const suspect = text.split('\n').find(line => restricted.test(line));
  if (suspect) throw new Error('Unreviewed host access in ' + path + ': ' + suspect);
  return text;
}
