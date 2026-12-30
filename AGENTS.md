## Agent skills

### Issue tracker

GitHub Issues (`parkth1026/pstack-orca`, via `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

See `docs/agents/domain.md` and [ADR-0001](./docs/adr/0001-orca-agent-cli.md).

## Architecture (v1)

- `scripts/build-tree.mjs` merges upstream and `local-skills/` into the pure Markdown `tree/` (64 skills, zero legacy control-plane scripts).
- `adapter/orca.md` maps Cursor-only tools, paths, sparse 5-role routing overrides, fallbacks, and model-aware cross-vendor judge checks to Orca CLI.
- `scripts/routing.mjs` holds sparse 5-role routing validation (`code`, `judgment`, `swarm` with `Seat | Seat[]` ordered primary + backup fallback, `reviewers` with per-slot `(Seat | Seat[])[]` fallback chains, and ordered `judge` `Seat[]`), fail-closed legacy 3-field migration, per-slot reviewer resolution, and model-aware ordered cross-vendor judge resolution.
- `scripts/install.mjs` syncs `tree/` and native roles directly to `~/.agents/skills/`, `~/.claude/{skills,agents}/`, `~/.codex/agents/`, and `~/.gemini/config/agents/`, storing lightweight routing overrides in `~/.config/pstack-orca/config.json` and per-file SHA-256 ownership manifests in `~/.config/pstack-orca/install-state.json` (with automatic lossless migration from legacy monolithic `config.json`).
- `scripts/config-store.mjs` locates and protects `config.json` and `install-state.json` (including `XDG_CONFIG_HOME` and symlink handling). `scripts/install.mjs` owns their schemas. `scripts/user-files.mjs` also handles atomic writes for skill placement.
- `scripts/build-guide.mjs` embeds the 25 built-in templates from `scripts/prompts.mjs`, upstream content and `guide/chapters-zh/` into `guide/template.html`. Commit the generated `guide/index.html`. Edit only the sources. The translation checks cover source hashes, block structure, commands, example lines, paths, inline code and links.
- The Visual Guide is a single static file with a searchable catalog, bilingual overview and ten chapters, three inline SVG flowcharts and a fill-and-copy workbench. `scripts/guide-server.mjs` serves the identical file to Orca over read-only loopback. Keep browser code independent of Orca and free of API requests.
- `scripts/build-panel.mjs` inlines `ui/panel.mjs` and its local modules into `ui/template.html` and writes `ui/panel.html`, one file without external requests. Commit the generated file. Edit only the sources. `test/panel-fixture.mjs` opens it in the Chromium headless shell with Orca's two content security policies and a fake worker for the browser suite and the store images.
- `main.mjs` and `ui/panel.html` provide one `pstack setup` panel with seven handlers (`status`, `agent-models`, `sync`, `remove`, `save-routing`, `cleanup-legacy`, and `open-guide`). The panel lands on Quick Start when a host is installed and nothing needs attention, otherwise on Setup. Quick Start searches `ui/catalog.mjs`, copies commands through the worker and opens or reuses the Visual Guide tab. The manifest declares no additional capabilities.
