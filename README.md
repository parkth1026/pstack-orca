# pstack for Orca

English · [简体中文](./README.zh-CN.md)

[![Release](https://img.shields.io/github/v/release/parkth1026/pstack-orca)](https://github.com/parkth1026/pstack-orca/releases/latest)
[![CI](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**Let one coding agent write the change. Ask others to prove what breaks.**

Run [pstack](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack) in [Orca](https://github.com/stablyai/orca) with the agents you already use. For example, write a fix in Codex and run `$interrogate`. With all three agents configured and available, Claude Code and Antigravity CLI can review independently. Codex reruns their checks and reports only reproducible failures.

[Install](#install) · [Try the example](#try-it) · [Choose a workflow](#workflows) · [47 agent IDs](./docs/orca-agents.md) · [Guide](./tree/docs/guide/README.md)

![pstack for Orca. Write code, review changes and run tests.](./docs/assets/pstack-for-orca.png)

[Lauren Tan (@poteto)](https://github.com/poteto) created pstack. [@parkth1026](https://github.com/parkth1026) maintains this community port for Orca. [Credits and adaptations](./NOTICE.md)

## Install

You need **Orca 1.4.248+**, **Node.js 22+** and a signed-in coding agent. Choose your default model and effort in **Settings → Agents** where available. For Antigravity CLI, run `agy agents` once first.

```sh
orca plugin install parkth1026/pstack-orca
```

The plugin runs a local Node.js worker. It detects installed agents and writes native skills and roles or a portable entry. If Orca returns `approval_required` (exit 3), review the requested access. To proceed, run the exact command Orca prints with its approval fingerprint. You can also install or update from **Settings → Plugins**.

1. Click **pstack** in the status bar. For native profiles, look for `61/61 skills` and `2/2 native roles`. The installer skips user-owned files. [Check conflicts](./docs/reference.md#troubleshooting) if the count is lower.
2. For a [portable agent](./docs/orca-agents.md#using-a-portable-entry), look for `Orca portable entry (yes)`. Copy the displayed `SKILL.md` path and use the example below the table.
3. Open a **new Orca chat** in your project. Run setup once, check the proposed agents and confirm your settings. All agents share this configuration.

| Agent | Setup | Help | Start a task |
| --- | --- | --- | --- |
| Codex | `$setup-pstack` | `$poteto-help` | `$poteto-mode <goal>` |
| Claude Code, Antigravity CLI, OMP, ZCode | `/setup-pstack` | `/poteto-help` | `/poteto-mode <goal>` |

<details>
<summary>Start with a portable entry (Copilot example)</summary>

Replace `<path>` with the path from the status bar and `copilot` with the [current agent ID](./docs/orca-agents.md). Send the first request, review the configuration and confirm it. Send the second request separately.

```text
Read "<path>" for pstack-orca.
My Orca agent ID is copilot.
Run setup-pstack.
```

```text
Read "<path>" for pstack-orca.
My Orca agent ID is copilot.
Use poteto-help to explain how to
review this branch without editing.
```

</details>

## Try it

**Can a fix pass a count check and still lose the original notification?** Alice retries an order. Bob has the same order number, and Alice has another order. Each user should get the first notification for each order exactly once.

Use a test copy of this repository. From its root, run the [example](./examples/notification-retry/) with Node.js. No extra packages or model calls are needed.

```sh
cd examples/notification-retry
node repro.mjs
```

The first run should fail with exit code `1`. Open the repository root in Orca and send this to Codex. Other native agents use `/` in place of `$`.

```text
$poteto-mode Fix duplicate notifications
in examples/notification-retry/
Keep the first message per user and event.
Only edit notify.mjs. Run node repro.mjs
in that directory before and after.
Report outputs and exit codes. No commits.
```

Rerun the same command yourself. Both proposed fixes leave three messages. Only one keeps Alice's **first** attempt.

| Implementation | Test output | Exit |
| --- | --- | --- |
| Original | `FAIL  total=4  alice/order-7=[1,2]  others=true` | 1 |
| Overwrite the first message | `FAIL  total=3  alice/order-7=[2]  others=true` | 1 |
| Keep the first message | `PASS  total=3  alice/order-7=[1]  others=true` | 0 |

Compare the [three implementations](./examples/notification-retry/README.md). The table shows [local test results](./examples/notification-retry/repro.mjs). It does not measure how often an agent catches the bug.

## Workflows

Pick a task. The examples use Codex syntax.

| Goal | Prompt |
| --- | --- |
| Understand an unfamiliar branch | `$poteto-help How should I investigate this branch before editing?` |
| Fix a bug | `$poteto-mode Reproduce the bug, fix it and rerun the failing test.` |
| Review a change | `$interrogate Check the retry fix for data loss. Do not apply fixes.` |
| Compare approaches | `$poteto-mode Use Arena to compare two designs against the same tests.` |
| Reuse a verification procedure | `$create-verification-skill Capture how to verify this app locally.` |
| Record decisions | `$show-me-your-work Keep a decision log for this task.` |

### How a review works

```mermaid
flowchart LR
  A[Codex change] --> B[Claude Code review]
  A --> C[Antigravity CLI review]
  B --> D[Codex reruns checks]
  C --> D
  D --> E[Verified findings]
```

This example shows one possible configuration. [Interrogate](./tree/skills/interrogate/SKILL.md) prefers other available agents. It can fall back to the current agent. If no failure survives verification, it reports that outcome. Fixes are a separate task.

[Arena](./tree/skills/arena/SKILL.md) compares candidate solutions in separate worktrees. It requires a judge whose model vendor differs from the lead agent's. Reviews and Arena use additional model calls. Check [routing and budgets](./docs/reference.md#models-and-cost) before starting a large task.

## Agents

Since v0.6.0, the plugin recognizes [47 IDs in Orca 1.4.310](./docs/orca-agents.md). **5 profiles** install native skills and roles. **42 profiles** use a portable entry that requires file access, Node.js and Orca CLI. Registration tests use fixtures. Check a live task before relying on a particular client. [Compatibility and limits](./docs/reference.md#agent-support)

The plugin bundles [60 skills from pstack 0.15.51](./tree/VERSION), [deslop](./tree/skills/deslop/SKILL.md) and [two role definitions](./tree/agents/). It reuses Orca's agent defaults and leaves official Grok and Cursor plugin files in place. Project skills can be shared across tools.

## Help and maintenance

- **Where does the plugin write?** Review [files, configuration and delegated work](./docs/reference.md#what-the-plugin-writes) before using private repositories.
- **Update or remove the plugin.** Find the matching `pluginKey` with `orca plugin list --json`. [Follow the update and removal steps](./docs/reference.md#updating-and-removing-the-plugin).
- **Check what was tested.** [CI](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml) runs the test suite on Linux, macOS and Windows. For a live task, check which agents actually ran and inspect their results.
- **Get help.** Read the [10-part guide](./tree/docs/guide/README.md), [recipes](./tree/docs/guide/10-recipes-and-pitfalls.md) or [report a port issue](https://github.com/parkth1026/pstack-orca/issues).

[Contributing](./CONTRIBUTING.md) · [Changelog](./CHANGELOG.md) · [MIT license](./LICENSE) · [Notices](./NOTICE.md)
