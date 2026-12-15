# Orca agent compatibility

[English README](../README.md) · [中文说明](../README.zh-CN.md)

This port recognizes the 47 IDs in the [Orca v1.4.310 agent catalog](https://github.com/stablyai/orca/blob/v1.4.310/src/shared/agent-launch/catalog/tui-agent-display-names.ts). Check `orca agent installed --worktree current --json` for the agents available on your execution host. Availability varies with the Orca version, machine, sign-in and workspace.

## Entry points

| Installation | Agent IDs | How to start |
| --- | --- | --- |
| 5 native profiles | `codex`, `claude`, `antigravity`, `omp`, `zcode` | Initialize the profile first. Use the [native commands](../README.md#4-run-setup-once--start-a-task). |
| 31 shared profiles | `gemini`, `droid`, `muse`, `autohand`, `goose`, `crush`, `command-code`, `mistral-vibe`, `qwen-code`, `rovo`, `openclaw`, `devin`, `opencode`, `pi`, `amp`, `kilo`, `cline`, `kimi`, `copilot`, `opencode2`, `mimo-code`, `minimax-code`, `prime-agent`, `qoder`, `qoder-cn`, `codebuff`, `freebuff`, `ante`, `jcode`, `dsh`, `reasonix` | Read `~/.agents/skills/pstack-orca/SKILL.md` in Orca. |
| 6 separate profiles | `continue`, `trae`, `aug`, `codebuddy`, `kiro`, `openclaude` | Read `skills/pstack-orca/SKILL.md` under the existing profile. The default directories are `~/.continue`, `~/.trae-cn`, `~/.augment`, `~/.codebuddy`, `~/.kiro` and `~/.openclaude`, respectively. |
| 5 private entries | `cursor`, `grok`, `aider`, `hermes`, `claude-agent-teams` | Read `~/.parkth1026-pstack-orca/skills/pstack-orca/SKILL.md` in Orca. |

Orca lists [skill installation rules](https://github.com/stablyai/orca/blob/v1.4.310/src/shared/skills/installation/skill-install-providers.ts) for 44 IDs. This port keeps Grok and Cursor plugin directories untouched. Aider, Hermes and Claude Agent Teams have no installation rule in that version. All five use an explicit private path. The installer also uses the private path when a preferred profile is unavailable, linked or already contains a foreign entry.

## Using a portable entry

1. Activate the plugin. If you added an agent later, run **pstack: Install or update skills for my agents**. Click **pstack** in the status bar. Copy the path next to the agent ID. Use the path shown there even when it differs from the table.
2. Start a new Orca chat with that agent. For example, for Copilot replace `<path>` with its full path and send the first request below. Review the proposed settings before approving them.
3. Send the second request to start a task. Use `poteto-help` to find other skills.

```text
Read "<path>" for pstack-orca. My Orca agent ID is copilot. Run setup-pstack.

Read "<path>" for pstack-orca. My Orca agent ID is copilot. Use poteto-mode to fix the failing retry test and rerun it. Do not commit.
```

Portable sessions share one file per installation directory. They load the 61 skills and both role definitions from the verified release by path. They require file access and permission to run Node and the Orca CLI. A client that cannot perform these actions cannot complete this workflow. Native role registration, automatic skill discovery and slash commands vary by client. A successful status check verifies the files only.

## Worker and judge limits

- The execution host must report the selected agent as installed. The plugin must also have a registration for that ID. The server must accept the [worker launch options](https://github.com/stablyai/orca/blob/v1.4.310/src/cli/specs/orchestration-worker-specs.ts#L47-L49).
- This port checks the live model catalog for `codex`, `claude`, `antigravity`, `omp`, `copilot`, `muse` and `pi`. These agents can use explicit models when the catalog validates the exact choice. A judge also needs a known vendor different from the parent.
- This port passes just `--agent` for the other 40 IDs. They use the configured default model and cannot judge Arena. Orca limits OpenCode model selection to existing worktrees and DeepSeek Harness model selection to Chat. This port uses the same default-only route across those contexts. It also keeps Grok and Cursor models out of explicit model selections.
- Tests exercise registration and routing for all 47 IDs with fixtures. A live agent must still be able to run commands and use the required tools. Check the actual worker receipt and result before treating a task as complete.

## Local development

From a checkout, preview the detected agents or check the entry of one named agent. Remove `--dry-run` to apply a reviewed installation.

```bash
node scripts/place.mjs install --detect-orca --dry-run
node scripts/place.mjs install --agent copilot --dry-run
node scripts/place.mjs status --agent copilot --json
```
