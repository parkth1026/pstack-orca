# pstack for Orca

English · [简体中文](./README.zh-CN.md)

[![CI](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**Minimal Orca-native multi-CLI orchestration and pure Markdown skill sync for [pstack](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack).**

One CLI writes the change. Other CLIs review or judge it through `orca orchestration worker-start` and `--spec-file` role injection. Out of the box (`routing: {}`), every role uses Orca **Settings > Agents** defaults; optional sparse overrides let you customize per-role CLI, model, and effort (`code`, `judgment`, `swarm`, `reviewers`, `judge`) and reset any role back to default.

## Install

Requirements: **Orca 1.4.248+** and **Node.js 22+**.

```sh
orca plugin install parkth1026/pstack-orca
```

Open **pstack setup** in the Orca sidebar for the single-page three-step setup flow: **1. Install** (detect local CLIs and sync `codex`, `antigravity`, and/or `claude`, while listing other detected passthrough CLIs), **2. Role Overrides** (optional sparse overrides across `code`, `judgment`, `swarm`, `reviewers`, and `judge`, with primary + backup fallback for single roles and upstream `large` / `medium` / `small` presets, stored in `~/.config/pstack-orca/config.json`), and **3. Quick Start** (core spirit, copy-ready prompt recipes, project verification skills, and one-click launch of the built-in **pstack Visual Guide** web page with the 4-stage hands-off autonomy ladder, six core workflows, 3 flowcharts, 23 editable prompts, and the full upstream guide, overview plus 10 chapters, in Chinese and English with a per-chapter switch). The guide is one self-contained file, `guide/index.html`, that also opens offline from disk.

Open **pstack prompts** (`Mod+Alt+P` in the right sidebar) for an editable prompt workbench persisted in `~/.config/pstack-orca/prompts.json`: browse when-to-use examples, fill `<placeholder>` forms, fill active CLI terminal inputs without submitting (`enter: false`), send to Orca Chat, or launch a fresh agent.

Or run the direct installer CLI from a checkout:

```sh
node scripts/install.mjs sync --hosts codex,antigravity
node scripts/install.mjs status
node scripts/install.mjs remove --hosts codex
```

If a legacy `~/.parkth1026-pstack-orca` or `~/.pstack-orca` directory exists, `sync` stops with `legacy_detected`. Review the listed paths and run `node scripts/install.mjs cleanup-legacy --confirm` (or click **Clean up legacy files** in the panel).

## First-class hosts

| Host | Skills directory | Native roles directory |
| --- | --- | --- |
| Codex | `~/.agents/skills/` (shared, +57 `agents/openai.yaml`) | `~/.codex/agents/*.toml` |
| Antigravity CLI | `~/.agents/skills/` (shared) | `~/.gemini/config/agents/*.md` |
| Claude Code | `~/.claude/skills/` (also visible to Grok) | `~/.claude/agents/*.md` |

Other installed Orca CLIs can still be used as passthrough targets in `routing` (`code`, `judgment`, `swarm`, `reviewers`, `judge`).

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
