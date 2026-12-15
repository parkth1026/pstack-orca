# Agent and model reference

[Home](../README.md) · [简体中文](./reference.zh-CN.md) · [Setup workflow](../tree/skills/setup-pstack/SKILL.md)

## Agent support

The plugin installs skill entries and the `poteto-agent` and `comment-sicko` roles for five native profiles. In Orca, run setup once and review the proposed routes. The table describes what happens when you use the same profile **outside Orca**.

| Agent | Skills and roles | Standalone behavior |
| --- | --- | --- |
| Codex | `$CODEX_HOME/skills` and `$CODEX_HOME/agents`. The default home is `~/.codex`. | `codex-native` |
| Claude Code | `skills/` and `agents/` under the [selected profile](#claude-code-and-grok). New installs use `~/.parkth1026-pstack-orca/claude-profile`. | `claude-native` |
| Antigravity CLI | `~/.gemini/antigravity-cli/skills` and `~/.gemini/config/agents`. Run `agy agents` first. | `antigravity-native` |
| OMP (oh-my-pi) | `~/.omp/agent/skills` and `~/.omp/agent/agents` | `catalog` requires Orca's model catalog |
| ZCode | `~/.zcode/skills` and `~/.zcode/agents` | `catalog` requires Orca's model catalog |

The three `*-native` modes inherit the current session's model and effort. They skip Orca setup, review locally and cannot run Arena. Inside Orca, the five profiles allow automatic discovery of `poteto-mode`, `interrogate` and `poteto-help`. Call the remaining skills by name.

Since v0.6.0, [42 additional Orca agent IDs](./orca-agents.md) use explicit file entries. ZCode can run workers with the host default. Codex, Claude Code, Antigravity CLI, OMP, Copilot, Muse and Pi support explicit models if the catalog validates the choice. The other 40 use defaults and cannot judge Arena.

## How Orca chooses agents

Use `$setup-pstack` in Codex or `/setup-pstack` in other native profiles. Check the preview before confirming. Repeat setup to check saved routes. If a role becomes unavailable, restore that agent or choose a replacement under **Customize**. Other valid routes can continue.

| Role | Recommended configuration |
| --- | --- |
| Features, refactors, fixes, performance work, hillclimbing, writing and swarm workers | `inherit-parent` follows the active agent when eligible. |
| `interrogate reviewers` | With multiple eligible agents, `peer-1` and `peer-2` prefer other agents from Codex, Claude Code and Antigravity CLI. Other eligible agents come next, then the active agent. With only one eligible agent, setup recommends a single reviewer. |
| `arena runners` | Two candidate implementations in separate worktrees. One agent can fill both slots. |
| `arena cross-judge pool` | One judge from an ordered list, defaulting to `peer-1, peer-2` (excluding self-fallback). Supports catalog-backed host defaults (`static` single-vendor catalogs or `dynamic` multi-vendor catalogs verified via launch receipt) and explicit `<agent> <model> [effort]` pins from a known vendor. Arena Phase A stops before launching candidates unless at least one `static` cross-vendor seat qualifies. |

Selecting a different agent does not guarantee a different model vendor. [Interrogate](../tree/skills/interrogate/SKILL.md) verifies findings by rerunning commands. [Arena](../tree/skills/arena/SKILL.md) compares alternatives against a rubric and retests the combined result.

## Models and cost

For day-to-day changes, use Orca **Settings → Agents** or the agent CLI. When the plugin passes only an agent ID, Orca uses that agent's defaults. These can differ from the current chat. The plugin omits both `--model` and `--effort` in this case.

Use **Change budget** in setup to scale explicitly configured reasoning effort. A budget is an effort ceiling. It does not cap token usage, spending or the number of agents.

| Budget | Lead tasks and judge | Parallel workers and reviewers |
| --- | --- | --- |
| `small` | `medium` | `low` |
| `medium` (default) | `high` | `medium` |
| `large` | `xhigh` | `high` |

[Model routing](../runtime/models.mjs) checks explicit model IDs and catalog defaults marked `isDefault` for restricted names (`grok`, `cursor`, `xai`). With a host default, the final selection belongs to Orca or the CLI.

## What the plugin writes

- **Installation.** A local Node.js worker stores the bundle under `~/.parkth1026-pstack-orca/releases/<sha256>/`. It checks the release and managed entries before use. The installer skips conflicting user files. Check the entry source if a project skill has the same name.
- **Configuration.** Setup manages `~/.parkth1026-pstack-orca/config/pstack-models.md`. Use setup to change it. The first run can read compatible rules from `~/.cursor/rules/pstack-models.mdc` and `~/.claude/rules/pstack-models.md`. References such as `@cursor` and `@claude` follow later edits. The plugin does not write those official rules.
- **Your repository.** Creating project skills can write files to `.agents/skills/` and forwarding files to `.claude/skills/`. Existing `.cursor/skills/` entries are also discoverable. Some workflows write `decisions.tsv` or `.audit/`. Review these files before sharing them.
- **Delegation.** Reviewers can receive your uncommitted changes in separate worktrees. Check the configured agents and their data policies before sharing private code. Review instructions ask workers to leave the code unchanged. Inspect the working tree after a run.

See the [Orca adapter](../tree/docs/harness/orca.md) for worker checks, project boundaries and how Cursor-specific features map to Orca worktrees, GitHub CLI and browser tools.

## Claude Code and Grok

Grok can discover skills and roles under `~/.claude`. If you use the official pstack plugin, leave **Use global Claude Code profile** off in **pstack setup**. Existing global installations keep their location until you clear this option and confirm. The migration checks the old files and the new paths before moving managed entries. It leaves personal skills and sign-in data in place.

Start Claude with the private directory. It has its own [settings, credentials and history](https://code.claude.com/docs/en/env-vars). You may need to sign in again. Use a separate terminal or pass the same variable to the Claude process launched by Orca. If the launcher cannot pass it, use the terminal command below or choose another registered agent. A default Claude session cannot see the private commands.

```sh
CLAUDE_CONFIG_DIR="$HOME/.parkth1026-pstack-orca/claude-profile" claude
```

In PowerShell, run this in a new terminal. Close the terminal when done.

```powershell
$env:CLAUDE_CONFIG_DIR = Join-Path $HOME '.parkth1026-pstack-orca/claude-profile'
claude
```

From a checkout, preview and apply the migration with these commands. Use `global` in both commands to switch back. This can bring back [duplicate entries in Grok](./host-isolation.md). The installer refreshes existing registrations together, even with `--agent`. Without `--agent`, the CLI targets all initialized native profiles. Add `--detect-orca` to include detected portable agents.

```sh
node scripts/place.mjs install --agent claude --claude-profile private --dry-run
node scripts/place.mjs install --agent claude --claude-profile private
node scripts/doctor.mjs --home "$HOME"
```

## Troubleshooting

| Symptom | Next step |
| --- | --- |
| `approval_required` with exit code 3 | Check the proposed permissions, version and repository. Run the exact approval command Orca printed if you accept. |
| Missing skills or roles | Run **pstack: Show installed skills and native roles**. Check the profile, local edits and conflicts. Preserve your own files. Review and confirm in **pstack setup**, then open a new chat. |
| `Installation locked` or `Interrupted installation` | Wait for the writer to exit. Run **pstack: Recover an interrupted installation** and preview again, or repeat the original install or uninstall command. Status, doctor and dry runs are read-only. |
| `Recovery conflict` or `Unmanaged bundle` | Back up the named files, including the private registry and journal. Compare with a trusted backup. Move personal files aside only after review. Older interrupted installs without ownership records need manual inspection. Never delete the lock, journal or profile to force a retry. |
| `Missing or changed host root: codex` | Check the registered path in `.hosts.json`. Use the original `CODEX_HOME` for this command. Account-specific shells may select another directory. |
| A reviewer did not start | Run setup again. Check the available agents, selected model and worker result. The status bar verifies files only. |
| Arena has no eligible judge | Configure a model with a known vendor different from the lead's. You can still use ordinary tasks or review. |
| Updating or uninstalling the wrong instance | Run `orca plugin list --json` and match `pluginKey` to the installation source. A folder install can have a different key from a Git install. |

## Updating and removing the plugin

Update in **Settings → Plugins**, or replace `<pluginKey>` with the value from the list command and run `orca plugin update <pluginKey>`. Open **pstack setup**, preview the selected registrations, confirm and start a fresh chat. Activation and status checks do not enroll agents. To remove a single registration, run `node scripts/place.mjs uninstall --agent claude` from the checkout, replacing `claude` with the target ID.

To uninstall, first run **pstack: Remove skills from my agents** in Orca. Then run `orca plugin uninstall <pluginKey>`. Removal keeps your settings and user-owned skills.

[Development and contribution guide](../CONTRIBUTING.md) · [Report a problem with this port](https://github.com/parkth1026/pstack-orca/issues)
