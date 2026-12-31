# Changelog

All notable changes to `pstack-orca` are documented in this file.

## Unreleased

## [0.7.2] - 2026-12-31

### Changed
- **UI/UX interaction overhaul**: consolidated the sidebar into a single-file HTML **pstack setup** panel (`ui/panel.html`, AperClone sidebar styling) that opens on **Quick Start** when a CLI is installed and nothing needs attention, otherwise on **Setup**. All 14 task examples fit on one screen at common sidebar widths with limits beside each title; skills and principles are grouped, the command bar stays anchored at the bottom for in-place blank filling and `/` or `$` prefix switching (selecting the full command for Ctrl/Cmd+C if clipboard write fails), and **Quick Start** opens the same 11-chapter bilingual offline Visual Guide (`guide/index.html`) that works standalone from disk with 25 fill-and-copy templates (including a single-task prompt and a four-line project Bot `SOUL.md`). Refreshed the panel, Visual Guide, and store assets to a shared cool graphite and ice-blue theme with system sans-serif typography and at least 4.5:1 text contrast.
- **Upgrade from v0.7.1 (permission slimming)**: removed the `pstack prompts` panel, the `Mod+Alt+P` keybinding, direct delivery controls, and four unused manifest capabilities (`workspace:read`, `agent:read`, `terminal:send`, `agent:launch`). Existing personal templates on disk stay untouched, and `orca-plugin.json` declares `capabilities: []`.
- **Config and install-state decoupling**: split `~/.config/pstack-orca/config.json` (lightweight `version` and `routing` overrides for users and AI sessions) from `~/.config/pstack-orca/install-state.json` (`version`, `pluginVersion`, and per-file SHA-256 `installed` manifests), with read compatibility and atomic lossless migration on `sync`, `remove`, `save-routing`, and activation resync.
- Task examples follow their playbooks more closely: merging a stack requires an independent verifier pass, the no-merge queue verifies each change independently, worktree cleanup previews only, and the overnight template names `figure-it-out`.
- Activation migrates valid legacy routing and picks up new bundled files at the same version without repeatedly retrying conflicts. Sync keeps shared file ownership consistent across host upgrades, repairs interrupted updates, and removes retired files once their last owner is removed while preserving user edits.
- In-place upgrades from v0.7.1 map repository `watch-pr` `.spec.ts` files to their installed `.test.ts` paths so `sync` retains ownership and removing the last host leaves no duplicate test files.
- Unmarked legacy gateway files matching old gateway signatures are reported as manual-cleanup advisories only: they do not block `sync`, are not auto-deleted, and unreadable files do not fail status or cleanup checks. Marked leftovers and legacy `~/.parkth1026-pstack-orca` or `~/.pstack-orca` directories remain guarded.
- Legacy project Bot migration instructions live in [docs/orca-bot-contract.md](./docs/orca-bot-contract.md): replace older long charters and non-bundled `pstack-supervisor` references in `SOUL.md` with the four-line template, sync global skills through **pstack setup**, and remove local unmanaged `pstack-supervisor` copies.
- Translation checks reject lost arguments, bare commands, changed paths, empty examples, missing lines, and untranslated prompts.

### Added
- **Quick Start catalog and bilingual offline Visual Guide**: Quick Start indexes 14 task examples, 40 skills and 24 callable principles in English and Chinese with everyday phrase search (`slow`, `修bug`, `换会话`) and pull-request-first ranking for `pr`. The Visual Guide adds `/deslop`, Chinese scenarios, and a full Chinese translation of the overview and 10 upstream chapters (`guide/chapters-zh/`) with in-chapter language toggle, section-heading alignment across languages, and build-time catalog and translation drift gates.
- **Per-slot reviewer fallback chains and formal verification suites**: added per-slot ordered fallback chains for `routing.reviewers` (`Seat | Seat[]` per parallel slot, compatible with flat `Seat[]` lists) with fail-closed validation, per-slot backup editing and reordering in **pstack setup**, and explicit per-slot selection rules in `adapter/orca.md`. Added bounded exhaustive formal verification suites for config/routing state machines (`verify-config-and-routing`) and shared skill removal (`verify-shared-removal`).
- **Build-time Orca workflow compilation**: bundled `control-cli` and `control-ui` skills (growing the merged skill tree from 61 to 64 skills) with [ADR-0002](./docs/adr/0002-build-time-orca-compilation.md) host-binding compilation for `poteto-mode`, Feature, Bug fix, Opening a PR, Shipping, and `poteto-help`, Orca-native skill authoring and `/deslop` instructions, and blocking checks when required independent verification is missing.
- **`pstack-autopilot` (Early Preview, experimental)**: bundled in the package for early testing (`SKILL.md` and companion `decisions.md` in `tree/skills/pstack-autopilot/`). Shares role routing and single cross-vendor blind review across manual sessions and project Bots, and introduces an experimental "No Blind Box" decision workflow (product-angle triage with `>70%` reversible defaults and 4-layer audit trail via `orca bot item comment`, checkpoint rollups, non-blocking previews, and `orca bot item link`, 3-tier decision artifacts, and dual-track `ORCA_CHAT_SCRATCH_DIR` + `::orca-visual` / `Needs you --file` delivery).

### Fixed
- Kept panel status errors retryable and bound copy receipts to the exact copied command.
- Opened the Visual Guide section matching the tab selected during a Quick Start search.
- Checked install and cleanup paths from home ancestors and folded case during cleanup on case-insensitive filesystems.
- Kept the first copy button reachable on narrow touch screens and drew the guide diagram "Log a row" step in the neutral color.

## [0.7.1] - 2026-12-26

### Added
- Sparse 5-role routing overrides (`code`, `judgment`, `swarm`, `reviewers`, `judge`) in `~/.config/pstack-orca/config.json` with optional per-seat `model` and `effort` (`effort` requires `model`), defaulting to `{}` (Orca **Settings > Agents** defaults).
- Fail-closed migration from legacy 3-field (`worker`, `reviewers`, `judge`) configs and CLI flags, plus `routingError` reporting that preserves manually corrupted `routing` across `sync` and `remove`.
- Model-aware ordered cross-vendor `judge` resolution, same-CLI multi-model `reviewers`, single-retry fallback cleanup (`worker-stop`/`worker-release` without `--retry-of`), and receipt verification (`launch.effective` / `worker-show`) in `scripts/routing.mjs` and `adapter/orca.md`.
- Symlink/junction refusal (`lstatSync`), case-insensitive path identity checks, dual legacy directory detection (`~/.parkth1026-pstack-orca`, `~/.pstack-orca`), and explicit `cleanup-legacy --confirm`.
- Ten panel handlers in `main.mjs` (`status`, `agent-models`, `sync`, `remove`, `save-routing`, `cleanup-legacy`, `prompts`, `targets`, `dispatch`, `open-guide`), including async `agent-models` with normalized `efforts` arrays, async `agent installed` probing, updated `parkth1026-pstack.status` output, `parkth1026-pstack.guide` / `parkth1026-pstack.prompts` commands (`Mod+Alt+P`), and status bar version reporting via `statusBar.update`.
- Built-in offline **pstack Visual Guide** (`guide/index.html`, generated via `scripts/build-guide.mjs` and served over an authenticated `127.0.0.1` loopback server in `scripts/guide-server.mjs` inside Orca's built-in browser tab) featuring the 4-stage hands-off autonomy ladder, interactive readiness gate, poteto's 6 upstream illustrations, 3 theme-aware offline SVG flowcharts, searchable 22 playbooks / 35 skills / 24 principles, and all 10 upstream chapters (#23).
- Right-sidebar **pstack prompts** editable prompt workbench (`ui/prompts-panel.tsx`, backed by `scripts/prompts.mjs` and `~/.config/pstack-orca/prompts.json`) with live `<placeholder>` forms, custom/override CRUD, active terminal input fill (`terminal.sendText` with `enter: false`), Orca Chat send, agent launch, and UTF-8 clipboard copy (#23).
- Bilingual (Chinese / English) single-page three-step onboarding panel in `ui/panel.tsx` (`1. Install` -> `2. Role Overrides` -> `3. Quick Start`) with local CLI detection, one-click batch sync for detected first-class hosts, passthrough CLI visibility, upstream English group/role names (`Single roles`, `Panel roles`, `arena cross-judge pool`), interactive `large`/`medium`/`small` upstream preset previews, single-role primary + backup (`Seat | Seat[]`) fallback editing, immediate serialized saves, and a detailed Quick Start prompt/recipe guide (#22).
- Local on-demand `scripts/sync-upstream.mjs` with fail-closed `UPSTREAM_ANCHORS` (including a preset review reminder), role, and adapter coverage gates in `scripts/build-tree.mjs`, plus the project-local `.agents/skills/sync-upstream-pstack/SKILL.md` workflow.
- Unified verification entry point `scripts/verify.mjs` (unit tests, pinned `build-tree --check`, changelog policy, Orca plugin checks, isolated CLI E2E, and user `config.json` SHA-256 immutability guard) and structural parity tests in `test/parity.test.mjs`.

### Changed
- Replaced the stub/hash-bundle/lock installer and 7-step runtime control plane with pure Markdown direct placement and per-file SHA-256 ownership manifests in `~/.config/pstack-orca/config.json`.
- Narrowed first-class install hosts to Claude Code, Codex, and Antigravity CLI, sharing `~/.agents/skills/` across Codex and Antigravity with reference-counted single-host removal.
- Replaced `models.mjs` with a compact `adapter/orca.md` (`<= 120` lines), bundled upstream `docs/guide/*.md` into `poteto-help/references/guide/`, adapted `setup-pstack/SKILL.md` for Orca, injected `../poteto-mode/orca.md` pointers into Cursor-dependent skills, and stripped Cursor-only `model:` / `is_background:` fields from rendered roles.
- Replaced GitHub Actions auto-sync with the local fail-closed `scripts/sync-upstream.mjs` workflow.

### Fixed
- `sync`, `remove`, and `save-routing` work when `XDG_CONFIG_HOME` lies outside home. Previously `sync` wrote the skills and then failed without recording ownership. Run `sync` again with the same plugin version to record those files.
- `sync` and `remove` check that `config.json` is writable before they change any skill file.
- Opening the Visual Guide again switches an already open tab to the requested language.
- `build-tree.mjs --check` lists stale `guide/generated/` files instead of crashing.

## [0.7.0] - 2026-12-16

### Changed
- Open **pstack setup** to choose agents, review the destination paths and confirm changes. Activation, preview, cancellation and status no longer enroll agents. After a plugin update, confirm the refresh in this panel.
- Fresh Claude Code installations use a [private profile](./docs/reference.md#claude-code-and-grok). Existing global entries stay in place until you clear **Use global Claude Code profile** and confirm. Launch Claude with the displayed `CLAUDE_CONFIG_DIR`. See the [discovery results](./docs/host-isolation.md) for Grok and Claude Code.

### Fixed
- A delayed cleanup can no longer release another installer's lock. Installation, removal and model configuration writes share the lock. A competing writer may need to retry.
- Interrupted operations retain a recovery journal. Retry the original command or run **pstack: Recover an interrupted installation**. If a file changed, review the reported path before retrying. Older unowned files require manual inspection.

## [0.6.0] - 2026-12-15

### Added
- [Orca agent compatibility](./docs/orca-agents.md) covers 47 IDs in Orca 1.4.310. Five profiles receive native skills and roles. Another 42 can use a verified file entry inside Orca. Portable agents need file access, Node.js and the Orca CLI.
- The status view shows the portable entry path for each registered agent. Profiles can share one file. Removing one registration keeps the file while other agents still need it.
- The [English](./README.md) and [Chinese](./README.zh-CN.md) guides include a [runnable notification example](./examples/notification-retry/), a review diagram and troubleshooting steps.

### Changed
- ZCode can now run workers using its default model. Seven agents support explicit model selection when the live catalog accepts the model. The other 40 use their configured defaults and cannot judge Arena.
- After updating, open a new chat and check **pstack** in the status bar. Registration checks verify files. Actual execution depends on the installed agents, permissions and model availability.

## [0.5.1] - 2026-12-15

### Fixed
- **Upstream project-directory & ledger alignment (#9)**: Eliminated private `.pstack-orca/` project directories so project artifacts interoperate directly with official Grok/Cursor `pstack`:
  - Project verification and workflow skills (`create-verification-skill`, `create-formal-verification-skill`, `automate-me`, `authoring-a-skill`) now write canonical files to `<repo>/.agents/skills/<name>/SKILL.md` with a plain-file delegating stub at `<repo>/.claude/skills/<name>/SKILL.md` across all hosts, including standalone `claude-native`. Maintenance and lookup skills deduplicate the stub against its canonical `.agents/skills/` target and locate existing skills across `.agents/skills/`, `.claude/skills/`, and `.cursor/skills/`.
  - `/show-me-your-work`, `pause-safely`, and `autopilot-full` restore upstream `decisions.tsv` and `.audit/` paths at the project root instead of `.pstack-orca/runs/<host>/<release>/`.
  - `/recall`, `/reflect`, `/automate-me`, and `session-pickup` allow reading verified current-workspace transcripts (`orca orchestration worker-read`, current-worktree `orca worktree ps` / `orca agent read` excluding `grok`/`cursor`, and `cwd`-verified `~/.claude/projects/<slug>/*.jsonl` in `claude-native`) while keeping cross-project session stores off-limits.
  - `/setup-pstack` checks `.agents/skills/`, `.claude/skills/`, and `.cursor/skills/` once after saving/checking settings and mentions `/create-verification-skill` when absent.
  - `adapter/isolation.mjs` `outputRestricted` and `isWorkspaceAgentPath` compiler guards reject `.pstack-orca/` and non-skill agent paths in `tree/`.
- **Cross-platform CI & macOS OS mount symlink compatibility**:
  - Allowed trusted OS root mount symlink ancestors (`/var`, `/tmp`, `/etc`, `TMPDIR`, and `dirname(homedir())`) in `runtime/integrity.mjs`, `runtime/check.mjs`, `runtime/models.mjs`, `scripts/legacy-audit.mjs`, and `scripts/migrate-legacy.mjs` while preserving strict symlink/junction rejection at and inside `home`.
  - Set `fetch-depth: 0` in `.github/workflows/ci.yml` so historical baseline objects required by `test/migration.test.mjs` are available in GitHub Actions pull-request runs.

## [0.5.0] - 2026-12-15

### Added
- **Host-default passthrough routing**: Bare host entries (`codex`, `claude`, `antigravity`, `omp`) and aliases (`auto`, `inherit-parent`, `peer-1`, `peer-2`) now return `{ agent, model: null, effort: null }` so Orca applies the defaults configured in **Settings → Agents** (or each agent's CLI config). Native support for OMP catalogs with zero `isDefault: true` models.
- **Complementary triad review (`peer-1`, `peer-2`)**: `interrogate reviewers` defaults to `peer-1, peer-2`, dynamically selecting the remaining two hosts from `{codex, claude, antigravity}` outside the active coding host.
- **`inherit-parent` single-seat defaults**: All 6 single-seat roles (`feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose`, `swarm workers`) default to `inherit-parent`, with deterministic fallback to the first healthy execution host when invoked from `zcode`.
- **Cross-platform CI**: Added `.github/workflows/ci.yml` testing Ubuntu, macOS, and Windows across Node 22/24.
- **Bilingual documentation**: Added English primary `README.md`, Simplified Chinese mirror `README.zh-CN.md`, and `CHANGELOG.md`.

### Changed
- **Strict cross-vendor judge pool**: `arena cross-judge pool` requires explicit, known-vendor model IDs (expanding `vendor()` to recognize Claude short aliases `opus`/`sonnet`/`haiku`/`fable` and Zhipu `glm-*` / Moonshot / Qwen / MiniMax). Legacy 0.4.0 bare-host judges are isolated on read (`needs-attention` in `/setup-pstack`) without blocking other roles.
- **Shared official rule fixes**: Supported `arena cross-judge pool: disabled` in `@cursor` / `@claude` linked rules and preserved explicit budget changes during shared-rule repair.
- **Repository hygiene**: Removed 7.2 MB of internal `docs/research/` archives and personal path hints from `main` HEAD so `orca plugin install` stays lightweight and clean.
- Updated `orca-plugin.json` display name to `pstack for Orca` and version to `0.5.0`.

## [0.4.0] - 2026-12-14

### Changed
- **Standard Claude Code directories**: Moved Claude Code managed skills and roles back to `~/.claude/skills` and `~/.claude/agents` with unprefixed commands (`/poteto-mode`, `/setup-pstack`, `/poteto-help`).
- **Auto-sync on plugin activation**: `main.mjs` automatically installs/updates detected ready hosts when the plugin activates while respecting explicit uninstalls.
- Automatic cleanup of legacy `0.3.2` `~/.parkth1026-pstack-orca/claude-plugin` directories and `~/.claude/settings.json` marketplace entries on upgrade.

## [0.3.2] - 2026-12-14

### Added
- Resilient first-time setup when one host's model catalog is offline (`model_catalog_unavailable`), skipping only the unavailable host while preserving strict route validation.
- Per-seat `needs-attention` diagnostics with verified alternatives when a saved host goes offline.

## [0.3.1] - 2026-12-13

### Changed
- Retired `pstack-tdd`, `pstack-teach`, and `pstack-unslop` aliases in favor of official upstream names (`tdd`, `teach`, `unslop`), skipping user-owned same-name skills without blocking install.

## [0.2.0] - 2026-12-13 (Legacy `9b74317` Migration)

Users upgrading from early pre-0.3.0 installs (`9b74317` shared-root layout) can audit and migrate safely with:

```bash
node scripts/legacy-audit.mjs
node scripts/migrate-legacy.mjs          # dry-run verification
node scripts/migrate-legacy.mjs --apply  # backup old entries and install current layout
```
