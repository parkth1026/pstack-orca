# pstack-orca verification map

This directory is the maintained source for verifying the user-facing behavior of pstack-orca (v1). Read this index before driving the tooling, then use the matching feature file as the recipe.

## Baseline preconditions

- Run from the repository root with Node.js >= 22 (`node --version`).
- Create every instance in an isolated scratch home under the OS temp directory with `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create`. Never point `--home` at the real user profile for mutations.
- The scratch home contains profile directories for the three v1 first-class hosts: `.claude`, `.codex`, and `.gemini/config`.
- For Orca plugin validation (`orca plugin ...`) and live agent/model catalog checks, `orca` (or `$ORCA_CLI_COMMAND`) must be on `PATH`.
- No server or background process is started. Every CLI call is short-lived.

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Pass `--home "$HOME_DIR"` to every `scripts/install.mjs` command (`status`, `sync`, `remove`, `save-routing`, `cleanup-legacy`).
- Use `--json` for `scripts/install.mjs` assertions and parse stdout with `node -e`; do not depend on human-readable wording.
- Capture filesystem changes with `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home "$HOME_DIR" --out <file>`.
- Run `node --test test/*.test.mjs` to cover unit and edge-case assertions (symlink refusal, case aliases, two-step cross-vendor judge, plugin worker).
- Commands that require `orca` (`orca plugin ...`, `orca agent models ...`) must be reported unverified when `orca` is absent rather than mocked.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final output.
- CLI proof includes the command, stdout, stderr, and exit code.
- Mutation proof includes an independent readback: `status --json`, snapshot hashes, or a direct file read of `<home>/.config/pstack-orca/config.json`.
- Read-only and blocked-action proofs include identical snapshots before and after the command.
- Record the feature ID and entry point used with every artifact under `.audit/verify-pstack-orca/<run-id>/`.
- Report an unreachable path with the attempted command and the unmet precondition.
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with CLI` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Sync and remove pstack skills](./sync-remove.md) covers `install.mjs status|sync|remove`, shared `~/.agents/skills/` refcount, and unmanaged/modified/symlink protection.
- [Configure sparse 5-role routing and cross-vendor judge](./routing.md) covers `install.mjs save-routing`, sparse 5-role `scripts/routing.mjs` validation, and model-aware ordered cross-vendor judge resolution.
- [Detect and clean up legacy v0.x installs](./legacy-cleanup.md) covers dual legacy directories and markers blocking sync, and `cleanup-legacy --confirm`.
- [Validate Orca plugin manifest, worker, and UI panel](./plugin-ui.md) covers `orca plugin validate|check|test|release-entry`, `test/plugin-worker.test.mjs` and the panel and guide browser checks.
