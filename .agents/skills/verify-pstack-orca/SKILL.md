---
name: verify-pstack-orca
description: Verify pstack-orca CLI and Orca plugin behavior in this repo. Use when validating skill placement, install/uninstall, doctor checks, model routing, or legacy migration with isolated scratch homes and captured evidence.
---

# Verify pstack-orca

This skill proves the user-facing behavior of the pstack-orca tooling. The primary surface is the Node CLI: `scripts/place.mjs`, `scripts/doctor.mjs`, the installed `runtime/models.mjs`, `scripts/legacy-audit.mjs`, and `scripts/migrate-legacy.mjs`. The Orca plugin in `main.mjs` registers `install`, `status`, and `uninstall` handlers that call the same `skill-placement.mjs` actions under command IDs `parkth1026-pstack.install`, `parkth1026-pstack.status`, and `parkth1026-pstack.uninstall`; drive those Orca commands only inside Orca and never report them verified through the CLI.

## Launch

No build step and no dependency install. Requirements: Node.js >= 22 (`node --version`) and the repository root as the working directory.

There is no long-running server. Launch means creating an isolated scratch home, installing the current checkout into it, and running each short-lived CLI command with `--home "$HOME_DIR"`.

1. Create the scratch home:

   ```bash
   HOME_DIR=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")
   ```

   The helper creates a `pstack-verify-*` folder under the OS temp directory with profiles for all five agents and the Antigravity `.gemini/config/.migrated` marker. Use `--agents claude,omp` to limit profiles. Use `--empty --prefix pstack-cutover-` to create an empty temp directory for legacy migration seeding.
2. Install the checkout into the scratch home:

   ```bash
   node scripts/place.mjs install --home "$HOME_DIR" --json
   ```

   The home is usable when the command exits 0, every registered agent reports `"status": "ok"` and `"placed": 61`, and `releaseRoot` names an existing folder `<HOME_DIR>/.parkth1026-pstack-orca/releases/<sha>`. `node scripts/place.mjs install --home "$HOME_DIR" --dry-run --json` previews the same plan without writing.
3. Teardown: run the Cleanup command when done. Nothing stays resident between commands.

`HOME_DIR`, `RELEASE_ROOT`, and every path printed by Node are native OS paths. Do not pass Git Bash `/tmp/...` paths to `node` commands; native `node.exe` can resolve them against the current drive root.

## Doctor

After install, run this read-only check from the repository root:

```bash
node scripts/doctor.mjs --home "$HOME_DIR"
```

The instance is worth driving when the command exits 0, prints `pstack home: ... (pstack 0.15.51)`, and every registered agent line reads `61 stubs, 0 broken, 0 stale, 0 outdated, 2/2 native roles`. The line `Host loading, execution and delegation were not checked.` is normal: doctor validates installed files against this checkout, not live host execution or model catalogs.

On a fresh uninstalled scratch home doctor exits 1 with `No active private installation.`. That is expected before launch. When a check fails after install, read the first issue lines: `missing or modified inventory:` and `SKILL.md differs from what the installer writes` mean a managed stub drifted. Doctor also exits 1 when an install lock is present or the installed Orca adapter differs from this checkout.

## Drive

Harness: the repository's own Node CLI commands, run from the repository root with explicit `--home "$HOME_DIR"`. No browser, PTY, or HTTP harness exists or is needed.

Driving conventions:

- Pass `--home "$HOME_DIR"` to every mutating command. Omitting it targets the real user profile (`~/.claude`, `~/.codex`, `~/.omp/agent`, `~/.zcode`, `~/.gemini`) and corrupts the user's setup.
- Use `--json` for assertions and parse with `node -e`. Exit code is a signal, but `scripts/place.mjs` also exits 1 when user-owned skills are preserved, not only on errors; inspect the JSON `skipped` and `conflicts` fields.
- Model commands run only from the installed release:

  ```bash
  RELEASE_ROOT=$(node scripts/place.mjs status --home "$HOME_DIR" --json | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).releaseRoot)")
  node "$RELEASE_ROOT/runtime/models.mjs" read
  ```

  The repository copy `runtime/models.mjs` rejects with `Unsafe runtime path`.
- Feature recipes live in `features/`: [placement](./features/placement.md), [doctor](./features/doctor.md), [model routing](./features/models.md), [legacy migration](./features/legacy-migration.md).

## Evidence

Store proof under `.audit/verify-pstack-orca/<run-id>/` at the repository root. `.audit/` is gitignored. Never put proof inside the scratch home: cleanup deletes it.

Example capture:

```bash
EVIDENCE=".audit/verify-pstack-orca/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$EVIDENCE"
node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home "$HOME_DIR" --out "$EVIDENCE/before.json" > /dev/null
node scripts/place.mjs install --home "$HOME_DIR" --json > "$EVIDENCE/install.json" 2> "$EVIDENCE/install.err"
echo "exit=$?" > "$EVIDENCE/install.exit"
node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home "$HOME_DIR" --out "$EVIDENCE/after.json" > /dev/null
```

Each proof records:

- The exact command, exit code, stdout, and stderr.
- The resulting filesystem state, not only JSON: use the `snapshot` helper before and after a step. A dry-run proof must show identical `before.json` and `after.json`.
- Side effects: installed skill count per agent, native role files, `.parkth1026-pstack-orca/.hosts.json`, release `VERSION`, preserved user-owned files, and model config contents.

Proof standards:

- Exercise real user paths through the CLI entry points in the feature files. Do not call internal installer functions to bypass install or validation; the only exception is `legacyFixture`, which seeds a precondition fixture.
- Capture the action and the resulting state: command output plus an independent readback (`status --json`, doctor, snapshot, or file contents).
- Treat the Orca CLI as an external boundary. `runtime/models.mjs route` and `setup` query `orca`; run the real CLI when available. If Orca is unavailable, report those entries unverified rather than faking catalogs.
- Report an unreachable path with the attempted command and the unmet precondition. Do not mark a skipped entry point verified through another path.

## Cleanup

```bash
node .agents/skills/verify-pstack-orca/scripts/scratch.mjs cleanup --home "$HOME_DIR"
```

The helper deletes only a directory directly under the OS temp directory whose basename starts with `pstack-verify-` or `pstack-cutover-`; it refuses any other path. The CLI commands are short-lived, so no process needs killing. Uninstall is not required before cleanup. Proof artifacts under `.audit/verify-pstack-orca/` survive cleanup; confirm they still exist after it runs.

## Helpers

`scripts/scratch.mjs` runs with `node` and has no dependencies:

- `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create [--agents <list>] [--empty] [--prefix <prefix>]` creates an isolated scratch home and prints JSON `{home, agents, empty}`. Default profiles: all five agents. `--empty --prefix pstack-cutover-` creates an empty temp directory for legacy fixture seeding.
- `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home <dir> [--out <file>]` writes a deterministic JSON listing of paths, sizes, and SHA-256 hashes for before/after comparison.
- `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs cleanup --home <dir>` removes a scratch home and prints `{removed: <dir>}` or `{removed: null}`.
