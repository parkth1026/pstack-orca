English | [简体中文](./README.zh-CN.md)

# pstack for Orca

[![CI](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

![pstack for Orca uses workflows by Lauren Tan (@poteto) to coordinate AI agents that write, review, and test code.](./docs/assets/pstack-for-orca.png)

[Lauren Tan (@poteto)](https://github.com/poteto) created [pstack](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack). This community port brings pstack 0.15.51 to [Orca](https://github.com/stablyai/orca). Use one agent to write code and others to review it, test it or compare solutions.

The plugin recognizes [all 47 agent IDs in Orca 1.4.310](./docs/orca-agents.md). **5 agents** get native skills and roles. **42 agents** use a portable `pstack-orca` entry inside Orca. Both paths use the same **61 skills** (60 from pstack and `deslop` from `cursor-team-kit`) and **2 role definitions**. See [NOTICE.md](./NOTICE.md) for credits.

## Why This Port

- **Agent defaults** — Workers and reviewers use the model and effort configured in Orca **Settings → Agents** or the agent CLI.
- **Cross-agent review** — `peer-1` and `peer-2` prefer other available agents from Codex, Claude Code and Antigravity CLI. Other eligible agents can fill open seats.
- **Arena judging** — Judges need explicit model IDs from known vendors. Arena requires a judge from a different vendor than the parent.
- **Installation integrity** — Each entry checks the release and managed files. The installer keeps user-owned skills and leaves official Grok and Cursor plugins in place.

---

## Quick Start (0 → 1)

### 1. Prerequisites & Orca Agent Defaults

1. Install **Orca** (`>= 1.4.248`) and **Node.js** (`>= 22`).
2. Install and sign in to the agent CLIs you plan to use. See [agent compatibility](./docs/orca-agents.md) for the entry each one uses.
   - If you use Antigravity CLI, run `agy agents` once to complete its profile migration.
3. In **Settings → Agents**, set the model and effort where supported. Other agents use their own CLI defaults.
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

The plugin checks initialized native profiles and asks Orca for installed agents. Click **pstack** in the status bar.

- For Codex, Claude Code, Antigravity CLI, OMP and ZCode, check for `61/61 skills` and `2/2 native roles`.
- For the other 42 agents, look for `Orca portable entry (yes)`. Copy the `SKILL.md` path. The agent must be able to read files and run Node and the Orca CLI. A file check alone cannot confirm a live task.
- Adding a new agent CLI later? Restart or reload the plugin and it enrolls automatically.
- User-owned skills with the same name are preserved and skipped without blocking installation.

### 4. Run Setup Once & Start a Task

Open a **new Orca chat** in your project. All agents share one setup. Use these commands for the five native profiles.

| Host | Help | One-Time Setup | Start a Task | Adversarial Review |
| :--- | :--- | :--- | :--- | :--- |
| **Codex** | `$poteto-help` | `$setup-pstack` | `$poteto-mode <goal>` | `$interrogate` |
| **Claude Code** | `/poteto-help` | `/setup-pstack` | `/poteto-mode <goal>` | `/interrogate` |
| **Antigravity CLI** | `/poteto-help` | `/setup-pstack` | `/poteto-mode <goal>` | `/interrogate` |
| **OMP / ZCode** | `/poteto-help` | `/setup-pstack` | `/poteto-mode <goal>` | `/interrogate` |

For a **portable entry**, replace `<path>` with the path from the status bar and `copilot` with your [Orca agent ID](./docs/orca-agents.md). Send each request separately. Review the setup preview before approving it.

```text
Read "<path>" for pstack-orca. My Orca agent ID is copilot. Run setup-pstack.
Read "<path>" for pstack-orca. My Orca agent ID is copilot. Use poteto-mode to fix the failing retry test and rerun it.
```

Example task in Codex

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
| `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose`, `swarm workers` | `inherit-parent` | Routes to the active session's host using Orca **Settings → Agents** defaults (`model: null, effort: null`). |
| `interrogate reviewers` | `peer-1, peer-2` when peers are available | Prefers other hosts from Codex, Claude and Antigravity, then uses available alternatives. |
| `arena runners` | First two eligible agents | Runs candidates in isolated child worktrees. A single eligible agent can fill both seats. |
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
| **ZCode** | `~/.zcode/skills`, `~/.zcode/agents` | Workers use the host default model | `catalog` mode |
| **[42 portable agents](./docs/orca-agents.md)** | One `pstack-orca/SKILL.md` per directory | Explicit file access, verified role instructions | Requires Orca |

This port allows explicit models for Codex, Claude Code, Antigravity CLI, OMP, Copilot, Muse and Pi when the live catalog validates the selection. The other 40 agents use their host defaults and cannot judge Arena.

- The five native profiles expose `poteto-mode`, `interrogate` and `poteto-help` for implicit discovery. Other skills stay manual. Portable agents use the explicit entry.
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
# Run the full test suite (Node >= 22)
node --test test/*.test.mjs

# Validate plugin manifest and release entry
orca plugin validate . --json
orca plugin release-entry . --json

# Dry-run / apply local CLI placement and read-only doctor check
node scripts/place.mjs install --detect-orca --dry-run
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
