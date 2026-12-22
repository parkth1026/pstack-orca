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

Since v0.6.0, [42 additional Orca agent IDs](./orca-agents.md) use explicit file entries. ZCode can run workers with the host default. Codex, Claude Code, Antigravity CLI, OMP, Copilot, Muse and Pi support explicit models if the catalog validates the choice. The other 40 use defaults for ordinary routes and cannot judge Arena. Grok and Cursor also accept third-party models through [explicit fallback lists](#agent-priority-and-model-fallback).

## How Orca chooses agents

Under [ADR-0001](./adr/0001-orca-agent-cli.md), fresh Orca setups use `current-cli` for six ordinary roles. A Codex session sends `--agent codex`. A Claude Code session using the same table sends `--agent claude`. Neither needs the parent model ID. Orca applies the CLI defaults without `--model` or `--effort`. If the CLI or its required catalog is unavailable, the route stops. You cannot pin a model or effort on this alias or use it as a judge.

Run `$setup-pstack` in Codex or `/setup-pstack` in other native profiles. To switch saved roles, select **Customize**, request `current-cli` on those lines (for example `bug-fix: current-cli`), review the preview and confirm. Rechecking alone preserves saved choices. On first setup, compatible budget and panel fields can come from official rules. To import ordinary roles too, explicitly choose the `cursor` or `claude` source before confirming. Only the selected source supplies ordinary roles.

| Role | Current setup suggestions and constraints |
| --- | --- |
| Features and refactoring, bug fixes, performance, hillclimbing, judgment and prose, swarm workers | `current-cli` follows the active CLI. A bare agent name selects that CLI’s defaults across sessions. Use `agent model [effort]` for an explicit override. |
| `interrogate reviewers` | With multiple eligible agents, `peer-1` and `peer-2` prefer other agents from Codex, Claude Code and Antigravity CLI. Other eligible agents come next, then the active agent. With only one eligible agent, setup recommends a single reviewer. |
| `arena runners` | Two candidate implementations in separate worktrees. One agent can fill both slots. |
| `arena cross-judge pool` | One judge from an ordered list, defaulting to `peer-1, peer-2` (excluding self-fallback). Supports catalog-backed host defaults (`static` single-vendor catalogs or `dynamic` multi-vendor catalogs verified via launch receipt) and explicit `<agent> <model> [effort]` pins from a known vendor. Arena Phase A stops before launching candidates unless at least one `static` cross-vendor seat qualifies. |

Selecting a different agent does not guarantee a different model vendor. [Interrogate](../tree/skills/interrogate/SKILL.md) verifies findings by rerunning commands. [Arena](../tree/skills/arena/SKILL.md) compares alternatives against a rubric and retests the combined result.

## Worker roles and model inheritance

Follow the installed [Orca planning protocol](../tree/docs/harness/orca.md#plan-every-orca-worker). The coordinator supplies the task and workflow. The runtime returns `role` and `roleReason` from the workflow alone. All workers check the managed release and read `worker.md`. Workers never select models or delegate.

| Role | Additional instructions |
| --- | --- |
| `generalPurpose` | Check the `worker` entry and execute the task. No role file or full skill required. |
| `poteto-agent` | Verify and read the role, adapter and full `poteto-mode` skill including its Principles index. Read individual principles as needed. |
| `comment-sicko` | Check the role. Its body appears once in the brief. Only edit comments in scope. |

1. `models.mjs route` previews the model. `plan-worker` generates a brief and digest without launching. Use `helper` for direct assistance and `review` with `named` for a named read-only reviewer.
2. `start-worker` rebuilds the plan from the original request and checks its ID. It sends the generated spec to local Orca on stdin. Each coordinator, project directory and seat ID permits one attempt. Reservations and receipts under `.audit/pstack-dispatch/` omit task text. Check Orca before recovery if the outcome is unknown.
3. Use the same envelope with `inspect-worker` after completion or before resume. It compares the dispatch, saved task text and available entry checks. For `poteto-agent`, add `principles` to the inspection envelope with the reported `principle-*` names in read order. Omit it if unknown. `readEvidence` requires complete results for separate `Get-Content -Raw` or `cat` commands in kickoff order. A partial transcript, missing declaration or unsupported command leaves it unverified. After completion, if the projection lacks a provider, both the launch and the transcript must identify the same host. `verify-worker` only compares supplied observations. Verify role reads, native identity and task results separately.

Direct delegates use `poteto-agent` for development, investigation, fixes, writing and helper tasks. Review, verification, Swarm, Interrogate and Arena seats use `generalPurpose`. A read-only review skips comment cleanup. Only `no-comments` supplies the comment specialist’s instructions. Saved `auto` and `inherit-parent` choices preserve the same roles. For these two choices, `plan-worker` requires the actual parent host and exact model ID, even if the route preview shows no model. Planning stops if that ID is unknown or unsupported.

## Agent priority and model fallback

Before dispatch, Orca checks a local `arena runners` pair of bare host names against the current worktree. It preserves available seats and fills missing seats with unused healthy agents. If no replacement qualifies, dispatch stops. Re-enabling a host restores its place on the next run. Named requests, model pins and judge checks stay strict.

Ask Codex for a preview. Use `/setup-pstack` on other agents.

> $setup-pstack For Opus 5.5, prefer Copilot, then Antigravity, then OMP. Preview the order and keep my existing role choices.

Under **Customize → Model fallback**, review the exact model IDs, efforts, selected route and skipped entries. Confirmation saves the list alongside the roles in the private `pstack-models.md`. For example,

```text
fallback/opus-5.5: copilot claude-opus-5.5, antigravity claude-opus-5-5, omp github-copilot/claude-opus-5.5
```

Request `opus-5.5` by name or set a role such as `bug-fix: fallback/opus-5.5`. Inspect the result with `node "<pstack>/runtime/models.mjs" route codex --fallback opus-5.5` in Orca. The name is a user label. Only the listed model IDs qualify. Grok and Cursor can supply explicit third-party models in these lists. Judges cannot use them. Budget changes preserve list efforts.

The runtime skips missing agents, unavailable catalogs, missing models, unsupported efforts and choices that are cooling down. It stops when no option qualifies. Catalogs cannot read remaining quota.

After launch, only a quota or rate-limit error switches to the next listed choice. The parent runs `failover` with the exact `fallback.choice` and the worker error text. The runtime records a cooldown and returns the next route. Other errors stop. A cooled choice returns when its `until` time passes. Without a reset time in the error, the wait is 60 seconds. A stated reset is used, and it is capped at 14 days. Judges and named hosts do not use this switch.

Open **pstack setup** and choose **Order model fallback** to reorder a saved list, add a catalog model and confirm. The panel uses the same preview token as setup. Chat setup remains available.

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
| `Source host unavailable (not registered)` | Install an entry for the agent starting the workflow in **pstack setup**. Confirm and start a new chat. |
| `Host unavailable in Orca` | Run `orca agent installed --worktree current --json` in the execution worktree. Check the agent ID. If it appears in the list, check whether the initiating skill still points to an older release. |
| A reviewer did not start | Run setup again. Check the available agents, selected model and worker result. The status bar verifies files only. |
| Arena has no eligible judge | Configure a model with a known vendor different from the lead's. You can still use ordinary tasks or review. |
| Updating or uninstalling the wrong instance | Run `orca plugin list --json` and match `pluginKey` to the installation source. A folder install can have a different key from a Git install. |

## Updating and removing the plugin

Update in **Settings → Plugins**, or replace `<pluginKey>` with the value from the list command and run `orca plugin update <pluginKey>`. Open **pstack setup**, preview the selected registrations, confirm and start a fresh chat. Activation and status checks do not enroll agents. To remove a single registration, run `node scripts/place.mjs uninstall --agent claude` from the checkout, replacing `claude` with the target ID.

To uninstall, first run **pstack: Remove skills from my agents** in Orca. Then run `orca plugin uninstall <pluginKey>`. Removal keeps your settings and user-owned skills.

[Development and contribution guide](../CONTRIBUTING.md) · [Report a problem with this port](https://github.com/parkth1026/pstack-orca/issues)
