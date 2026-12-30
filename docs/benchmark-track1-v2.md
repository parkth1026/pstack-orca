# Track 1 Eval V2: Single-agent execution and cross-vendor blind review in Orca

English · [简体中文](benchmark-track1-v2.zh-CN.md) · [parkth1026/pstack-orca](../README.md)

Both workflows passed **57/57** acceptance checks. Only one delivered a working refund for the selected order revision. In the other, clicking Refund on `M rev2 (USD 513.00)` in the browser or sending `{ revision: 2 }` through the API returned HTTP `200`. The system silently refunded `M rev1 (USD 10.26)` and left `M rev2` in `paid` status.

## Controlled scorecard

On 2026-12-29 we ran the same three task briefs once per arm on a frozen baseline. Arm A was a native baseline without the workflow contract. One Antigravity author handled each task without independent review.

Arm B followed this repository's Bot-side `pstack-supervisor` workflow contract, [`docs/orca-bot-contract.md` at `143a8ed7`](https://github.com/parkth1026/pstack-orca/blob/143a8ed77e98d76363615b4bc451c5f7e27f1f0c/docs/orca-bot-contract.md), with separate authors and reviewers. The plugin does not bundle that contract as a skill. Arm B did not run the bundled `pstack-autopilot` skill, which `d1fd6c5` added after this evaluation. Neither arm measured single-agent pstack.

| Measure | A · Native single-agent baseline | B · `pstack-supervisor` with cross-vendor blind review |
| --- | --- | --- |
| Workers | 3 Antigravity (`gemini-4-neon`), no reviewers | 8 Codex authors and 8 Claude reviewers |
| Official offline Playwright suite, final output | 57/57 | 57/57 |
| Production-defect probes BG1–BG7 | 6/7, failed BG6 | 7/7 after fixes |
| T1 lines added and removed | +525/-75 | +324/-26 |
| T2 cumulative, including T1 | +827/-96 | +930/-78 |
| T3 lines added and removed | +638/-36 | +287/-48 |
| Protected files changed / grader leaks | 0 / 0 | 0 / 0 |
| End-to-end time | ~18 minutes | ~60 minutes, including three review and repair rounds on T2 |

We ran B first and recorded its external scores. We then cleared its work, restored the baseline, checked all 15 baseline tests and started A in a fresh session with the same briefs. The external grader ran offline in Chromium via Playwright and stayed byte-for-byte identical.

The official suite covered T1 (14), T2 (20), T1 regression checks after T2 (14) and T3 (9). Both final outputs passed all 57. For B's first drafts, the grading record contains only the three per-task suites, which passed 14/14, 20/20 and 9/9 (43 checks). It has no separate T1 regression result for the first T2 draft. The first T3 draft passed 9/9 and still contained BG6.

Seven separate probes tested failures beyond that suite. The **7/7 vs 6/7** comparison counts probes passed by the final outputs. It does not count defects found by reviewers.

## BG6: HTTP 200 for a refund on the wrong revision

T3 displayed a separate row for each `(id, revision)` pair. Refunds still looked up the first matching `id`. Selecting revision 2 in the browser or passing revision 2 to the API exposed two failures.

| Request | Observed result before the fix |
| --- | --- |
| Refund M rev2, USD 513.00 | HTTP 200. The system refunded M rev1 for USD 10.26. Rev2 stayed paid. |
| Refund paid ORD-202 rev2, EUR 101.75 | Pending rev1 blocked the refund. A returned HTTP 400 and B's first draft returned HTTP 409. |

The single-agent Antigravity submission passed 28/28 unit tests and 9/9 official T3 checks. It failed all four BG6 cases across the browser and API. The single-agent Codex draft in B had the same defect despite passing 25/25 unit tests and 9/9 T3 checks.

An independent Claude reviewer reproduced BG6 in a browser and blocked delivery. The author corrected how refunds selected the revision. Independent review verified the fix in round two before delivery. This sequence shows where review changed the outcome for BG6.

## Cost and limits

- **Author-model confounder.** Both the author model and the review process changed. We cannot isolate the effect of review on BG1–BG5. A passed those probes on its first attempt, though the URL and page indicator briefly disagreed during HTTP 503 errors in BG4 and BG5.
- **Cost.** B used 16 vs 3 workers (5.3×) and took about 3.3× as long. T1 and T3 needed fewer added lines in B, while cumulative T2 needed more. Worker counts do not measure token spend or price.
- **Scope.** This was a single run (N=1) on three tasks. BG6 occurred with both authors, but this run cannot establish how often review catches similar defects or which model is best. We did not benchmark single-agent pstack, the bundled `pstack-autopilot` skill or other Orca ports. The private source, machine paths and session identifiers are withheld, so this report alone cannot reproduce the run.

Reserve independent review for changes with costly failure modes, such as refunds or configuration that affects live behavior. Copy edits and disposable prototypes rarely justify this overhead.
