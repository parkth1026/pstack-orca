# parkth1026/pstack-orca · Verified Multi-Agent Engineering Edition

English · [简体中文](./README.zh-CN.md) · [Track 1 Eval V2](docs/benchmark-track1-v2.md) · [Attribution](./NOTICE.md)

This independent community Orca plugin brings Lauren Tan (@poteto)'s [`cursor/plugins/pstack`](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack), pinned at v0.15.51, to Claude Code, Codex and Antigravity CLI. Lauren Tan, Cursor and the Orca team do not endorse this port.

**Track 1 Eval V2** is a single run (N=1, 3 tasks). It compared the unbundled Bot-side [`pstack-supervisor` contract at `143a8ed7`](https://github.com/parkth1026/pstack-orca/blob/143a8ed77e98d76363615b4bc451c5f7e27f1f0c/docs/orca-bot-contract.md) (Codex authors, Claude blind reviewers) with a native single-agent Antigravity baseline without the contract. Both passed 57/57 official checks. Claude caught a wrong-revision refund (BG6) before delivery. The contract arm passed **7/7 vs 6/7** production-defect probes, with 16 vs 3 workers and about 60 vs 18 minutes. Different author models confound the result. Single-agent pstack and `pstack-autopilot` were not tested.

| Dimension | Single-Agent pstack | Minimal Orca Skill-Bundle Ports | parkth1026/pstack-orca |
|---|---|---|---|
| Workflow | Single-CLI playbooks | Packaged skills or templates | `pstack-autopilot` with cross-vendor blind review |
| Hosts | One per run | Varies by port | Three hosts, five roles in `pstack setup` |
| Published benchmark | None | Not tested here | [`pstack-supervisor` contract 7/7 vs native Antigravity baseline 6/7](docs/benchmark-track1-v2.md) |

Use independent review for risky behavior or configuration changes.

**When NOT to use heavy blind review**

Skip it for copy edits, throwaway prototypes or tight budgets for time or tokens.

[![CI](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

Sync 64 Markdown skill entries with companion scripts and 2 native roles (`poteto-agent` and `comment-sicko`) to three first-class hosts. One CLI writes the change. Other CLIs review or judge it through `orca orchestration worker-start` and `--spec-file` role injection. Out of the box (`routing: {}`), every role uses Orca **Settings > Agents** defaults; optional sparse overrides let you customize per-role CLI, model, and effort (`code`, `judgment`, `swarm`, `reviewers`, `judge`) and reset any role back to default.

## Install

[Open in Orca](https://orca.dev/plugins/parkth1026.parkth1026-pstack-orca?catalog=community)

Requirements: **Orca 1.4.248+** and **Node.js 22+**.

```sh
orca plugin install parkth1026/pstack-orca
```

Open **pstack setup**, the only sidebar panel. It opens on **Quick Start** once a CLI is installed. A first install, legacy files or an invalid config open **Setup** instead.

1. **Install** detects local CLIs. Sync skills to Codex, Antigravity or Claude Code.
2. **Role Overrides** optionally sets the five roles in `$XDG_CONFIG_HOME/pstack-orca/config.json` or, by default, `~/.config/pstack-orca/config.json`. Preview the upstream `large`, `medium` or `small` presets, or choose primary and backup agents for single roles and per-slot reviewer fallbacks.
3. **Quick Start** lists 14 task examples with their limits, 40 skills and 24 callable principles. Pick a tab, or search in everyday English or Chinese (`slow`, `修bug`, `换会话`). Fill in the blanks inside the command, select `$` for Codex or `/` for Claude Code and Antigravity, then click **Copy** or press Enter. If the clipboard fails, the command is selected so you can press Ctrl/⌘+C.

Use `/pstack-autopilot` (`$pstack-autopilot` in Codex) or the [project Bot template](docs/orca-bot-contract.md) to run the same workflow. Both use these role settings and package `poteto` engineering discipline for everyday users: product-angle triage filters out low-level trivia (auto-picking reversible `>70%` defaults with a four-layer audit trail), three-tier "no blind box" previews pair structured cards, interactive HTML comparison reports, or high-fidelity UI mockups through `::orca-visual` and `Needs you --file`, and code changes require an independent reviewer from another model vendor before stopping at a verified local branch.

Select **Full guide** to read the overview and ten chapters in Orca. Switch between Chinese and English within a chapter, explore four stages of autonomy, six workflows and three flowcharts, search the catalog or fill in and copy any of 25 templates. To share the same guide, send [guide/index.html](guide/index.html). It works offline by double-clicking the file.

Or run the direct installer CLI from a checkout:

```sh
node scripts/install.mjs sync --hosts codex,antigravity
node scripts/install.mjs status
node scripts/install.mjs remove --hosts codex
```

If a legacy `~/.parkth1026-pstack-orca` or `~/.pstack-orca` directory exists, `sync` stops with `legacy_detected`. Review the listed paths and run `node scripts/install.mjs cleanup-legacy --confirm` (or click **Clean up old files** in the panel).

## First-class hosts

| Host | Skills directory | Native roles directory |
| --- | --- | --- |
| Codex | `~/.agents/skills/` (shared, +57 `agents/openai.yaml`) | `~/.codex/agents/*.toml` |
| Antigravity CLI | `~/.agents/skills/` (shared) | `~/.gemini/config/agents/*.md` |
| Claude Code | `~/.claude/skills/` (also visible to Grok) | `~/.claude/agents/*.md` |

Other installed Orca CLIs can still be used as passthrough targets in `routing` (`code`, `judgment`, `swarm`, `reviewers`, `judge`).

## Permissions and local files

The `trusted-worker` runs with your account's access to this machine. `capabilities: []` means no additional Orca API grants require consent. The plugin sends no telemetry.

- On activation, `main.mjs` can automatically sync previously installed hosts when the version changes, the bundle adds a file or tracked content changes. Manual and automatic sync write to the host directories above. Routing lives in `~/.config/pstack-orca/config.json` and installer file hashes live in `~/.config/pstack-orca/install-state.json` (or under `$XDG_CONFIG_HOME/pstack-orca/` when set).
- The worker calls `statusBar.update` and runs the `orca` CLI to list installed agents and models and open or reuse a guide tab. Copying a command starts a clipboard subprocess (PowerShell, `pbcopy`, `wl-copy` or `xclip`).
- Opening the offline guide starts a read-only server on `127.0.0.1` with a temporary port. It checks the HTTP `Host` header and serves only GET and HEAD requests.
- If you invoke `watch-pr`, it can run `bun install --frozen-lockfile` under `poteto-mode/scripts/`, download dependencies into `node_modules/` and query GitHub through `gh`.

## Upgrade from v0.7.1

This checkout removes `pstack prompts`, `Mod+Alt+P` and four grants (`workspace:read`, `agent:read`, `terminal:send`, `agent:launch`). Copy starter prompts from **Quick Start**.

Update in place. The three `watch-pr` tests use `.spec.ts` in the repository and keep their v0.7.1 `.test.ts` names when installed. Sync retains ownership, so removing the last host removes unmodified copies without leaving duplicate tests.

## Uninstall

1. In **pstack setup**, open **Setup**. Under **Install**, click **Remove** for each installed host.
2. Review shared skills, user-modified files, optional Bun dependencies, `config.json` and `install-state.json`. Codex and Antigravity share skills until the last owner is removed. Keep any settings or edits you need.
3. Run `orca plugin uninstall parkth1026.parkth1026-pstack-orca`. This removes the Orca plugin. External files can remain.

## Try it

From the root, run the offline [notification-retry example](./examples/notification-retry/) with **Node.js 22+**.

```sh
cd examples/notification-retry
node repro.mjs --compare
```

| Implementation | Test output | Exit |
| --- | --- | --- |
| `current` | `FAIL  total=4  alice/order-7=[1,2]  others=true` | 1 |
| `overwrite` | `FAIL  total=3  alice/order-7=[2]  others=true` | 1 |
| `keepFirst` | `PASS  total=3  alice/order-7=[1]  others=true` | 0 |

## Reference

- [Orca adapter](./adapter/orca.md)
- [Reference](./docs/reference.md)
- [ADR-0001](./docs/adr/0001-orca-agent-cli.md)
- [Contributing](./CONTRIBUTING.md)
- [Changelog](./CHANGELOG.md)
