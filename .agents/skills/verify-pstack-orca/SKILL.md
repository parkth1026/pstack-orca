---
name: verify-pstack-orca
description: Verify pstack-orca v1 CLI and Orca plugin behavior in this repo. Use when validating sync/remove, shared skill refcounts, CLI routing, legacy cleanup, or Orca plugin/UI checks with isolated scratch homes and captured evidence.
---

# Verify pstack-orca

Verify the CLI in `scripts/install.mjs` and the only sidebar panel, **pstack setup**. The worker in `main.mjs` exposes seven handlers (`status`, `agent-models`, `sync`, `remove`, `save-routing`, `cleanup-legacy`, and `open-guide`), the commands `parkth1026-pstack.status` and `parkth1026-pstack.guide`, and the `parkth1026-pstack` status bar item. The manifest requests no additional capabilities. Test the panel in `ui/panel.html` with `panel-browser.mjs`, which covers Quick Start, copying, Setup and layout in the Chromium headless shell with a fake worker. Check both catalogs against `tree/skills/*/SKILL.md` with `node --test test/build-sync.test.mjs`. A live Orca window is still a manual check.

## Launch

No dependency install. After editing the panel sources in `ui/`, run `node scripts/build-panel.mjs`. Requirements: Node.js >= 22 (`node --version`), the repository root as the working directory, and `orca` on `PATH` for plugin/catalog checks.

The CLI needs no resident server. The browser checks compare the standalone static file with the identical page on read-only loopback, including all 11 bilingual chapters and 25 copy templates. Launch means creating an isolated scratch home, syncing the current checkout into it, and running each short-lived CLI command with `--home "$HOME_DIR"`.

1. Create the scratch home:

   ```bash
   HOME_DIR=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")
   ```

   The helper creates a `pstack-verify-*` folder under the OS temp directory with profiles for the three v1 first-class hosts (`claude`, `codex`, `antigravity`). Use `--agents claude,codex` to limit profiles. Use `--empty --prefix pstack-legacy-` to create an empty temp directory for legacy cleanup fixtures.
2. Sync the checkout into the scratch home:

   ```bash
   node scripts/install.mjs sync --home "$HOME_DIR" --hosts codex,antigravity,claude --json
   ```

   The home is usable when the command exits `0`, returns `"ok": true`, `"skipped": []`, and `"writtenFiles": 425`, `<HOME_DIR>/.config/pstack-orca/config.json` exists with lightweight `"version": 1` + `"routing"` (no `"installed"`), and `<HOME_DIR>/.config/pstack-orca/install-state.json` exists with `"version": 1`, `"pluginVersion"`, and `"installed"`.
3. Teardown: run the Cleanup command when done. Nothing stays resident between commands.

`HOME_DIR` and every path printed by Node are native OS paths. Do not pass Git Bash `/tmp/...` paths to `node` commands; native `node.exe` can resolve them against the current drive root.

## Health Check

After sync, run these read-only checks from the repository root:

```bash
node scripts/install.mjs status --home "$HOME_DIR" --json
node --test test/*.test.mjs
```

The scratch home is healthy when `status --json` exits `0` with `ok: true`, `legacy.detected: false`, and each synced host reports `installed: true` with expected file counts (`claude`: 182, `codex`: 241, `antigravity`: 182). On a fresh uninstalled scratch home, `status --json` exits `0` with all three hosts reporting `installed: false` and `fileCount: 0`.

Run the browser checks when `playwright-core` and its Chromium headless shell are available:

```bash
node .agents/skills/verify-pstack-orca/scripts/panel-browser.mjs
node .agents/skills/verify-pstack-orca/scripts/guide-browser.mjs
```

When `orca` is available, also run the repo plugin checks from `CONTRIBUTING.md`:

```bash
orca plugin validate . --json
orca plugin inspect . --json
orca plugin check . --json
orca plugin test . --json
orca plugin release-entry . --json
```

## Drive

Harness: `scripts/install.mjs` run from the repository root with explicit `--home "$HOME_DIR"`, `node --test test/*.test.mjs`, and `orca plugin ...`.

Driving conventions:

- Pass `--home "$HOME_DIR"` to every `scripts/install.mjs` command. Omitting it targets the real user profile (`~/.agents/skills/`, `~/.claude/`, `~/.codex/`, `~/.gemini/config/`, `~/.config/pstack-orca/config.json`, `~/.config/pstack-orca/install-state.json`) and corrupts the user's setup.
- Use `--json` for assertions and parse with `node -e`. Inspect both exit code and JSON fields (`ok`, `code`, `skipped`, `keptSharedFiles`, `keptModified`, `legacy`). Note that `sync` exits `0` even when unmanaged, modified, or symlinked files are recorded in `skipped`.
- Feature recipes live in `features/`: [sync and remove](./features/sync-remove.md), [CLI routing](./features/routing.md), [legacy cleanup](./features/legacy-cleanup.md), [plugin and UI](./features/plugin-ui.md).

## Evidence

Store proof under `.audit/verify-pstack-orca/<run-id>/` at the repository root. `.audit/` is gitignored. Never put proof inside the scratch home: cleanup deletes it.

Example capture:

```bash
EVIDENCE=".audit/verify-pstack-orca/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$EVIDENCE"
node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home "$HOME_DIR" --out "$EVIDENCE/before.json" > /dev/null
node scripts/install.mjs sync --home "$HOME_DIR" --hosts codex,antigravity,claude --json > "$EVIDENCE/sync.json" 2> "$EVIDENCE/sync.err"
echo "exit=$?" > "$EVIDENCE/sync.exit"
node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home "$HOME_DIR" --out "$EVIDENCE/after.json" > /dev/null
```

Each proof records:

- The exact command, exit code, stdout, and stderr.
- The resulting filesystem state, not only JSON: use the `snapshot` helper before and after a step. A read-only or blocked-sync proof must show identical `before.json` and `after.json`.
- Side effects: installed file counts per host, shared `~/.agents/skills/` refcount behavior, `<home>/.config/pstack-orca/config.json` and `install-state.json`, preserved unmanaged/modified files, and legacy path cleanup.

Proof standards:

- Exercise real user paths through the CLI entry points in the feature files (`scripts/install.mjs`, `node --test test/*.test.mjs`, `orca plugin ...`).
- Capture the action and the resulting state: command output plus an independent readback (`status --json`, snapshot, or direct file read).
- Treat the Orca CLI as an external boundary. When `orca` is unavailable, report `orca plugin ...` and live `orca agent models` checks unverified rather than faking output.
- Report an unreachable path with the attempted command and the unmet precondition. Do not mark a skipped entry point verified through another path.

## Cleanup

```bash
node .agents/skills/verify-pstack-orca/scripts/scratch.mjs cleanup --home "$HOME_DIR"
```

The helper deletes only a directory directly under the OS temp directory whose basename starts with `pstack-verify-` or `pstack-legacy-`; it refuses any other path. The CLI commands are short-lived, so no process needs killing. Remove is not required before cleanup. Proof artifacts under `.audit/verify-pstack-orca/` survive cleanup; confirm they still exist after it runs.

## Helpers

`scripts/scratch.mjs` runs with `node` and has no dependencies:

- `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create [--agents <list>] [--empty] [--prefix <prefix>]` creates an isolated scratch home and prints JSON `{home, agents, empty}`. Default profiles: `claude`, `codex`, `antigravity`. `--empty --prefix pstack-legacy-` creates an empty temp directory for legacy cleanup fixtures.
- `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home <dir> [--out <file>]` writes a deterministic JSON listing of paths, sizes, and SHA-256 hashes for before/after comparison.
- `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs cleanup --home <dir>` removes a scratch home and prints `{removed: <dir>}` or `{removed: null}`.
