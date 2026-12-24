## Agent skills

### Issue tracker

GitHub Issues (`parkth1026/pstack-orca`, via `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

See `docs/agents/domain.md` and [ADR-0001](./docs/adr/0001-orca-agent-cli.md).

## Architecture (v1)

- `scripts/build-tree.mjs` generates the pure Markdown `tree/` (61 skills, zero legacy control-plane scripts).
- `adapter/orca.md` maps Cursor-only tools, paths, sparse 5-role routing overrides, fallbacks, and model-aware cross-vendor judge checks to Orca CLI.
- `scripts/routing.mjs` holds sparse 5-role routing validation (`code`, `judgment`, `swarm` with `Seat | Seat[]` ordered primary + backup fallback, plus `reviewers` and `judge`), fail-closed legacy 3-field migration, and model-aware ordered cross-vendor judge resolution.
- `scripts/install.mjs` syncs `tree/` and native roles directly to `~/.agents/skills/`, `~/.claude/{skills,agents}/`, `~/.codex/agents/`, and `~/.gemini/config/agents/` with per-file SHA-256 ownership tracked in `~/.config/pstack-orca/config.json`.
- `main.mjs` and `ui/panel.tsx` expose 6 handlers (`status`, `agent-models`, `sync`, `remove`, `save-routing`, `cleanup-legacy`), render the bilingual single-page three-step panel (`1. Install` -> `2. Role Overrides` -> `3. Quick Start`) with upstream `large`/`medium`/`small` presets and passthrough CLI visibility, and update the Orca status bar.
