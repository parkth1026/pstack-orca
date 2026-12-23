# Changelog

## 1.0.0

- Replaced the stub/hash-bundle/lock installer and 7-step runtime control plane with pure Markdown direct placement and per-file SHA-256 ownership manifests in `~/.config/pstack-orca/config.json`.
- Narrowed first-class install hosts to Claude Code, Codex, and Antigravity CLI, sharing `~/.agents/skills/` across Codex and Antigravity with reference-counted single-host removal.
- Added symlink/junction refusal (`lstatSync`), case-insensitive path identity checks, dual legacy directory detection (`~/.parkth1026-pstack-orca`, `~/.pstack-orca`), and explicit `cleanup-legacy --confirm`.
- Replaced `models.mjs` with a compact `adapter/orca.md` (`<= 120` lines) and `scripts/routing.mjs` with 3-field routing (`worker`, `reviewers`, `judge`) plus two-step cross-vendor judge verification for `judge: "auto"`.
- Bundled upstream `docs/guide/*.md` into `poteto-help/references/guide/`, adapted `setup-pstack/SKILL.md` for Orca, injected `../poteto-mode/orca.md` pointers into Cursor-dependent skills, and stripped Cursor-only `model:` / `is_background:` fields from rendered roles.
- Simplified `main.mjs` and `ui/panel.tsx` to 5 handlers (`status`, `sync`, `remove`, `save-routing`, `cleanup-legacy`) and added status bar version reporting via `statusBar.update`.
- Replaced GitHub Actions auto-sync with on-demand local `scripts/sync-upstream.mjs`, fail-closed `UPSTREAM_ANCHORS` / role / adapter coverage gates in `scripts/build-tree.mjs`, and the project-local `.agents/skills/sync-upstream-pstack/SKILL.md` workflow.
