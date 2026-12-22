# Audit and migrate legacy installs

Legacy migration inspects an old pstack install, verifies it matches the historical 9b74317 layout, backs it up, installs the current release, and can roll back to the original layout.

## Sub-features

- `legacy-audit` reports a read-only inventory of legacy markers, manifests, roles, model files, Orca registrations, and blockers.
- `migration-preview` verifies a legacy home against the historical fixture and reports counts and backup path without changing files.
- `migration-apply` moves legacy entries into a backup folder, installs the current release, writes a receipt, and runs doctor.
- `migration-rollback` removes the current install and restores the backed-up legacy entries when managed files are untouched.

## How to get to it (user POV)

- Run `node scripts/legacy-audit.mjs --home <dir> [--json]` in a terminal.
- Run `node scripts/migrate-legacy.mjs --home <dir>` (preview), `--apply`, or `--rollback` in a terminal.

## Driving it with node CLI

Preconditions:

- Run from the repository root with Node.js >= 22 and git history containing commit `9b7431786aa1c747159beabd6094f781eff24639` (`git cat-file -t 9b7431786aa1c747159beabd6094f781eff24639` prints `commit`).
- Create a fresh empty fixture directory for migration: `HOME_DIR=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create --empty --prefix pstack-cutover- | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")`.
- Seed the legacy install: `node -e "import('./scripts/migrate-legacy.mjs').then((m) => m.legacyFixture(process.argv[1]))" "$HOME_DIR"`. Exit code is `0`; the home holds legacy stubs including `.pstack-orca` and `.claude/skills`.
- An evidence folder under `.audit/verify-pstack-orca/<run-id>/`.

- **Audit inventory.** Run `node scripts/legacy-audit.mjs --home "$HOME_DIR" --json > "$EVIDENCE/audit.json"`. Exit code is `0`; JSON has `readOnly: true`, `legacy.version`, `models`, `orca`, and a `blockers` array. On a clean isolated home the blockers list unverified official checks such as `official-origin-unverified` and `official-rule-unverified`, not legacy findings.
- **Preview writes nothing.** Snapshot the seeded home, run `node scripts/migrate-legacy.mjs --home "$HOME_DIR" > "$EVIDENCE/migrate-preview.json"`, and snapshot again. Exit code is `0`; JSON has `mode: "preview"`, `previous: "9b7431786aa1c747159beabd6094f781eff24639"`, `stubs: 122`, `roles: 8`, and `backup` ending in `.parkth1026-pstack-legacy-9b74317`. Both snapshots are identical and `<HOME_DIR>/.parkth1026-pstack-orca` does not exist.
- **Apply migration.** Run `node scripts/migrate-legacy.mjs --home "$HOME_DIR" --apply > "$EVIDENCE/migrate-apply.json" 2> "$EVIDENCE/migrate-apply.err"; echo "exit=$?" > "$EVIDENCE/migrate-apply.exit"`. Exit code is `0`; JSON has `mode: "apply"`, `stubs: 122`, `roles: 8`, and `releaseRoot` under `<HOME_DIR>/.parkth1026-pstack-orca/releases/<sha>`. Readback: `<HOME_DIR>/.parkth1026-pstack-legacy-9b74317/receipt.json` exists with `release`; `node scripts/doctor.mjs --home "$HOME_DIR"` exits `0` with `61 stubs, 0 broken, 0 stale, 0 outdated, 2/2 native roles` for each registered agent.
- **Rollback restores legacy layout.** Run `node scripts/migrate-legacy.mjs --home "$HOME_DIR" --rollback > "$EVIDENCE/migrate-rollback.json"; echo "exit=$?" > "$EVIDENCE/migrate-rollback.exit"`. Exit code is `0`; JSON has `mode: "rollback"`, `stubs: 122`, `roles: 8`; `.pstack-orca` and the legacy skill folders exist again in `<HOME_DIR>`; the backup folder was renamed with a `.restored-` suffix; `<HOME_DIR>/.parkth1026-pstack-orca/.hosts.json` is gone.
- **Proof.** Keep the audit JSON, preview/apply/rollback JSON and exit files, before/after snapshots, and the doctor output under `$EVIDENCE`.

## Gotchas

- `legacyFixture` requires a fresh empty directory directly under the OS temp directory whose basename starts with `pstack-cutover-`; anything else fails with `Expected a fresh temporary fixture`.
- Migration reconstructs the historical renderer from git commit `9b7431786aa1c747159beabd6094f781eff24639`. A shallow clone or rewritten history fails on missing historical objects.
- Preview compares every legacy stub and marker against the reconstructed baseline; extra or modified entries fail with `Legacy mismatch (<count>)` and list the first mismatched keys.
- Rollback requires the backup receipt for the current release and unchanged managed files; edited files fail with `Rollback conflict: <path>`.
- Passing both `--apply` and `--rollback` fails with `Conflicting migration arguments`.
- Do not seed the fixture with `place.mjs install`; migration expects the historical 9b74317 managed layout, not a current install.
