---
name: verify-deploy-lock
description: Formally verify the pstack-orca installer lock and registry compare-and-swap with TLA+ TLC. Use when changing skill-placement.mjs acquireLock or deploy, reviewing concurrency or stale-lock handling, or checking whether two installers can run at the same time.
---

# Verify the installer lock and registry commit

This skill model-checks the concurrency design of `install` and `uninstall` in `skill-placement.mjs`. Use it when a change touches `acquireLock`, the lock usage in `deploy`, or the host registry checksum checks.

## Properties and harm

1. **Mutual exclusion.** At most one installer runs the `deploy` critical section, from acquiring `.install.lock` until removing it. Harm if broken: two installers write agent skill files, roll back each other's work, and remove each other's lock; agent homes can end up partially updated or corrupted.
2. **Serializable registry commits.** If two installs both commit the host registry, the later commit must be based on the registry state the earlier commit produced. Harm if broken: the later commit overwrites the earlier commit's host list and silently loses a host registration.

## Current result at sync commit

Both properties fail on the current code. These are reported findings, not passing checks.

- **Finding 1: `MutualExclusion` is violated by stale-lock takeover.** In `acquireLock` (`skill-placement.mjs` lines 457-478), two installers A and B both get `EEXIST` on `.install.lock`, both read a stale lock whose pid is dead, and both pass the `!isPidAlive(parsed.pid)` check. A runs `rmSync(lock, { force: true })` and `writeFileSync(lock, payload, { flag: 'wx' })`, so A holds the lock and enters the critical section. B then runs `rmSync(lock, { force: true })`, which deletes A's live lock because removal does not check ownership, and B's `writeFileSync` creates its own lock. A and B are now both inside the critical section. TLC finds this in 13 steps (188 states generated, 137 distinct).
- **Finding 2: `SerializableRegistry` is violated by the same overlap.** With both installers inside the critical section, both pass the post-lock registry check at `deploy` line 733 against the same snapshot taken at line 489, then both commit their own `state` at line 695. Commit order `<<A, B>>` leaves registry `"B"` even though B's base snapshot was still `"base"`, not `"A"`; A's registration is lost. TLC finds this in 17 steps when checked alone.

## Run the check

One command from the repository root:

```bash
node .agents/skills/verify-deploy-lock/scripts/run.mjs
```

- Default (`InstallLock.cfg`, stale lock present, both invariants): current code fails with `Error: Invariant MutualExclusion is violated.` and exit code `12`.
- Registry property alone: `node .agents/skills/verify-deploy-lock/scripts/run.mjs --config InstallLockRegistry.cfg` fails with `Error: Invariant SerializableRegistry is violated.` and exit code `12`.
- Baseline without a stale lock: `node .agents/skills/verify-deploy-lock/scripts/run.mjs --fresh` passes with `Model checking completed. No error has been found.` and exit code `0`.
- Variant runs: `--spec <file>` and `--config <file>` override the model or config; explicit paths resolve from the current directory first, then from this skill folder.

The runner pins TLA+ TLC 2.16 from `tla2tools.jar` v1.7.1 with SHA-256 `d532ba31aafe17afba1130f92410d9257454ff7393d1eb2fe032f0c07f352da5`. If `.audit/tools/tla2tools-v1.7.1.jar` is missing, it downloads the pinned file there and verifies the hash. Set `TLA2TOOLS_JAR` to use an existing jar. It needs `java` on `PATH` (verified with Java 8) and Node.js 22+. A run finishes in about 2 seconds; exit code `12` is an invariant violation, `0` is a passing check, `2` is a runner or setup error.

## Read every result with /statechart

Read every TLC result with the pstack `/statechart` skill. It shows each invariant violation as its shortest path in plain words, and it charts how the system moves between states when the check passes.

## Real bug or modeling error

Each TLA+ action names the code line it mirrors in a comment:

- `Start` -> `deploy` line 489 (`const previous = registry(home)`).
- `TryCreate`, `CreateExists`, `ReadLock`, `CheckDead`, `RemoveStale`, `Recreate`, `RecreateFails` -> `acquireLock` lines 461-471.
- `Recheck` -> `deploy` line 733 (post-lock registry hash check).
- `Commit` -> `deploy` lines 695 and 742 (`planChange(changes, join(target, HOSTS), json(state), previous.checksum)` and `commit(changes, rollbackRoots)`).
- `Release` -> `deploy` lines 750 and 754 (`rmSync(lock, { force: true })`).

Decide with this test:

- **Real bug:** every step in the TLC trace maps to a real interleaving of separate system calls in the code (for example, two processes both read the stale lock before either removes it, and `rmSync` plus `writeFileSync` are separate calls). Report the finding with the trace in code words. Do not weaken the invariant or the model to make it pass.
- **Modeling error:** the trace uses a step that the code cannot take (for example, reading the lock without first getting `EEXIST`, or treating the registry check and commit as separate steps when the code holds an exclusive lock), or omits a guard the code has. Fix the model, not the property.

## Scope and assumptions

Verified:

- Two concurrent clients `A` and `B`, both running `install`/`uninstall` (`deploy`).
- Lock file create with `flag: 'wx'`, the `EEXIST` path, reading the raw lock, the dead-pid test, unconditional `rmSync` with `force: true`, and recreate with `wx`.
- Registry snapshot read before the lock, post-lock hash comparison, commit of the full registry state, and unconditional lock removal on success or error.
- An initial stale lock with a dead pid for the default config; no stale lock for `--fresh`.

Not verified:

- File writes, rollback, and cleanup in `deployment.mjs` (`commit`, `replace`, Windows rename retry) and release staging in `publish`.
- `isPidAlive` OS details, PID reuse, and `EPERM` behavior.
- More than two clients (two suffice for both violations; the model is symmetric), `runtime/models.mjs` writes that share `.install.lock`, and real filesystem or network behavior.

## Coverage record and sync commit

- Covered code: `skill-placement.mjs` `isPidAlive` (lines 447-455), `acquireLock` (lines 457-478), `deploy` pre-lock registry read and expected-checksum check (lines 489-491), lock section including post-lock registry check, lock removal on error and success (lines 726-756).
- Sync commit: `5c1ada73849b6af4134aae6a5ae37b608d664efd` (2026-12-15). The model was confirmed against the code at this commit; invocation of `install`/`uninstall` both routes to `deploy` in `skill-placement.mjs`.
- When covered code changes after the sync commit, re-read the changed lines and check that each TLA+ action still mirrors them. Do this before trusting a result. Move the sync commit forward only after the verification describes the new code.

## Updating the model

1. Read the code change in the covered functions and decide whether it changes lock acquisition, lock release, the registry hash checks, or registry commit.
2. Update the matching TLA+ action in `InstallLock.tla` and its line comment. Keep `MutualExclusion` and `SerializableRegistry` unchanged.
3. Update the coverage record and run all three commands above. Report any new invariant violation as a finding.
4. If a change intentionally fixes the lock protocol, expect the default run to pass; record that change in this skill and move the sync commit forward only after confirming the model matches.
5. For long-lived drift after unreviewed changes, use the pstack `/maintain-formal-verification-skill` skill.

## Files

- `InstallLock.tla` - the TLA+ model.
- `InstallLock.cfg` - default config: stale lock present, checks `TypeOK`, `MutualExclusion`, `SerializableRegistry`.
- `InstallLockRegistry.cfg` - registry only: `TypeOK`, `SerializableRegistry`.
- `InstallLockFresh.cfg` - baseline: no initial lock, checks all three invariants.
- `scripts/run.mjs` - pinned TLC runner with jar download and checksum verification.
