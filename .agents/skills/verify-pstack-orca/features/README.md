# pstack-orca verification map

This directory is the maintained source for verifying the user-facing behavior of pstack-orca. Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Run from the repository root with Node.js >= 22 (`node --version`).
- Create every instance in an isolated scratch home under the OS temp directory with `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create`. Never point `--home` at the real user profile for mutations.
- The scratch home has per-agent profile directories before install: `.claude`, `.codex`, `.omp/agent`, `.zcode`, and `.gemini/antigravity-cli` with `.gemini/config/.migrated`.
- Get the installed release path from `node scripts/place.mjs status --home "$HOME_DIR" --json` (`releaseRoot`). Model commands run from `<releaseRoot>/runtime/models.mjs`, not the checkout copy.
- For legacy migration, seed a fresh empty temp directory named `pstack-cutover-*` with `legacyFixture`. The checkout must have git history containing commit `9b7431786aa1c747159beabd6094f781eff24639`.
- No server or background process is started. Every CLI call is short-lived.

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Pass `--home "$HOME_DIR"` to every `scripts/place.mjs`, `scripts/doctor.mjs`, `scripts/legacy-audit.mjs`, and `scripts/migrate-legacy.mjs` command.
- Treat every command as literal. Keep quoted role labels and flags unchanged.
- Use `--json` for `place.mjs` assertions. Parse stdout with `node -e`; do not depend on human-readable wording.
- Capture filesystem changes with `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home "$HOME_DIR" --out <file>`.
- Run `scripts/doctor.mjs --home "$HOME_DIR"` after installs and restores.
- Model commands that need Orca catalogs (`route`, `setup`) require a working `orca` CLI on `PATH`. Report them unverified when Orca is absent instead of mocking it.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final output.
- CLI proof includes the command, stdout, stderr, and exit code.
- Mutation proof includes an independent readback: doctor output, `status --json`, snapshot hashes, or a direct file read.
- Dry-run proof includes identical snapshots before and after the command.
- Record the feature ID and entry point used with every artifact under `.audit/verify-pstack-orca/<run-id>/`.
- Report an unreachable path with the attempted command and the unmet precondition.
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with node CLI` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Place pstack skills](./placement.md) covers install, dry-run, agent filter, status, conflict preservation, and uninstall.
- [Check an install with doctor](./doctor.md) covers healthy installs, uninstalled homes, stub drift, and read-only behavior.
- [Manage model routing](./models.md) covers read, write, route, and setup preview from the installed release.
- [Audit and migrate legacy installs](./legacy-migration.md) covers legacy audit, migration preview, apply, and rollback.
