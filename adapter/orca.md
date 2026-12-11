# pstack in Orca

pstack skills use Cursor names. In an agent running inside Orca (Claude Code, Codex, Antigravity, Cursor, Grok, or any other), read this file once per session, then map each Cursor name in a skill with the tables below. `<pstack>` means the folder that holds `skills/` and `docs/`, which is the folder two levels above this file. In every command below, use the Orca executable resolved by the bundled `orca-cli` or `orchestration` skill: `$ORCA_CLI_COMMAND` when set, `orca-dev` in a dev checkout, `orca-ide` on Linux outside an Orca terminal, or `orca` otherwise. If a Cursor field has no row, drop it and say so. Never pass a flag or value that the tool or the `orca` CLI rejects.

## The one rule

Work that another agent hands back goes to an Orca worker. Searching and reading stays with you.

- A subagent that writes code, judges, reviews, or produces any artifact is an Orca worker, whichever agent you are. Load the bundled **orchestration** skill (`orca skills get orchestration`) once and follow it.
- A subagent that only searches or reads (`readonly: true` explorers, lookups, "find where X is defined") is yours. Use your own subagent tool if you have one. Otherwise do the search yourself in this turn.
- Use the bundled **orca-cli** skill for worktrees, terminals, and a handoff where nothing comes back.

## Tools

| Cursor | Orca |
| --- | --- |
| `Task` that produces an artifact | `orca orchestration worker-start --environment local --spec-file <file> --agent <agent> [--model <id> --effort <level>] --worktree <current or new-child>`. Write the brief to a file first, so quotes need no escaping. |
| `Task` that only searches or reads | Your own subagent tool, or do it yourself. See the one rule. |
| `AskQuestion` | Your agent's own question tool. With none, ask in plain text. |
| Open a todolist, or copy steps into the todolist tool | Your agent's own todo tool. With none, keep the list in your reply and update it at each phase. |
| Run another pstack skill (`/name` or "the **name** skill") | Read `<pstack>/skills/<name>/SKILL.md` and follow it. Never call your agent's skill tool for a pstack skill, because Claude Code refuses typed-only skills through its Skill tool and tells the model to stop. When you tell the user to type it, write the name in the form their agent uses, such as `/name`. |
| The **create-skill** skill, Cursor's built-in for authoring a `SKILL.md` | Read `<pstack>/skills/writing-for-agents/SKILL.md` and follow it. It ships with this install. |
| `/deslop` from the `cursor-team-kit` plugin | Read `<pstack>/skills/deslop/SKILL.md` and follow it. It ships with this install. |
| `control-ui` from `cursor-team-kit`, "the control skill" for a web, IDE or Electron surface | The project's own verification skill first: a skill named `verify-<app>` in the repository's skills folders. With none, Orca's built-in browser through the bundled **orca-cli** skill for a web page, and the bundled **orca-computer-use** skill for a native window. Say which one you used. |
| `control-cli` from `cursor-team-kit`, "the control skill" for a CLI or TUI | The project's own verification skill first. With none, an Orca terminal through the bundled **orca-cli** skill: create it with the command under test, send one input at a time, wait with `--for exit` (or `--for tui-idle` for a TUI) and `--timeout-ms`, then read with `terminal read` (add `--screen` for a TUI). Do not use `tmux`. |
| Cursor's `/loop` command | Your agent's own loop command if it has one, such as `/loop` in Claude Code. Otherwise say so, do as much as one turn allows, and tell the user what to send to continue. |

## Workers end your turn

A Cursor `Task` returns in the same turn. An Orca worker does not. Each phase that fans out becomes two turns:

1. When a phase starts more than one worker, create the Run first with `orca orchestration run-create --environment local --objective "<goal>"` and pass `--run <run_id>` to each start, so they share one Run. Start independent workers from one shell command using the orchestration skill's `references/parallel-start.md`, up to about 4 at once, then end your turn. Say which phase is waiting and on which workers.
2. Orca wakes you with each `worker_done`. When every worker of the phase has settled, go on to the next phase. Start the rest of a larger group as earlier workers return.

A `worker_done` message is a summary. When a step needs the exact command a worker ran and what it printed, read `orca orchestration worker-read --dispatch <dispatch_id> --source auto` (it reads the transcript when available and falls back to labeled terminal output).

Never poll, sleep, or watch a worker's terminal. If a worker stops without `worker_done`, follow the orchestration skill's recovery reference. Proceed with N-1 only where the skill allows a dropout, and say so.

## Subagent fields

| Cursor | Orca |
| --- | --- |
| `subagent_type: generalPurpose` | A worker whose spec is the brief alone. When the same call only searches or reads, the one rule wins and the work is yours. |
| `poteto-agent` | A worker whose spec starts with: "Read `<pstack>/docs/harness/orca.md`, then `<pstack>/skills/poteto-mode/SKILL.md` in full, including its Principles index, before any work. You are a delegate. The chat that started you owns the playbook, the todo list, and every worker." Write `<pstack>` as an absolute path. |
| `comment-sicko` | A worker whose spec starts with the body of `<pstack>/agents/comment-sicko.md`. |
| The `model:` line in an agent file | It holds a Cursor slug. Never pass it. Map the role with the Models table. |
| `readonly: true` on a searcher | Yours. See the one rule. |
| `readonly: true` on a judge or reviewer | A worker. Orca has no read-only worker, so the spec says "Do not edit, create, or delete files", and you run `git status` in its worktree when it reports. Report any change it made. |
| `readonly: false` | A worker. |
| `environment: "cloud"`, or "its own worktree" | `--worktree new-child --name <short-name>`. Name the branch or commit the worker starts from with `--base-branch`. `new-child` creates Git worktrees only; folder projects stay in `--worktree current`, and multi-repo folder workspaces also pass `--repo <selector>`. |
| `environment: "local"` | `--worktree current`. |
| `cloud_base_branch: <b>` | `--base-branch <b>` with `--worktree new-child`. |
| `run_in_background: true` | Omit. Every worker runs in the background. |
| `resume` | `orca orchestration send --to dispatch:<dispatch_id> --subject "<topic>" --body "<message>"`. It reaches a working worker when its turn ends and reopens a finished one. |
| `file_attachments` | List the absolute paths in the spec. |

## Models

A role names an Orca agent, then optionally a model and an effort: `<agent> [<model> <effort>]`, such as `codex`, `claude claude-opus-5-5 xhigh`, or `antigravity gemini-4-neon xhigh`.

| Cursor | Orca |
| --- | --- |
| `~/.cursor/rules/pstack-models.mdc`, the `pstack-models.mdc` rule | `<pstack>/pstack-models.md`. No agent loads it for you, so read it the first time a step needs a role. A role with no line uses the default below. |
| A role value `<agent> <model> <effort>` | `--agent <agent> --model <model> --effort <effort>`. |
| A role value `<agent> <model>` with no effort (for a model whose catalog entry lists no `efforts`) | `--agent <agent> --model <model>` with no `--effort`. |
| A role value `<agent>` alone | `--agent <agent>` with no `--model`. The worker runs on the model that agent is configured with. |
| `auto` or `inherit-parent` | `--agent` is the agent you are running as, with no `--model`. |
| A `claude-<family>-<version>-<effort>[-fast]` slug with no line in the file | `--agent claude --model claude-<family>-<version> --effort <effort>`. Drop `-fast`. |
| A `gemini-<version>-<name>-<effort>` slug (such as `gemini-4-neon-xhigh`) with no line in the file | `--agent antigravity --model gemini-<version>-<name> --effort <effort>` (so `gemini-4-neon-xhigh` becomes `antigravity gemini-4-neon xhigh`; fall back to `--agent antigravity` with no `--model` if the slug has no effort suffix or is not in `orca agent models`). |
| A `gpt-*` slug with no line in the file | `--agent codex` with no `--model`. |
| A `grok-*` slug with no line in the file | `--agent grok` with no `--model`. |
| "Never from the parent's vendor", "another model family" | Another Orca agent or model vendor than the one you are running as. Claude Code is Anthropic, Codex is OpenAI, Grok is xAI. For Antigravity and Cursor, the vendor is the vendor of the model the worker runs (for example Google for `gemini-*` and Anthropic for `claude-*`). |
| A judge or reviewer of several candidates | Prefer an agent that produced none of the candidates, and that is not the agent you are running as. With Claude, Codex and Antigravity available and candidates from two of them, the third judges. When every available agent has a candidate in the race, say that the judge shares a vendor with one, and weigh its pick with that in mind. |
| "If the Task tool rejects a slug" | If `worker-start` fails, inspect `failedStage` and follow the orchestration skill's `references/recovery-and-cleanup.md` (including `worker-release` if a failed start left a live terminal). When `agent_readiness` shows an agent's CLI is missing or not signed in, or the agent rejects a model, drop the seat or fall back to an available model from `orca agent models --agent <agent> --json`, keep at least two runners where the skill asks for it, and say so. Do not rerun the same command. |

## setup-pstack

`setup-pstack` writes `<pstack>/pstack-models.md` in place of the Cursor rule. Follow its steps with these changes:

- Check the install. Before the first step, check the pstack stubs of each agent whose home folder exists. A stub is a skill folder, in that agent's skills folder, whose `.pstack-orca.json` has a `skill` equal to the folder's name. Claude Code: home `~/.claude`, skills `~/.claude/skills`. Codex: home `~/.codex`, skills `~/.agents/skills`. Antigravity: home `~/.gemini`, skills `~/.gemini/config/skills`. Cursor: home `~/.cursor`, skills `~/.cursor/skills`. Grok: home `~/.grok`, skills `~/.grok/skills`. An agent needs a reinstall when it has no stub, or when the `version` in a stub's `.pstack-orca.json` differs from the text of `<pstack>/VERSION`. One stub per agent is enough to read. A folder whose `.pstack-orca.json` has no `skill` is a stub only when its name is a skill in `<pstack>/skills`, and an agent that has one needs a reinstall: its markers are from an older install. Name each agent that needs a reinstall and say which case it is. Tell the user to run **pstack: Install or update skills for my agents** from Orca's command palette, and that **pstack: Show where skills are installed** shows the current state. `node scripts/place.mjs install` is the same installer as a CLI, in a checkout of pstack-orca, and runs the same way from any terminal. Never install anything yourself. Then go on.
- Detect. Run `orca agent installed --json` to list the Orca agents enabled on this host, and ask the user which of them to use. For each chosen agent, run `orca agent models --agent <agent> --json` (pass `--worktree current` when the workspace runs agents on another host). Its `result.models` array lists each model's `id`, supported `efforts` (`efforts[].value`), `isDefault`, and `defaultEffort`; for example, Antigravity lists `gemini-4-neon` with `efforts` `low`, `medium`, `high`, `xhigh`, so its three-token role value is `antigravity gemini-4-neon xhigh` (passed as `--agent antigravity --model gemini-4-neon --effort xhigh`). Never write an id that `orca agent models` did not list. If `orca agent models` fails for an agent or returns no models, fall back to confirming an id with one short `worker-start` receipt (keep it only when the receipt says `ready` with that model) or write the agent name alone.
- Panels. Follow the judge row of the Models table: order `arena cross-judge pool` so that its first entry is an agent with no entry in `arena runners`.
- Defaults. Map each default slug with the Models table, keeping only ids and efforts present in `orca agent models --agent <agent> --json` (so `gemini-4-neon-xhigh` maps to `antigravity gemini-4-neon xhigh` when `gemini-4-neon` lists `xhigh`).
- Budget. The effort is the last token of a three-token value (`<agent> <model> <effort>`). Clamp or step it within the model's `efforts` list from `orca agent models` (never above `xhigh`). A two-token value (for a model with no `efforts`) or a value with the agent alone has no effort, so the budget step leaves it as it is. If an existing `pstack-models.md` still holds an older two-token Antigravity id with an effort suffix such as `antigravity gemini-4-neon-xhigh`, rewrite it to the three-token form (`antigravity gemini-4-neon <effort>`) using the catalog id.
- Write. Write `<pstack>/pstack-models.md` with no frontmatter, then the comment lines, the `# defaults: 3` line, the `# budget` line, and one line per role. Overwrite the whole file. Reinstalling pstack keeps this file.

## Paths

| Cursor | Orca |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | The skills folder of the agent you are running as. `orca skills installed --json` lists the skills Orca discovered across agents with each skill's source label. |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `<pstack>`. Its `VERSION` file names the pstack version and the upstream commit. |
| `.cursor/rules/*.mdc`, always-applied rules | The instruction file your agent loads, such as `AGENTS.md` or `CLAUDE.md`. The model file is the exception. See Models. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when that file exists. Read the local copy and never fetch it. Give the user the URL when they need a link. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | For a worker, `orca orchestration worker-read --dispatch <dispatch_id> --source auto`. For another Orca chat or terminal agent, `orca agent read <orca_session_id> --json`. To search across past sessions, check `orca search --index-status --json` and use `orca search "<query>" --json` when enabled. Otherwise check your agent's own transcript folder if you know it, or skip the step with the line below. |

## Cursor-only features

Orca has no Cursor Automations, Bugbot, Cursor cloud agents, or built-in PR tool. When a step needs one, put one line in your reply, `Skipped in Orca: <step>. <reason>.`, then go on to the next step. Do not stop, ask, or retry. When a later step needs what the skipped step made, leave a placeholder and name it in the line.

| Cursor | Orca |
| --- | --- |
| Cursor Automations: routines, `update_state` routine calls, `api2.cursor.sh/automations` webhooks, routine wakes, and `SendToUser` secret requests | Skip with the line. |
| Bugbot | Bugbot comments on a GitHub PR are ordinary review threads, so triage them with the forge command that the step gives. Skip a step that starts, waits for, or configures Bugbot when the PR has no Bugbot check or comment. |
| Cursor cloud agents | `environment: "cloud"` maps to a child worktree, as in Subagent fields. Skip a step that needs the cloud agent itself. |
| A built-in PR tool | Use the forge command that the step gives, such as `gh pr create`. That is not a skip, so write no line. |

## Clean up the worktrees you created

Each `--worktree new-child` or `new-top-level` start leaves a worktree and a branch behind. Removing them is part of finishing, not a favour.

1. Clean up when the Run has settled and its result is safe: merged, cherry-picked, or reported to the user who then said what to keep.
2. Remove only worktrees this Run created. `orca orchestration worker-list --environment local --run <run_id>` names them.
3. Remove child worktrees before their parent, each with `orca worktree rm --worktree "id:<repoId>::<path>" --delete-branch` (or `"path:<path>"` when unique). Orca stops the sessions in it and keeps any branch whose commits it cannot prove are merged.
4. Never use `git worktree remove`, `rm -rf`, or `--force` for this. A removal Orca refuses is a decision for the user: name the worktree and the reason.
5. End your reply with the worktrees removed and every branch Orca kept, with the commit each one holds.

| Cursor | Orca |
| --- | --- |
| The Worktree cleanup playbook: `git worktree list`, `git worktree remove --force <path>` | `orca worktree list --json` for worktrees, `orca worktree ps --json` (or `orca agent list --json`) to detect active chats and agents, and `orca worktree rm`, with the same gates: a pinned or active chat wins, and uncommitted work needs the user's decision first. |

## Skills from Matt Pocock

`grilling`, `diagnosing-bugs`, `writing-for-agents`, `research` and `wizard` come from [mattpocock/skills](https://github.com/mattpocock/skills), unchanged. They use general names, not Cursor names. Map them like this:

| In the skill | Orca |
| --- | --- |
| A "sub-agent" that looks something up, with or without "a fresh context window" | Yours. See the one rule. |
| The "background agent" in `research` | Your own background subagent if you have one. Otherwise an Orca worker whose spec is the question, the primary-sources rule, and the file to write. |
| "Call the Skill tool with `<name>`" | Read `<pstack>/skills/<name>/SKILL.md` and follow it. With no such folder, that skill is not part of this install. Say so and go on. |
| `GLOSSARY.md` and ADRs | Read them when the repository has them. Do not create them. |

Where they meet pstack:

- Run `grilling` before a build when the request leaves decisions open. Hand the settled decisions to `poteto-mode`.
- `diagnosing-bugs` finds the cause of a hard bug. The Bug fix playbook then delegates the fix, verifies it, and orders the commits.
- When `poteto-mode` splits work across workers, cut each slice through every layer it needs, so that it can be verified on its own.
