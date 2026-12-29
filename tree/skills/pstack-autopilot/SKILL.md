---
name: pstack-autopilot
description: "Run /pstack-autopilot or a project Bot task in Orca. Clarify scope once if needed, delegate the work, and deliver a verified local branch with independent cross-vendor review."
---

# pstack-autopilot

Read [the Orca adapter](../poteto-mode/orca.md) first. Apply this workflow only to this invocation.
Direct calls to other skills keep their own workflows. Use the same routing for manual and project Bot runs.
Read only `routing` from `$XDG_CONFIG_HOME/pstack-orca/config.json` when the variable is nonempty, otherwise `~/.config/pstack-orca/config.json`.
Missing or invalid routing and `{}` use Orca defaults. Never write settings or keep a Bot copy.

## Decide what needs the user

Check facts first. In a manual session, inspect the project directly. A Bot never reads or edits the repo itself.
For delegated lookup, including Bot discovery, send one read-only worker via `routing.judgment` with adapter fallback.
Use the first available configured seat.
Use the adapter's read-only instruction and have workers supply Git checks and evidence for the Bot.
For a read-only question, answer with file, line and observed evidence. Stop without planning or review.
For a clear change, proceed. For unclear scope, confirm a one-page product brief before writing.

- State the goal, exclusions, acceptance examples and how to verify them. Recommend defaults.
- For a novel UI choice with no precedent, compare 2–3 disposable scratch prototypes first.
- For work spanning modules, use [figure-it-out](../figure-it-out/SKILL.md) to propose verifiable phases.
  Include them in the same decision. Run all phases by default unless the user wants checkpoints.
- Ask at most three product questions together. Once agreed, work quietly until blocked or ready.

## Delegate one author

Override **Opening a PR** and every downstream external action in all briefs.
Stop at a verified local frozen branch. Require explicit authorization for each push, merge, PR/MR, release or other external write.
Resolve `routing.code` once per author via the adapter, including ordered backups and the current CLI default.
Use `--worktree new-child --base-branch <agreed-ref>` for the selected writer. Verify the base SHA and actual launch receipt after any fallback.
Give the writer the adapter's Playbook-Owner brief, mark it as the selected `code` author and require direct implementation.
This overrides any playbook step that delegates the same writing again. Keep distinct helper roles and gates. Reserve a helper slot for `comment-sicko`.
Delegate to [poteto-mode](../poteto-mode/SKILL.md) and its matching playbook, such as `bug-fix` or `feature`.
Use `figure-it-out` for cross-module execution and `show-me-your-work` for long runs.
Require real entry-point verification, `/deslop` and `/no-comments` with `comment-sicko` before commit.
Freeze the full commit SHA and verify clean `git status --porcelain`. Keep the author's report private.

## Review the frozen change

Classify the actual diff, via a read-only worker for Bots. Pure documentation, copy or comment changes need author verification only.
Code, configuration and behavior changes require independent blind review regardless of file or line count.
Only an explicit verbal fast path or review waiver from the user this turn can skip it.
Mark that delivery **Fast path: no cross-vendor blind review / 快速通道·未执行跨厂商盲审**.
These exemptions bypass vendor checks. Never waive required tests.

1. Resolve the actual writer's effective model vendor from `launch.effective`, runtime settings and the adapter's catalog rules.
   Compare against that vendor, even after backup or repair. Never infer it from the lead, requested seat or CLI name.
2. Use **Arena Phase C** in the adapter with the writer as the comparison baseline.
   Try `routing.judge` in order, then auto selection if empty or exhausted. Skip unknown, same-vendor and unavailable seats.
   Take the first verified cross-vendor seat. Reserve `routing.reviewers` for full Arena and Interrogate panels, never subset.
3. If the writer vendor is unknown or fewer than two distinct verified vendors are available or no seat qualifies, fail closed.
   Stop and request another vendor or explicit fast-path authorization. Never substitute same-vendor self-review.
4. Dispatch a fresh read-only judge without inherited context. Send only the agreed task, criteria, base, worktree,
   frozen SHA and verification instructions. Hide author conclusions, reports and prior verdicts.
   Verify the effective reviewer vendor at launch. Reject unknown or same-vendor runs and try the next eligible seat.
   Include "Do not edit, create, or delete files." Require independent diff inspection and real entry-point evidence.
   Check `git rev-parse HEAD` and clean status before and after. Reject drift and treat missing proof as inconclusive.
   Only PASS for that SHA clears review. A changed freeze needs a fresh judge.

## Recover and deliver

On first FAIL of verification or review, dispatch a fresh `routing.code` fixer on the affected branch with the task and failing evidence.
Reuse only costly uncommitted state. Fix the cause, verify, refreeze and repeat the applicable review.
On a second consecutive same-cause FAIL, freeze only that path. Run [Attack the Premise](../principle-attack-the-premise/SKILL.md).
Write down the shared assumption and test it read-only before another fix. Continue independent work.
Resolve inconclusive evidence or baseline failures without weakening checks. Escalate only real blockers,
product decisions or actions requiring permission, with evidence and a recommendation.
End with [`/ketchup`](../ketchup/SKILL.md) at the clean local freeze. Summarize user-visible changes,
real checks, review status, affected areas and decisions left. Link detailed evidence separately.
Propose `/correct` for recurring lessons. Changing rules and integrating the branch each need separate approval.
