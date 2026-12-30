---
name: verify-shared-removal
description: Check that removing hosts or retiring skills preserves edits and shared files. Use when changing installer ownership, manifest paths, sync, or removal.
---

# Verify shared skill removal

Delete a retired file only when its last owner releases it and the bytes still match the installed copy.
An early deletion loses a user's edit or breaks a skill that another host still uses.

## Check a change

1. From the repository root, compare the checkout with the last confirmed sync commit. Include staged and unstaged edits.

   ```sh
   git diff 0860faa34a7202942994d54b9255f6240586a9ab -- scripts/install.mjs scripts/user-files.mjs scripts/config-store.mjs
   ```

   Review changes against the coverage below, including moved helpers. If Git cannot resolve the commit, report unknown alignment and inspect the code before claiming coverage.
2. Run the [bounded check](scripts/check.mjs) with Node.js 24.19.0. It uses built-in modules and creates a fresh temporary home per sequence. Never use a personal home.

   ```sh
   node .agents/skills/verify-shared-removal/scripts/check.mjs
   ```

3. Expect exit 0 and `PASS 540 shared file checks after remove and sync`. Report the checked revision, any drift, and the result. A pass applies only to the cases below.

## Coverage at the sync commit

| File | What the check exercises |
| --- | --- |
| `scripts/install.mjs` | `removeHosts` (L733) drops selected hosts. `syncHosts` (L596) retires paths absent from `buildDesiredFiles` (L479). Both pass the released files to `removeUnreferencedFiles` (L695). |
| `scripts/install.mjs` | `hostPaths` (L68) locates the shared root. `buildKnownManifest` (L541) and `indexFiles` (L536) collect surviving owners. `sha256` (L65) checks the disk bytes before deletion. `readStore` (L172), `validateInstallState` (L137), `validateInstalledMap` (L116), and `persistStore` (L240) validate and persist ownership in `install-state.json`. |
| `scripts/user-files.mjs` | `foldPath` (L8) identifies equivalent keys. `pathConflict` (L28) and `lstatOrNull` (L19) see ordinary directories and regular or missing files. |
| `scripts/config-store.mjs` | `locate` (L8) and `openConfigFile` (L25) use the explicit home's `.config/pstack-orca/install-state.json` and `config.json`. |

Both Codex and Antigravity start installed. The check seeds 27 retired paths from `.agents/skills/retired-0/SKILL.md` through `.agents/skills/retired-26/SKILL.md`. Each host can have no entry, the absolute path, or the same path with `/./` before the filename.
All claims record the same original hash. Each file starts missing, unchanged, or edited. The check packs all 3 × 3 × 3 combinations into separate paths in each home.

Each host releases the path once. In either host order, a single call can remove or sync both hosts. Two separate calls can each remove or sync one host independently.
That gives four single-call sequences and eight two-call sequences. After each call, the check reads back the file and both manifests. Only untouched owners should remain. Unowned files and edits must survive. Unchanged owned files must disappear once all owners release them.

Assume successful serial operations, ordinary writable storage, and no intervening edits. The check uses one example per byte class. It excludes concurrent writers, crashes, links, case variants, conflicting hashes, current bundle updates, and Claude's separate directory.

## Investigate a failure

1. Read the first assertion's initial claims, bytes, and `steps`. A null file means absence. Compare the actual bytes or owner and hash pairs with the expected value.
2. Check that the retired paths are still absent from `tree/skills/` and the seeded manifests still follow the installer schema. If an operation failed, diagnose its result before interpreting a deletion. For a disputed case, replay the steps in an isolated home using the [CLI recipe](../verify-pstack-orca/features/sync-remove.md).
3. If the inputs still fit the contract, stop and report the sequence and observed loss or stale ownership. Preserve the failing check. Do not repair product code without authorization.
4. For a changed schema or an intended behavior change, confirm the contract first. Update the fixtures, expectation, counts, and coverage together. Repeat the failure proof below and rerun the clean check. Advance the sync commit only to a committed revision whose covered code you inspected and verified.

## Recheck the failure proof

In a clean scratch checkout, temporarily delete one guard and its block from `removeUnreferencedFiles`. Repeat the diff and check. Restore only that change before trying the other guard.

| Guard removed | Observed counterexample at the sync commit, exit 1 |
| --- | --- |
| `diskHash !== expectedHash` | Only Antigravity owns `retired-5`. A user edits it. Removing both hosts deletes the edit. |
| `remainingRefs.has(folded)` | Both own `retired-13`. Removing Codex deletes the unchanged file while Antigravity still owns it. |

Confirm that the scratch diff is empty and rerun the check. Both restorations together returned all 540 checks to green.
