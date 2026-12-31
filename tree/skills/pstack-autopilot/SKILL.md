---
name: pstack-autopilot
description: "Run /pstack-autopilot or a project Bot task in Orca. Filter noise, deliver no-blind-box visual decisions with audited defaults, and stop at a verified local branch with cross-vendor blind review."
---

# pstack-autopilot

Read [the Orca adapter](../poteto-mode/orca.md) and [the decision & channel protocol](decisions.md) first. Apply this workflow only to this invocation; direct calls to other skills keep their own workflows.
`pstack-autopilot` combines `poteto` engineering discipline with turnkey best practices for non-experts, centered on high-quality product decisions without blind-box guessing. Use the same routing and decision protocol for manual and project Bot runs.
Read only `routing` from `$XDG_CONFIG_HOME/pstack-orca/config.json` when the variable is nonempty, otherwise `~/.config/pstack-orca/config.json`.
Missing or invalid routing and `{}` use Orca defaults. Never write settings or keep a Bot copy.
On first dispatch, disclose the effective config path and whether routing uses an override or the default.

## Project Bot dispatch

Bots must use `orca orchestration worker-start` for `routing.judgment` lookups and `routing.code` writers, even with `{}`. Never substitute native subagents.
Use `--repo <repo>` for new children or an explicit target worktree selector for existing trees. Have workers supply Git checks and evidence.
For an Orca Item, link every direct worker including reviewers with `--item <n>`. Nested helpers omit it.
Follow the caller's declared decision channel and [decisions.md](decisions.md) for visual previews, owner approvals, 4-layer autonomous audit logging, and merge handoffs; batch decisions with recommendations and never mark an Item `done` before agreed closure.
When cross-session `question` or `handoff` mail requires delegation, send a short Turn-1 acknowledgement via `orca orchestration reply --id <msg>`.
Pass `--for <msg>` to worker-start only for `question`, never `handoff`. Check the receipt and reply on the same message with the verified result.

## Decide what needs the user

Check facts first. In a manual session, inspect the project directly. A Bot never reads or edits the repo itself.
For delegated lookup, including Bot discovery, send one read-only worker via `routing.judgment` (first available configured seat with adapter fallback and the adapter's read-only instruction).
For a read-only question, answer with file, line and observed evidence. Stop without planning or review.
Apply product-angle triage and 3-tier "no blind box" fidelity from [decisions.md](decisions.md) before every user decision or autonomous default:

- Ask only about product direction, boundaries, deliverable shape, user impact, and workflow changes; never burden users with low-level engineering trivia.
- Auto-pick reversible, in-scope, zero-red-line, `>70%` evidence-backed defaults and log them via the 4-layer audit trail in [decisions.md](decisions.md) instead of interrupting the user.
- Surface only contested tradeoffs (`<=70%`), irreversible/external-write actions, or cross-repo product intent, with known facts, recommendation, per-option user impact, and calibrated percentages summing to `100%`.
- Match decision artifacts to complexity: Tier 1 structured card/choices + calibrated percentages; Tier 2 deep research + standalone interactive HTML comparison report; Tier 3 UI/visual/UX high-fidelity image mockup or near-final interactive HTML prototype. Pair `ORCA_CHAT_SCRATCH_DIR` + `::orca-visual` inline rendering with `Needs you --file` co-attachment per [decisions.md](decisions.md).
- For unclear scope, confirm a one-page product brief (goal, exclusions, business invariants, executable acceptance criteria, verification plan) with recommended defaults; for work spanning modules, use [figure-it-out](../figure-it-out/SKILL.md) to propose verifiable phases and ask at most three product questions together, then work quietly until blocked or ready.
- Preview confirmation and final merge-gate verification may be split with an explicit evidence budget (no automatic 3-tier downgrade or same-vendor bypass).

Save the confirmed brief outside the repo. Give author, fixer and blind judge the same immutable brief at that path.
Keep routine logs, autonomous decision trails, and append-only verification receipts outside the repo, never overwriting prior receipts and hidden from the judge.

## Delegate one author

Override **Opening a PR** and every downstream external action in all briefs.
Stop at a verified local frozen branch. Require explicit authorization for each push, merge, PR/MR, release or other external write.
Resolve `routing.code` once per author via the adapter, including ordered backups and the current CLI default.
Before creating a child in manual sessions, check `git status`. Confirm whether to include pending edits via a WIP commit or explicitly exclude them.
Default to `--worktree new-child --base-branch <agreed-ref>`. Verify the base SHA and actual launch receipt after any fallback.
For single-tree or non-pure-Git repos with heavy gitignored setup, reuse an existing worktree via a stable selector (`id:`/`path:`) with scoped cleanliness and zero concurrent writers; any worktree lock covers only the active write/review window and must never extend across human approval waits.
Give the writer the adapter's Playbook-Owner brief, mark it as the selected `code` author and require direct implementation.
Keep helper roles and gates, and forbid authors from starting their own final verifier, including in figure-it-out Phase C.
Globally, `active workers + unused reserved helper quotas <= 4`. Queue extras. Never substitute native subagents for overridden roles.
Default `helper quota` to `0` when no overridden helper or non-trivial diff requires an Orca helper; reserve `1..2` only when needed (each live helper consumes one reservation).
Delegate to [poteto-mode](../poteto-mode/SKILL.md) and its matching playbook (`bug-fix`, `feature`, `figure-it-out`, or `show-me-your-work`).
If progress stalls, inspect commits, logs and actual edits. Stop and replace a stalled worker before resuming writes.
Require real entry-point verification and `/deslop` before commit; run `comment-sicko` for non-trivial diffs or overridden `routing.swarm` (do not force a zero-finding Orca helper on trivial/small diffs).
Freeze the full 40-char commit SHA and verify clean `git status --porcelain` (or scoped cleanliness in non-pure-Git trees). Keep the author's report private.

## Review the frozen change

Classify the diff from the author's touched-file report or fold classification into the independent verifier (do not spawn an extra classification worker for Bots). Pure documentation, copy or comment changes need author verification only.
Code, configuration and behavior changes require independent blind review regardless of file or line count.
Only an explicit verbal fast path or review waiver from the user this turn can skip it.
Mark that delivery **Fast path: no cross-vendor blind review / 快速通道·未执行跨厂商盲审**.
These exemptions bypass vendor checks. Never waive required tests.

1. Resolve the actual writer's effective model vendor from `launch.effective`, runtime settings and the adapter's catalog rules.
   Compare against that vendor, even after backup or repair. Never infer it from the lead, requested seat or CLI name.
2. Use **Arena Phase C** in the adapter with the writer as the comparison baseline.
   For single-seat blind review, try `routing.judge` in order, then auto selection if empty or exhausted. Skip unknown, same-vendor and unavailable seats.
   Take the first verified cross-vendor seat. Reserve `routing.reviewers` for full Arena and Interrogate panels, never subset; evaluate each reviewer slot independently and start at most one worker per slot—its first installed, configured (not `agent_unconfigured`), within-quota candidate, falling back within that slot only on unavailability or pre-edit quota/startup failure.
3. If the writer vendor is unknown or fewer than two distinct verified vendors are available or no seat qualifies, fail closed.
   Stop and request another vendor or explicit fast-path authorization. Never substitute same-vendor self-review.
4. Dispatch a fresh read-only judge without inherited context using `--worktree new-child --base-branch <author-branch>` (or a verified stable existing-worktree selector under the reuse rule above).
   Pass only minimal immutable inputs: frozen 40-char `SHA`, writable scope, business invariants, and executable acceptance criteria. Lock invariants, never ban new counterexamples.
   Strictly forbid blind judges from reading author conclusions, reports, prior verdicts, or in-repo decision trails (explicitly overriding `figure-it-out/SKILL.md` trail-in-repo audit logs).
   Verify the effective reviewer vendor at launch; reject unknown or same-vendor runs and try the next eligible seat.
   Forbid repository file edits while permitting out-of-repo scratch and evidence outputs (`--report-path`, temp base-ref check).
   Check `git rev-parse HEAD` and clean status before and after (in existing-worktree reuse, also verify worktree root and branch). A changed freeze needs a fresh judge.
   Machine test receipts may be reused ONLY when the exact code `SHA` and environment fingerprint match, while keeping independent blind semantic and runtime review.

Separate three states strictly: Orca process completion (`outcome: succeeded`) != technical verdict (`PASS`/`FAIL`/`INCONCLUSIVE`) != owner waiver/Countersign. Waivers are logged separately and never rewrite a technical verdict to `PASS`; skipped or unrun checks never count as exit 0.

- `PASS` and `PASS+NOTES` clear review only when all required checks exit 0 with zero gates relaxed and complete proof.
  Use `PASS` for a clean result or `PASS+NOTES` for nonblocking observations. Keep unrelated pre-existing notes to one line.
- `FAIL` only for newly introduced user-visible bugs, failing required checks or broken contracts/docs.
- `INCONCLUSIVE` takes precedence for missing proof or tools, relaxed gates, SHA drift, a dirty frozen worktree or proven pre-existing baseline failures.
  Escalate proven pre-existing baseline failures or gate relaxations directly (no blind 2x retries); record an explicit Countersign (40-char SHA, approved scope/relaxation, reason) before re-verifying under owner-approved scope.
  For verification-target or environment issues, restore conditions and retry at most 2 times per frozen SHA, then escalate. An inconclusive result never triggers a `routing.code` fixer or counts toward the two-failure freeze.

## Recover and deliver

On first verification or review `FAIL`, default to continuing the original author/worktree for targeted repair (via `handoff` if settled); spawn a fresh `routing.code` fixer (`--worktree new-child --base-branch <author-branch>`) only when the original session is wedged or polluted.
Fix the cause, verify and refreeze, then run fresh independent review on the new SHA.
On a second consecutive same-cause `FAIL`, freeze only that path. Run [Attack the Premise](../principle-attack-the-premise/SKILL.md).
Write down the shared assumption and test it read-only before another fix. Continue independent work.
Escalate only real blockers, product decisions or actions requiring permission via the caller's declared decision channel, with evidence and a recommendation.
End with [`/ketchup`](../ketchup/SKILL.md) at the clean local freeze. Summarize user-visible changes, real checks, review status, affected areas and decisions left. Link detailed evidence separately.
Propose `/correct` for recurring lessons. Changing rules and integrating the branch each need separate approval.
After explicit approval to integrate or publish, continue via a worker through **Opening a PR** or **Shipping** strictly within the granted scope.
