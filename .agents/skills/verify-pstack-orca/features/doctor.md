# Check an install with doctor

Doctor validates an existing private install without writing: stubs must point at a pstack home that has the skill, match the installed version and current installer output, and the installed Orca adapter must match this checkout.

## Sub-features

- `doctor-healthy` passes a complete install with 61 stubs and 2 native roles per registered agent.
- `doctor-empty` fails when no private installation exists.
- `doctor-drift` fails when a managed stub is modified or missing.
- `doctor-readonly` leaves every file unchanged.

## How to get to it (user POV)

- Run `node scripts/doctor.mjs --home <dir>` in a terminal.
- In Orca, open `pstack: Show installed skills and native roles` or click the `pstack` status bar item for the installed status view (different from the file-level doctor check).

## Driving it with node CLI

Preconditions:

- Run from the repository root with Node.js >= 22.
- Healthy scratch home: `HOME_DIR=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")`, then `node scripts/place.mjs install --home "$HOME_DIR" --json` exits `0`.
- An evidence folder under `.audit/verify-pstack-orca/<run-id>/`.

- **Healthy install passes.** Run `node scripts/doctor.mjs --home "$HOME_DIR" > "$EVIDENCE/doctor-ok.txt" 2>&1; echo "exit=$?" > "$EVIDENCE/doctor-ok.exit"`. Exit code is `0`; output includes `pstack home: <HOME_DIR>\.parkth1026-pstack-orca\releases\<sha> (pstack 0.15.51)` and one line per registered agent reading `61 stubs, 0 broken, 0 stale, 0 outdated, 2/2 native roles`. The line `Host loading, execution and delegation were not checked.` is expected and does not fail the check.
- **Uninstalled home fails.** Create a second scratch home `EMPTY_HOME=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create --agents claude | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")` and run `node scripts/doctor.mjs --home "$EMPTY_HOME" > "$EVIDENCE/doctor-empty.txt" 2>&1; echo "exit=$?" > "$EVIDENCE/doctor-empty.exit"`. Exit code is `1`; output starts with `No active private installation.` and reports `pstack home: ... (no VERSION)`.
- **Modified stub is reported.** Back up `<HOME_DIR>/.claude/skills/arena/SKILL.md`, append a line to it, then run `node scripts/doctor.mjs --home "$HOME_DIR" > "$EVIDENCE/doctor-drift.txt" 2>&1; echo "exit=$?" > "$EVIDENCE/doctor-drift.exit"`. Exit code is `1`; output contains `missing or modified inventory:` for that path, the `claude` line reports `1 outdated`, and the next line says `outdated, SKILL.md differs from what the installer writes: arena`. Restore the backup and rerun doctor; exit code returns to `0`.
- **Doctor is read-only.** Snapshot the scratch home before and after the healthy run with `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home "$HOME_DIR" --out <before|after>.json`. Both snapshots are identical.
- **Proof.** Keep both doctor text outputs and exit files plus the matching snapshots under `$EVIDENCE`.

## Gotchas

- `--home` is mandatory; without it doctor fails with `--home needs a folder, and is the only option`.
- Doctor checks installed files only. It does not test host invocation, delegation, model catalogs, or Orca settings.
- A modified managed stub is reported as `outdated` (`SKILL.md differs from what the installer writes`), not `broken`; `broken` means a stub points at a missing home or skill.
- An install/deployment lock (`.install.lock`) or an adapter mismatch also exits `1`; read the first issue lines before assuming stub drift.
- Do not leave tampered stubs in the fixture; restore from backup or reinstall before proving a healthy state.
- Run doctor after every migration or manual repair; apply runs it internally and rolls back on failure.
