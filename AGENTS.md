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
- `scripts/config-store.mjs` locates, reads, and writes the JSON files in the user's pstack-orca config directory (`XDG_CONFIG_HOME`, symlink policy, error codes). `install.mjs` and `prompts.mjs` keep their own schemas. `scripts/user-files.mjs` holds the atomic write that skill placement also uses.
- `scripts/prompts.mjs` persists user-editable prompt templates (overrides, custom prompts, pins, placeholder parsing) in `~/.config/pstack-orca/prompts.json`.
- `scripts/build-guide.mjs` renders `guide/template.html`, upstream content, and the Chinese chapters in `guide/chapters-zh/` into one committed file, `guide/index.html` (4-stage hands-off autonomy ladder, 3 inline SVG flowcharts, prompt workbench, searchable catalog, overview and 10 chapters in full Chinese and English). Edit the template or the translations, never the output. The build fails when a translation is missing, drops a block, command, code token, or link, or when `source-hashes.json` no longer matches the upstream chapter. The file works offline from disk; `scripts/guide-server.mjs` serves it to Orca and fills its single host config slot.
- `main.mjs`, `ui/panel.tsx`, and `ui/prompts-panel.tsx` expose 10 handlers (`status`, `agent-models`, `sync`, `remove`, `save-routing`, `cleanup-legacy`, `prompts`, `targets`, `dispatch`, `open-guide`), render the `pstack setup` and `pstack prompts` sidebar panels, open the Visual Guide in Orca's built-in browser, and update the Orca status bar.
