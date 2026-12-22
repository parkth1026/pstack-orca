---
name: arena
description: "Spawn N parallel candidates at the same task, pick a base, graft the strongest parts of the losers into it. Use for /arena, 'arena this', 'throw it in the arena', or when one attempt at a non-trivial artifact would lock in the wrong shape."
disable-model-invocation: true
---

# Arena

Use only the adapter returned by the entry check. `codex-native` [Codex](../../docs/harness/codex.md), `claude-native` [Claude Code](../../docs/harness/claude.md), `antigravity-native` [Antigravity CLI](../../docs/harness/antigravity.md), or [Orca](../../docs/harness/orca.md) for `orca` and `catalog`. Its host isolation and dispatch rules take precedence.

In `codex-native` / `claude-native` / `antigravity-native` mode stop here before any fan-out. A cross-vendor judge is unavailable. Never simulate a second vendor.

Open a todolist with one entry per phase (Frame, Fan out, Cross-judge, Pick, Graft, Verify) before launching anything.

## Phase A: Frame

Every candidate gets the same prompt, so the prompt is the contract.

1. State the artifact each candidate is producing.
2. Derive the rubric, 3-6 concrete gradeable criteria for what success looks like on *this* task. It is the picker's tool in Phase D. Candidates only see the task.
3. For Arena only (skip this judge check in Interrogate), before fan-out, verify through `arena cross-judge pool` routes that the configured pool has at least one `judge.kind: "static"` seat from a known `judge.vendor` different from the actual parent. If none qualifies or the parent vendor is unknown, stop Arena before spending on candidates. Use `arena runners`. Keep at least two runners. In `orca` or `catalog` mode run `node "<pstack>/runtime/models.mjs" read` for this role. Before each catalog dispatch run `node "<pstack>/runtime/models.mjs" route <actual-host> --role "<role label>" <target|current-cli|auto|inherit-parent|peer-1|peer-2> [model [effort]]` with its exact configured entry. Use this route for preview. In Orca use `plan-worker` then `start-worker` in the verified adapter. Only the coordinator dispatches. Stop on failure or mismatch. Assign more seats for multiple design directions if configured.
4. Give each candidate its own output location (a git worktree where possible, otherwise `/tmp/arena-<slug>/candidate-<n>/`), per the **separate-before-serializing-shared-state** principle skill.

## Phase B: Fan out

Spawn all N subagents in one message with `run_in_background: true`, each with the task, the path to the shared grounding, its own output path, and instructions to produce the artifact and a short rationale naming the alternatives it considered and what it rejected.

If a candidate produces no output, proceed with N-1 and note the dropout.

## Phase C: Cross-judge

After all Phase B candidates complete, choose one readonly judge from `arena cross-judge pool` in order, preferring an eligible seat whose host or model was not a Phase B runner when another eligible seat exists. Require a known vendor different from the parent. Fable counts as Claude. Exclude `current-cli`, `auto`, `inherit-parent`, and defaults-only hosts. In `orca` or `catalog` mode run `node "<pstack>/runtime/models.mjs" read` for this role. Before each catalog dispatch run `node "<pstack>/runtime/models.mjs" route <actual-host> --role "<role label>" <target|current-cli|auto|inherit-parent|peer-1|peer-2> [model [effort]]` with its exact configured entry. Use this route for preview. In Orca use `plan-worker` then `start-worker` in the verified adapter. Only the coordinator dispatches. Stop on failure or mismatch. For a `dynamic` seat (`judge.kind: "dynamic"`), verify from the `start-worker` result (`receipt.model`) that the effective model is allowed and from a known vendor different from the parent; otherwise stop that worker and fall back to the next eligible seat. While you read in Phase D, the judge scores each candidate, by path label, on each rubric criterion and recommends a base.

## Phase D: Pick a base

Read every candidate end to end before picking. Score each against the rubric criterion by criterion, not on holistic feel, and compare with the cross-judge when Phase C ran one. Agreement on the base confirms the pick. Disagreement means one of you is biased or the rubric was ambiguous. Read both rationales before deciding.

Pick the base a future maintainer can extend most easily without breaking invariants. When two feel tied, prefer the cleaner boundary or smaller API, per the Laziness Protocol.

## Phase E: Graft

Walk each losing candidate once more for what is worth porting into the base, usually one or two things per candidate, not most of it. Fold each graft in by hand, per the **redesign-from-first-principles** principle skill, so the result stays coherent under one mental model. Don't paste mechanically.

If the candidates converge on one shape, that is strong agreement. Note it and ship the consensus shape. No graft is needed. If they wildly diverge, Phase A was under-specified. Reframe and re-run rather than averaging the divergence.

## Phase F: Verify

Verify the synthesized artifact like any other output, per the **prove-it-works** principle skill. If verification finds a problem the arena missed, either Phase A was wrong (re-frame and re-run) or a candidate caught it and you missed the graft (go back to Phase E). Don't paper over it.

## Outputs

One synthesized artifact, with a short synthesis note alongside naming the base and why, the cross-judge's verdict or that Phase C skipped the judge, each graft with its source candidate, what was rejected and why, any convergence or dropouts, and the verification result.
