# Sync and remove pstack skills

`scripts/install.mjs` syncs the pure Markdown `tree/` (64 skills) and 2 native roles directly to the three first-class hosts (`claude`, `codex`, `antigravity`), stores lightweight routing config in `<home>/.config/pstack-orca/config.json`, tracks per-file SHA-256 ownership in `<home>/.config/pstack-orca/install-state.json`, protects unmanaged/modified files and symlinks, and reference-counts shared `~/.agents/skills/` files on single-host removal.

## Sub-features

- `sync-status` reports installed hosts, file counts, routing config, and legacy detection without writing.
- `sync-hosts` writes pure Markdown skills and native roles for one or more first-class hosts (`claude`, `codex`, `antigravity`).
- `sync-protection` skips unmanaged files (`existing_unmanaged_file`), user-modified managed files (`user_modified_file`), and symlink segments (`symlink_refused`).
- `remove-shared-refcount` deletes only host-exclusive files (e.g., Codex's 59 `openai.yaml` files and 2 `.toml` roles) when removing one host that shares `~/.agents/skills/` with another installed host.
- `remove-keep-modified` preserves managed files whose on-disk SHA-256 differs from the recorded manifest (`keptModified`).

## How to get to it (user POV)

- Run `node scripts/install.mjs <status|sync|remove> [--hosts claude,codex,antigravity] [--home <dir>] [--json]` in a terminal.
- In Orca, open the **pstack setup** sidebar panel (`pstack-setup`, **Setup** view) to click **Install / Update / Remove** per host, or run `pstack: Show installed status` (`parkth1026-pstack.status`).

## Driving it with CLI

Preconditions:

- Run from the repository root with Node.js >= 22.
- Create a scratch home: `HOME_DIR=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")`.
- No `.parkth1026-pstack-orca` or `.pstack-orca` legacy directories or markers exist in `$HOME_DIR`.
- An evidence folder under `.audit/verify-pstack-orca/<run-id>/`.

- **Status before install is read-only.** Snapshot `$HOME_DIR`, run `node scripts/install.mjs status --home "$HOME_DIR" --json > "$EVIDENCE/status-empty.json"`, and snapshot again. Exit code is `0`; `ok: true`, all three `firstClassHosts` have `installed: false` and `fileCount: 0`, `legacy.detected: false`, and both snapshots match.
- **Sync all three hosts.** Run `node scripts/install.mjs sync --home "$HOME_DIR" --hosts codex,antigravity,claude --json > "$EVIDENCE/sync-all.json" 2> "$EVIDENCE/sync-all.err"; echo "exit=$?" > "$EVIDENCE/sync-all.exit"`. Exit code is `0`; `ok: true`, `synced` lists all three hosts, `skipped` is `[]`, and `writtenFiles` is `425`. Readback: `node scripts/install.mjs status --home "$HOME_DIR" --json` shows `claude` (`fileCount: 182`, `grokNotice: true`), `codex` (`fileCount: 241`), and `antigravity` (`fileCount: 182`); `<HOME_DIR>/.config/pstack-orca/config.json` exists with lightweight `version: 1` + `routing` and `<HOME_DIR>/.config/pstack-orca/install-state.json` holds `version: 1`, `pluginVersion`, and `installed`.
- **Shared `~/.agents/skills/` refcount on single-host remove.** Run `node scripts/install.mjs remove --home "$HOME_DIR" --hosts codex --json > "$EVIDENCE/remove-codex.json"`. Exit code is `0`; `deletedFiles` is `61` (59 `openai.yaml` files plus 2 `.toml` roles under `.codex/agents/`), `keptSharedFiles` is `180`, and `keptModified` is `[]`. Readback: `<HOME_DIR>/.agents/skills/poteto-mode/SKILL.md` still exists for `antigravity`, while `<HOME_DIR>/.codex/agents` no longer contains the managed roles.
- **Unmanaged and modified file protection.** In a fresh scratch home, write custom content into `<HOME_DIR>/.claude/skills/arena/SKILL.md` before syncing `claude`. Run `node scripts/install.mjs sync --home "$HOME_DIR" --hosts claude --json > "$EVIDENCE/sync-unmanaged.json"`. Exit code is `0`; `skipped` contains `{ path: ".../.claude/skills/arena/SKILL.md", reason: "existing_unmanaged_file" }` and the file content is unchanged. Next, edit a managed file (e.g., append a line to `<HOME_DIR>/.claude/skills/poteto-mode/SKILL.md`), re-run `sync`, and confirm `skipped` reports `reason: "user_modified_file"`; then run `remove --hosts claude --json` and confirm `keptModified` includes that path and its edited bytes remain on disk.
- **Symlink refusal.** Point a destination path or parent directory to a symlink inside a scratch home, run `sync`, and confirm `skipped` reports `reason: "symlink_refused"` without following the symlink. Run `node --test test/install.test.mjs` to cover symlink and case-alias edge cases deterministically.
- **Proof.** Keep `status-empty.json`, `sync-all.json`, `remove-codex.json`, `sync-unmanaged.json`, exit codes, and before/after snapshots under `$EVIDENCE`.

## Gotchas

- Always pass `--home "$HOME_DIR"`; omitting `--home` writes to the real user profile (`~/.agents/skills/`, `~/.claude/`, `~/.codex/`, `~/.gemini/config/`, `~/.config/pstack-orca/config.json`, `~/.config/pstack-orca/install-state.json`).
- `sync` and `remove` require `--hosts` with a non-empty subset of `claude,codex,antigravity`; omitting `--hosts` or naming another host exits `1` with `code: "invalid_hosts"`.
- Removing a host that is not installed exits `1` with `code: "not_installed"`.
- `sync` exits `0` even when unmanaged, modified, or symlinked files are skipped; inspect the JSON `skipped` array rather than relying only on the exit code.
- If a legacy directory or marker exists in `$HOME_DIR`, `sync` exits `1` with `code: "legacy_detected"`; see [legacy cleanup](./legacy-cleanup.md).
