English | [简体中文](./README.zh-CN.md)

# pstack for Orca

[![CI](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

Run [pstack 0.15.51](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack) (by Lauren Tan) inside [Orca](https://github.com/stablyai/orca) across **Codex**, **Claude Code**, **Antigravity CLI**, **OMP (oh-my-pi)**, and **ZCode**.

Ships all **60 upstream pstack skills** (22 byte-identical playbooks, 24 engineering principles, 2 native roles) plus **`deslop`** from `cursor-team-kit` (61 skills total), using official unprefixed skill names. See [NOTICE.md](./NOTICE.md) for upstream attribution and exact adaptations.

## Why This Port

- **Single Source of Truth for Models**: Execution and review seats pass through (`model: null, effort: null`) to the defaults you configure in Orca **Settings → Agents**. Change your everyday model once in Orca UI—no editing config files when models upgrade.
- **Complementary Cross-Host Review**: `interrogate reviewers` defaults to `peer-1, peer-2`, dynamically selecting the other two hosts from `{codex, claude, antigravity}` outside your active coding host (code in Codex → reviewed by Claude + Antigravity; code in Claude → reviewed by Codex + Antigravity; code in Antigravity → reviewed by Codex + Claude).
- **Verified Cross-Vendor Judging**: `arena cross-judge pool` enforces explicit, known-vendor model IDs so Arena never self-judges even on multi-vendor hosts like Antigravity or OMP.
- **5-Host Isolation & Integrity**: Content-addressed immutable releases under `~/.parkth1026-pstack-orca/releases/<sha256>/`, runtime SHA-256 verification (`runtime/check.mjs`), zero interference with official Grok/Cursor plugins, and automatic preservation of user-owned skills.

---

## Quick Start (0 → 1)

### 1. Prerequisites & Orca Agent Defaults

1. Install **Orca** (`>= 1.4.248`) and **Node.js** (`>= 22`).
2. Sign in to the agent CLIs you want to use (Codex, Claude Code, Antigravity CLI, OMP, or ZCode).
   - If you use Antigravity CLI, run `agy agents` once to complete its profile migration.
3. Open Orca **Settings → Agents** and set your preferred default **Model** and **Effort** for each agent.
   - `pstack-orca` reuses these Orca defaults automatically for all passthrough seats.

### 2. Install the Plugin into Orca

Run the two-step install command in your terminal (no `git clone` required):

```bash
orca plugin install parkth1026/pstack-orca
```

Because this plugin runs a local Node.js worker (`trusted-worker`) to place skill stubs, Orca prints the permission summary and exits with code `3` (`approval_required`). Re-run the exact `--approve <fingerprint>` command Orca prints:

```bash
orca plugin install parkth1026/pstack-orca --approve <fingerprint>
```

> You can also install from Orca **Settings → Plugins** by entering `parkth1026/pstack-orca` and approving the prompt.

### 3. Verify Automatic Skill Placement

When the plugin activates, it automatically detects every initialized host on your machine and installs all 61 skills and 2 native roles (`poteto-agent`, `comment-sicko`).

- Click **`pstack`** in the Orca status bar to confirm each host shows `installed yes`, `61/61 skills`, and `2/2 native roles`.
- Adding a new agent CLI later? Restart or reload the plugin and it enrolls automatically.
- User-owned skills with the same name are preserved and skipped without blocking installation.

### 4. Run Setup Once & Start a Task

Open a **new Orca chat** in your project and run setup once (shared across all 5 hosts):

| Host | Help | One-Time Setup | Start a Task | Adversarial Review |
| :--- | :--- | :--- | :--- | :--- |
| **Codex** | `$poteto-help` | `$setup-pstack` | `$poteto-mode <goal>` | `$interrogate` |
| **Claude Code** | `/poteto-help` | `/setup-pstack` | `/poteto-mode <goal>` | `/interrogate` |
| **Antigravity CLI** | `/poteto-help` | `/setup-pstack` | `/poteto-mode <goal>` | `/interrogate` |
| **OMP / ZCode** | `/poteto-help` | `/setup-pstack` | `/poteto-mode <goal>` | `/interrogate` |

Example task (Codex syntax; replace `$` with `/` on other hosts):

```text
$poteto-mode Fix duplicate notification retries. Keep the first notification per (user, event). Verify with `node repro.mjs`. Do not commit.
```

Example multi-host Arena bakeoff:

```text
$poteto-mode Use Arena to build two implementations of the retry deduplicator with Codex and Claude, have Antigravity's Gemini judge both against the rubric, merge the best parts, re-run tests, and report dispatch IDs.
```

---

## Model Routing & Budgets

`setup-pstack` manages `~/.parkth1026-pstack-orca/config/pstack-models.md` through deterministic two-phase validation (`runtime/models.mjs`). Do not hand-edit this file—use `/setup-pstack` (**Customize** or **Change budget**) for topology overrides, and use Orca **Settings → Agents** for everyday model/effort changes.

### Default Role Topology

| Role | Default Entry | Runtime Behavior |
| :--- | :--- | :--- |
| `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose`, `swarm workers` | `inherit-parent` | Routes to the active session's host using Orca **Settings → Agents** defaults (`model: null, effort: null`). From `zcode`, deterministically falls back to the first healthy execution host. |
| `interrogate reviewers` | `peer-1, peer-2` | Dynamically selects the other 2 hosts from `{codex, claude, antigravity}` excluding the active coding host, using each host's Orca defaults. |
| `arena runners` | `codex, claude` (first 2 online hosts) | Parallel candidate implementations in isolated child worktrees using each host's Orca defaults. |
| `arena cross-judge pool` | Explicit pinned models (e.g. `antigravity gemini-4-neon high, claude claude-sonnet-5-5 high`) | Requires explicit, known-vendor model IDs (`OpenAI`, `Anthropic`, `Google`, `DeepSeek`, `Zhipu`, etc.) so cross-vendor independence is statically verified before fan-out. |

### Reasoning Budgets (`small` / `medium` / `large`)

| Budget | Judge Pool & Core Pinned Ceiling | Parallel Pinned Ceiling |
| :--- | :--- | :--- |
| `small` | `medium` | `low` |
| `medium` (default) | `high` | `medium` |
| `large` | `xhigh` | `high` |

- **Passthrough vs. Budget**: Because `orca orchestration worker-start` enforces `--effort requires --model`, passthrough seats (`model: null`) follow Orca **Settings → Agents** rather than stepping down effort per budget. Budget tiers scale `arena cross-judge pool` and any custom seats where you explicitly pinned a model and effort.
- **Official Rule Reuse**: On first setup, `models.mjs` read-only inspects `~/.cursor/rules/pstack-models.mdc` and `~/.claude/rules/pstack-models.md` and can link compatible fields via `@cursor` / `@claude` without modifying official files.
- **Security Boundary**: Disallowed-vendor filtering (`grok` / `cursor` / `xai`) is strictly enforced on pinned `<agent> <model>` entries and catalog `isDefault` entries; passthrough entries delegate effective model selection to Orca **Settings → Agents** or the host CLI.

---

## Supported Hosts & Modes

| Host | Managed Directories | Orca Session (`mode: orca`) | Standalone Terminal (`*-native` / `catalog`) |
| :--- | :--- | :--- | :--- |
| **Claude Code** | `~/.claude/skills`, `~/.claude/agents` | Full cross-host Orca workers | `claude-native` (inherits session model, no setup needed) |
| **Codex** | `$CODEX_HOME/skills`, `$CODEX_HOME/agents` | Full cross-host Orca workers | `codex-native` (inherits session model, no setup needed) |
| **Antigravity CLI** | `~/.gemini/antigravity-cli/skills`, `~/.gemini/config/agents` | Full cross-host Orca workers | `antigravity-native` (inherits session model, no setup needed) |
| **OMP (oh-my-pi)** | `~/.omp/agent/skills`, `~/.omp/agent/agents` | Full cross-host Orca workers (passthrough works with 0 `isDefault` models) | `catalog` mode (requires Orca catalog) |
| **ZCode** | `~/.zcode/skills`, `~/.zcode/agents` | Coordinator entry only (`inherit-parent` falls back to first healthy worker host) | `catalog` mode |

- Only **3 entrypoints** (`poteto-mode`, `interrogate`, `poteto-help`) are exposed for implicit discovery; the remaining 58 skills stay manual (with `agents/openai.yaml` policies for Codex) to keep context windows lean.
- Cursor-only features (Cursor Automations, Bugbot, Cursor Cloud Agents) are mapped to Orca equivalents (`new-child` worktrees, `gh` CLI, Orca browser/terminal) or skipped with an explicit one-line note.
- **Shared Project Artifacts with Official pstack**: Project-local verification and mode skills write canonical files to `<repo>/.agents/skills/` and a plain-file delegating stub to `<repo>/.claude/skills/<name>/SKILL.md` across all hosts, including standalone `claude-native`. Existing project skills resolve across `.agents/skills/`, `.claude/skills/`, and `.cursor/skills/`. Decision trails and run notes use `decisions.tsv` and `.audit/` at the project root so the repository interoperates between Orca and official Grok/Cursor `pstack`.

---

## Updating, Diagnostics & Uninstalling

- **Update**: Run `orca plugin update parkth1026-pstack-orca` (or update in Orca **Settings → Plugins**). Open a new chat afterward.
- **Check Status**: Click **`pstack`** in the Orca status bar, or run **pstack: Show installed skills and native roles** from the command palette.
- **Uninstall**:
  1. Run **pstack: Remove skills from my agents** from the Orca command palette (removes only files owned by this plugin; preserves `~/.parkth1026-pstack-orca/config/pstack-models.md` and all user-owned skills).
  2. Remove the plugin with `orca plugin uninstall parkth1026-pstack-orca`.

---

## Development & Contributing

```bash
# Run the full unit test suite (100 tests, Node >= 22)
node --test test/*.test.mjs

# Validate plugin manifest and release entry
orca plugin validate . --json
orca plugin release-entry . --json

# Dry-run / apply local CLI placement and read-only doctor check
node scripts/place.mjs install --dry-run
node scripts/doctor.mjs --home "$HOME"
```

### Rebuilding `tree/` from Upstream

Keep your upstream `cursor/plugins` checkout **outside** this repository (so `orca plugin inspect .` stays under Orca's 2000-entry limit), then run:

```bash
git clone -c core.autocrlf=false https://github.com/cursor/plugins ../cursor-plugins
node scripts/build-tree.mjs ../cursor-plugins          # regenerate tree/
node scripts/build-tree.mjs ../cursor-plugins --check  # verify tree/ is up to date
```

Never edit `tree/` by hand—modify `adapter/` or `scripts/build-tree.mjs` and rebuild.

---

## Credits & License

- MIT License — see [LICENSE](./LICENSE), [NOTICE.md](./NOTICE.md), and [CHANGELOG.md](./CHANGELOG.md).
- Report issues with this Orca port in [parkth1026/pstack-orca/issues](https://github.com/parkth1026/pstack-orca/issues), not upstream to pstack.
