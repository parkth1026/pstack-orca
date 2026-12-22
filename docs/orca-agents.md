# Orca agent compatibility

[English README](../README.md) · [简体中文](./orca-agents.zh-CN.md)

## Find your agent

In an Orca project terminal, list the agents available on the machine running that workspace.

```sh
orca agent installed --worktree current
```

The first column is the agent ID. GitHub Copilot is `copilot` and DeepSeek Harness is `dsh`. Find your ID in the table or the [Orca 1.4.310 catalog](https://github.com/stablyai/orca/blob/v1.4.310/src/shared/agent-launch/catalog/tui-agent-display-names.ts).

Click **pstack** in the status bar to check registered entries. To add an agent, check **Settings → Agents**, start it once, then open **pstack setup**. Select the agent, preview the paths and confirm.

## Entry points

Use native commands for the first five agents. For Claude Code, [start with the selected profile](./reference.md#claude-code-and-grok). The other 42 use the same portable prompts with different file locations.

| Entry | Agent IDs |
| --- | --- |
| 5 [native profiles](../README.md#start-your-first-chat) | `codex`, `claude`, `antigravity`, `omp`, `zcode` |
| 31 [shared profiles](#using-a-portable-entry) | `amp`, `ante`, `autohand`, `cline`, `codebuff`, `command-code`, `copilot`, `crush`, `devin`, `droid`, `dsh`, `freebuff`, `gemini`, `goose`, `jcode`, `kilo`, `kimi`, `mimo-code`, `minimax-code`, `mistral-vibe`, `muse`, `openclaw`, `opencode`, `opencode2`, `pi`, `prime-agent`, `qoder`, `qoder-cn`, `qwen-code`, `reasonix`, `rovo` |
| 6 [separate profiles](#using-a-portable-entry) | `aug`, `codebuddy`, `continue`, `kiro`, `openclaude`, `trae` |
| 5 [private entries](#using-a-portable-entry) | `aider`, `claude-agent-teams`, `cursor`, `grok`, `hermes` |

<details>
<summary>Where does the file live?</summary>

Look for `skills/pstack-orca/SKILL.md` under the selected root. The shared root is usually `~/.agents`. The private root is `~/.parkth1026-pstack-orca`. Separate profiles normally use `~/.augment`, `~/.codebuddy`, `~/.continue`, `~/.kiro`, `~/.openclaude` and `~/.trae-cn`, respectively. If a preferred profile is unavailable, linked or already contains a foreign entry, the installer can use the private directory instead. Always copy the path shown for your agent.

Orca lists [installation rules](https://github.com/stablyai/orca/blob/v1.4.310/src/shared/skills/installation/skill-install-providers.ts) for 44 IDs. Aider, Hermes and Claude Agent Teams have no rule in this version. This port also keeps Grok and Cursor entries outside their official plugin directories. Grok can still discover global Claude Code skills. See [the v0.6.0 report](https://github.com/parkth1026/pstack-orca/issues/13).

</details>

## Using a portable entry

The agent must be able to read files and run Node.js and the Orca CLI. In **pstack**, copy the full `SKILL.md` path next to `Orca portable entry (yes)`. Start a new Orca chat with that agent. Replace `<path>` and `copilot` below with the actual path and agent ID.

**1. Configure once.** Review the proposed settings before you confirm.

```text
Read "<path>" for pstack-orca.
My Orca agent ID is copilot.
Run setup-pstack.
```

**2. Ask for help in a separate message.** Expect a review prompt and a guide link. You can then decide whether to run the review.

```text
Read "<path>" for pstack-orca.
My Orca agent ID is copilot.
Use poteto-help to explain how to
review this branch without editing.
```

Several agents may share one file. It loads the 61 skills and both role definitions by path. Native slash commands and automatic discovery vary by client. The status bar checks installed files. Use a task result to confirm execution.

## Worker and judge limits

Agents that support explicit models can also use their Orca defaults. [ADR-0001](./adr/0001-orca-agent-cli.md) explains how the workflow selects role instructions independently.

- Install an entry for the agent that starts the workflow. Orca lists worker candidates on the execution host with `orca agent installed --worktree current --json`. A worker reads the verified release by absolute path. It needs no entry in its own skills directory. The server must accept the [worker launch options](https://github.com/stablyai/orca/blob/v1.4.310/src/cli/specs/orchestration-worker-specs.ts#L47-L49).
- You can name Grok or Cursor or assign either to a worker role. Automatic peer selection skips them on other hosts. Their official plugins, skills and settings remain separate.
- This port checks the live model catalog for `codex`, `claude`, `antigravity`, `omp`, `copilot`, `muse` and `pi`. These agents can use explicit models when the catalog validates the exact choice. A judge also needs a known vendor different from the parent.
- Ordinary routes pass just `--agent` for the other 40 IDs. They use the configured default model and cannot judge Arena. Orca limits OpenCode model selection to existing worktrees and DeepSeek Harness model selection to Chat. This port uses the same default-only route across those contexts. Grok and Cursor can serve third-party models on [explicit fallback lists](./reference.md#agent-priority-and-model-fallback).
- Tests exercise registration and routing for all 47 IDs with fixtures. A live agent must still be able to run commands and use the required tools. Check the actual worker receipt and result before treating a task as complete.

## Local development

Run `node scripts/verify-orca-workers.mjs` in an Orca session. It installs only a Codex entry in a temporary home, queries the current worktree and checks named routes, skills and role paths for Copilot, DSH and Grok. Append space-separated agent IDs to replace those targets.

The script removes its temporary home. Exit code 0 means all checks passed, 1 means a missing agent or failed check, and 2 means an invalid ID. The report says `dispatched: false` because this check launches no workers.

From a checkout, preview the detected agents or check one named entry. These commands do not install skills.

```sh
node scripts/place.mjs install --detect-orca --dry-run
node scripts/place.mjs install --agent copilot --dry-run
node scripts/place.mjs status --agent copilot --json
```
