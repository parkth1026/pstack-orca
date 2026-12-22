# Detect and clean up legacy v0.x installs

v1 refuses to sync while legacy v0.x directories (`~/.parkth1026-pstack-orca`, `~/.pstack-orca`) or legacy skill markers (`.parkth1026-pstack-orca.json`, `.pstack-orca.json`) are present. Users inspect detected paths via `status` and explicitly delete them with `cleanup-legacy --confirm`.

## Sub-features

- `legacy-detect` scans both legacy home directories and legacy marker files across `.agents`, `.codex`, `.claude`, `.gemini/antigravity-cli`, `.gemini/config`, `.omp/agent`, and `.zcode`.
- `legacy-block-sync` aborts `sync` with `code: "legacy_detected"` and lists all offending paths without modifying files.
- `legacy-confirm-gate` rejects `cleanup-legacy` without `--confirm` using `code: "confirmation_required"`.
- `legacy-cleanup-apply` deletes detected legacy directories and marker-bearing skill folders while refusing symlinks (`symlink_refused`), unblocking v1 `sync`.

## How to get to it (user POV)

- Run `node scripts/install.mjs status --home <dir> --json` to view `legacy.detected` and `legacy.paths`.
- Run `node scripts/install.mjs cleanup-legacy --confirm --home <dir> --json` in a terminal.
- In Orca, open **pstack setup** (`pstack-setup`) when the `legacy detected` warning banner is shown and click **Clean up legacy files**.

## Driving it with CLI

Preconditions:

- Run from the repository root with Node.js >= 22.
- Create a fresh scratch home: `HOME_DIR=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create --prefix pstack-legacy- | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")`.
- Seed legacy artifacts inside `$HOME_DIR`: create `<HOME_DIR>/.parkth1026-pstack-orca/releases/old`, `<HOME_DIR>/.pstack-orca/VERSION`, and a legacy marker file `<HOME_DIR>/.claude/skills/poteto-mode/.parkth1026-pstack-orca.json`.
- An evidence folder under `.audit/verify-pstack-orca/<run-id>/`.

- **Status detects legacy paths.** Run `node scripts/install.mjs status --home "$HOME_DIR" --json > "$EVIDENCE/legacy-status.json"`. Exit code is `0`; `legacy.detected` is `true` and `legacy.paths` includes both legacy home directories and the marker path.
- **Sync is blocked and writes nothing.** Snapshot `$HOME_DIR`, run `node scripts/install.mjs sync --home "$HOME_DIR" --hosts claude --json > "$EVIDENCE/legacy-sync-blocked.json"; echo "exit=$?" > "$EVIDENCE/legacy-sync-blocked.exit"`, and snapshot again. Exit code is `1`; JSON has `ok: false`, `code: "legacy_detected"`, and `paths` listing the detected entries. Both snapshots are identical.
- **Cleanup without `--confirm` is rejected.** Run `node scripts/install.mjs cleanup-legacy --home "$HOME_DIR" --json > "$EVIDENCE/legacy-no-confirm.json"; echo "exit=$?" > "$EVIDENCE/legacy-no-confirm.exit"`. Exit code is `1`; JSON has `ok: false` and `code: "confirmation_required"`. All seeded legacy files remain intact.
- **Confirmed cleanup removes legacy targets and unblocks sync.** Run `node scripts/install.mjs cleanup-legacy --confirm --home "$HOME_DIR" --json > "$EVIDENCE/legacy-cleanup.json"`. Exit code is `0`; `ok: true`, `removedPaths` lists both legacy home dirs and `<HOME_DIR>/.claude/skills/poteto-mode`, and `skipped` is `[]`. Readback: `node scripts/install.mjs status --home "$HOME_DIR" --json` reports `legacy.detected: false`, and `node scripts/install.mjs sync --home "$HOME_DIR" --hosts claude --json` now exits `0` with `ok: true`.
- **Proof.** Keep `legacy-status.json`, `legacy-sync-blocked.json`, `legacy-no-confirm.json`, `legacy-cleanup.json`, before/after snapshots, and post-cleanup `sync` output under `$EVIDENCE`.

## Gotchas

- `cleanup-legacy --confirm` deletes the entire parent skill folder containing a legacy marker (`.parkth1026-pstack-orca.json` or `.pstack-orca.json`), not only the marker JSON file.
- Symlinked legacy directories or symlinked `skills/` segments are never followed; symlink targets are reported in `skipped` with `reason: "symlink_refused"`.
- Always verify legacy cleanup inside an isolated `--home "$HOME_DIR"` scratch directory; never seed or clean legacy paths in the real user home.
