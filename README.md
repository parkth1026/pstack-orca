# pstack for Orca

English · [简体中文](./README.zh-CN.md)

[![Release](https://img.shields.io/github/v/release/parkth1026/pstack-orca)](https://github.com/parkth1026/pstack-orca/releases/latest)
[![CI](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**One agent writes the fix. Others challenge it with checks you can rerun.**

Use [pstack](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack) in [Orca](https://github.com/stablyai/orca) to review a branch, fix a bug or compare solutions. For example, run `$interrogate` in Codex. With Claude Code and Antigravity CLI configured as reviewers, each can test the change independently. Codex reruns their checks and reports what it can reproduce.

[Try without Orca](#try-it) · [Install](#install) · [47 agent IDs](./docs/orca-agents.md) · [Workflows](#workflows) · [Get help](#help-and-maintenance)

Official pstack selects models in Cursor. In Orca, the [workflow selects the role](./docs/adr/0001-orca-agent-cli.md). Fresh setups use `current-cli` for routine work. Orca applies the active CLI’s default model and effort. [Saved choices and how to switch](./docs/reference.md#how-orca-chooses-agents).

![pstack for Orca. Write code, review changes and run tests.](./docs/assets/pstack-for-orca.png)

[Lauren Tan (@poteto)](https://github.com/poteto) created pstack. [@parkth1026](https://github.com/parkth1026) maintains this community port for Orca. [Credits and adaptations](./NOTICE.md)

## Install

Use **Orca 1.4.248+** and **Node.js 22+**. Start and sign in to your coding agent first. For Antigravity CLI, run `agy agents` once. Choose agent defaults in **Settings → Agents**.

```sh
orca plugin install parkth1026/pstack-orca
```

1. Review access for the local Node.js worker. If Orca returns `approval_required` (exit 3), run the approval command it prints only if you accept. For an existing install, update in **Settings → Plugins**.
2. Open **pstack setup** in the sidebar. Select the agents where you start pstack and click **Preview changes**. Existing entries share updates. Agents that only receive tasks need no local pstack entry.
3. Check the paths, then click **Confirm install**. **Cancel** leaves your files untouched.

**Using Grok and Claude Code together?** Leave **Use global Claude Code profile** off. If it was already on, clear it before previewing. [Start Claude with the private profile](./docs/reference.md#claude-code-and-grok) to use its commands. Ordinary Claude sessions use separate settings.

### Start your first chat

Click **pstack** in the status bar. A complete native installation shows `61/61 skills` and `2/2 native roles`. If the counts are lower, [check for conflicts](./docs/reference.md#troubleshooting).

Open a **new Orca chat** with your agent. Send the two messages separately. First, review and confirm the proposed configuration. All agents share it. Then ask for a review prompt. Expect a suggested command and a guide link. You can decide whether to start the review.

**Codex**

```text
$setup-pstack
```

```text
$poteto-help How do I review this branch?
```

**Claude Code, Antigravity CLI, OMP or ZCode**

```text
/setup-pstack
```

```text
/poteto-help How do I review this branch?
```

**Copilot and 41 other agents** use a file instead. Copy the `SKILL.md` path next to `Orca portable entry (yes)` and [use the two portable prompts](./docs/orca-agents.md#using-a-portable-entry).

## Try it

**Both fixes leave three notifications. Which one lost Alice’s first message?** Alice retries an order. Bob has the same order number. Alice has a second order. Each user should receive only the first message for each order.

Download [the current source ZIP](https://github.com/parkth1026/pstack-orca/archive/refs/heads/main.zip) and unzip it, or use a fresh checkout of `main`. From the root, run the [offline example](./examples/notification-retry/) with **Node.js 22+**. It needs no Orca installation, packages or model calls.

```sh
cd examples/notification-retry
node repro.mjs --compare
```

Look at `alice/order-7`. The overwrite fix keeps attempt `[2]`. The correct fix keeps `[1]`. The comparison prints all three outcomes and exits with `0`. The last column shows the exit code when you test each implementation separately with `node repro.mjs`.

| Implementation | Test output | Exit |
| --- | --- | --- |
| `current` · original | `FAIL  total=4  alice/order-7=[1,2]  others=true` | 1 |
| `overwrite` · replace the first | `FAIL  total=3  alice/order-7=[2]  others=true` | 1 |
| `keepFirst` · keep the first | `PASS  total=3  alice/order-7=[1]  others=true` | 0 |

<details>
<summary>Try the fix with an agent in Orca</summary>

Open the checkout or extracted folder in Orca. Send this to Codex. Other native agents use `/` in place of `$`.

```text
$poteto-mode Fix duplicate notifications
in examples/notification-retry/
Keep the first message per user and event.
Only edit notify.mjs. Run node repro.mjs
in that directory before and after.
Report outputs and exit codes. No commits.
```

Run `node repro.mjs` yourself in the example directory. The exit code should change from `1` to `0`. [Compare the fixes](./examples/notification-retry/solutions.mjs). This example checks the code. It does not measure how often an agent finds a bug.

</details>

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

- **Installation problems.** [Recover an interrupted installation](./docs/reference.md#troubleshooting) or [check a Grok conflict](./docs/host-isolation.md). Keep the lock and recovery journal in place.
- **Files and settings.** Review [files, configuration and delegated work](./docs/reference.md#what-the-plugin-writes). See [update and removal instructions](./docs/reference.md#updating-and-removing-the-plugin) for existing installations.
- **Learn more.** [10-part guide](./tree/docs/guide/README.md) · [Recipes and pitfalls](./tree/docs/guide/10-recipes-and-pitfalls.md) · [CI results](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
- **Feedback.** [Search issues](https://github.com/parkth1026/pstack-orca/issues) · [Report a bug](https://github.com/parkth1026/pstack-orca/issues/new?template=bug.yml) · [Request a feature](https://github.com/parkth1026/pstack-orca/issues/new?template=feature.yml)

[Contributing](./CONTRIBUTING.md) · [Changelog](./CHANGELOG.md) · [MIT license](./LICENSE) · [Notices](./NOTICE.md)
