---
name: setup-pstack
description: Configure which models pstack uses per role and at what reasoning budget. Detects your available models and saves private role settings. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack

Use only the adapter returned by the entry check. `codex-native` [Codex](../../docs/harness/codex.md), `claude-native` [Claude Code](../../docs/harness/claude.md), `antigravity-native` [Antigravity CLI](../../docs/harness/antigravity.md), or [Orca](../../docs/harness/orca.md) for `orca` and `catalog`. Its host isolation and dispatch rules take precedence.

## Standalone hosts

If the entry check returned `codex-native`, `claude-native` or `antigravity-native`, explain that native roles inherit the parent session model and effort. Change these in the host. No setup is required. Give the matching task command with a goal and acceptance check.

- Codex uses `$poteto-mode`.
- Start `claude` and use `/poteto-mode`.
- Antigravity CLI uses `/poteto-mode`.

Stop here in native mode without querying a catalog or reading or writing settings. The remaining instructions apply only to `orca` and `catalog`.

In Orca, install an entry only on each agent that starts pstack. Use `orca agent installed --worktree current --json` for worker candidates. Grok and Cursor require an explicit name or configured role for cross-host work. New agent IDs use host defaults only. Workers repeat the `--worker <registered-source>` check for kickoff and nested entries and never delegate.

For a portable Orca entry, use the actual agent ID and the checked release paths. Use the host default for agents marked defaults-only by setup. They cannot take pinned models, effort overrides or judge seats. To start a task, invoke the same pstack-orca entry with poteto-mode and a goal.

## Check or preview

Use the user's language. Run `node "<pstack>/runtime/models.mjs" setup <actual-host>` from the task directory. Append `small`, `medium` or `large` if requested. Existing Orca choices win. On first use in Orca, import compatible budget and panel fields. Only import ordinary roles from official rules if the user explicitly chooses that source with mode `cursor` or `claude`. Explain this effect when offering source choices. It recommends replacements for missing or incompatible fields. Show sources, differences, warnings and the actual routes. The default budget when none exists is medium. The runtime never writes official rules. No model call is needed.

- `choose-source` — Show the conflicting values. Ask once which source takes priority. Rerun setup with `cursor` or `claude` as the mode. Use nonconflicting budget and panel fields from both.
- `needs-attention` — Keep the saved table. Group `unavailable` by cause. List each affected role, seat number, saved choice and reason. Distinguish a missing backup judge from a blocked panel. Show which routes still work. Offer to restore the host and retry, keep the settings, or use **Customize** with the verified `alternatives`. Change only the seats the user selects. A replacement judge still needs a different vendor from the parent. Never treat this result as a successful check or a proposal to save.
- `unchanged` — Say the current budget, `budgetAffects` (how many pinned seats carry an explicit effort), and how many roles passed. Relay any warnings; when `legacyPinned` is non-empty, highlight that those legacy pinned entries override Orca **Settings > Agents** and offer **Customize** to switch `arena cross-judge pool` to `peer-1, peer-2`. Skip confirmation and writing. Offer the next task command. Stop unless the user requested edits.
- `preview` — Give the budget, `budgetAffects`, and a short table in one message. Group identical choices, cover all nine roles, and name the target, model (use `parent model required` for `inherit-parent` and `auto`, and `host default` for `current-cli` and bare hosts), effort and seat count. Distinguish parallel seats from the ordered judge pool, where only one judge runs. Explain that fresh Orca single-seat roles default to `current-cli` (active CLI defaults, no parent ID or model or effort flags, no substitution if unavailable), `arena runners` defaults to the first two healthy hosts, and both `interrogate reviewers` and `arena cross-judge pool` default to `peer-1, peer-2` (the remaining two hosts of `codex`, `claude`, `antigravity` outside the current coding host), so `current-cli`, bare hosts and peers use Orca **Settings > Agents** defaults at dispatch; when `budgetAffects` is `0`, note that the budget header applies only to custom or linked seats that pin an explicit effort. Include any warnings. Explain that shared fields follow future official edits. Only Orca differences and references are saved. A disabled judge pool blocks Arena alone. Do not show tokens or the full catalog.
- Error — Name the failing route or host and a specific recovery step. Keep the file intact. For an unavailable choice, use `node "<pstack>/runtime/models.mjs" read` to keep the other roles and offer a replacement from the live catalog. Never reset a user's table automatically.

If the active CLI or its required catalog is unavailable for `current-cli`, stop and report the failure. If another catalog is unavailable during first setup, name the skipped host and tell the user how to retry. Continue with the remaining verified models. For parallel seats, show each alias's actual host and whether it uses the host default or a pinned model. If seats share a model, state how many and offer **Customize** to select different models or hosts. Keep the requested seat count and order.

## One confirmation

Offer **Use this plan**, **Change budget**, **Customize** and **Cancel**. The default preview is the budget choice. Do not ask about each role. If the user requested a preview only, stop there. A different budget or custom selection needs a fresh preview. Cancel leaves settings untouched.

| Budget | Main tasks and judges | Parallel work and reviewers |
| --- | --- | --- |
| small | medium | low |
| medium (recommended) | high | medium |
| large | xhigh | high |

These are effort ceilings for any custom or linked seats that pin an explicit effort (`budgetAffects` counts them). The preview shows the actual values. Host-default seats (`<agent>`, `current-cli` or peer aliases) stay on the defaults configured in Orca **Settings > Agents** (or the agent CLI). Existing choices stay in place. Changing the budget adjusts explicit efforts. Entries without effort keep their host defaults. Arena Phase A requires at least one `static` judge seat (a catalog-backed single-vendor host or an explicit `<agent> <model> [effort]` pin) from a known vendor different from the actual parent model; `dynamic` multi-vendor passthrough seats verify their effective model from the launch receipt in Phase C. If no eligible judge exists, explain the Arena limitation before any fan-out.

Keep saved `auto` and `inherit-parent` choices strict. To switch to CLI defaults, offer **Customize**, change only the requested lines to `current-cli`, preview and confirm below. Never append a model or effort to an alias.

For **Customize** only, start from the resolved roles and budget, never from reference markers, and never ask the user to hand-edit the private settings file. Ask only about the requested changes (such as adding or removing panel hosts, or pinning a specific model and effort on a role). Use the adapter's catalog commands for the affected models. Supply the complete UTF-8 table on stdin to `node "<pstack>/runtime/models.mjs" setup <actual-host> custom`. Keep `# defaults: 3`, the matching budget line (for example `# budget: medium (high)`) and all nine labels. Each line has `label: inherit-parent|auto|current-cli|peer-1|peer-2|agent` (parent model for the first two aliases, host default for `current-cli`, peers and bare agents) or `label: agent model [effort]` (pinned override), with comma-separated entries for panels. Keep at least two Arena runners. `current-cli`, `auto`, `inherit-parent`, unknown-vendor pins, and defaults-only hosts cannot judge in `arena cross-judge pool`; use `peer-1, peer-2`, catalog-backed bare hosts, or explicit `<agent> <model> [effort]` pins from a known vendor. Keep the exact input for confirmation.

## Advanced model fallback in Orca

Offer **Customize → Model fallback** when the user wants to order agents for a model. The **pstack setup** panel can reorder a saved list, add a catalog model and save through the same preview token. Ask for the order if unspecified. Check exact model IDs and efforts with the live catalogs. A missing host can stay in the list with a previously known ID. Never assume two models are interchangeable. Show the ordered list, `fallbackRoutes`, skipped choices and reasons before confirmation. A catalog match cannot read remaining quota.

After a worker launched from a named list fails, run `node "<pstack>/runtime/models.mjs" failover <actual-host> --fallback <name>` with stdin JSON `{"choice":"<fallback.choice>","error":"<worker error text>"}`. Quota and rate-limit errors cool that choice and return the next listed route. Launch only that route, once. `Not a quota failure` means stop. A cooled choice is skipped until its `until` time. Without a reset time in the error, the wait is 60 seconds. Do not retry judges, named hosts, or unlisted models.

In the custom table keep existing lists unless the user changes them. Append a line such as `fallback/opus-5.5: copilot claude-opus-5.5, antigravity claude-opus-5-5, omp github-copilot/claude-opus-5.5`. Use a lowercase name with letters, digits, dots and hyphens. Each list needs at least two distinct `agent model [effort]` entries. Keep these explicit efforts across budget changes. Grok and Cursor may supply third-party models in these lists only. A role can use the list, for example `bug-fix: fallback/opus-5.5`. Exclude judges. Lists also work by name without changing any role. Check one with `node "<pstack>/runtime/models.mjs" route <actual-host> --fallback opus-5.5`. Stop if no listed option qualifies.

Report `runnerReplacements` separately. A disabled agent in a local two-host Arena pair can be skipped for the current run. Preserve the original entries when saving.

## Save and check

After explicit acceptance, run `node "<pstack>/runtime/models.mjs" setup <actual-host> <mode> --confirm <token>`. Use the returned mode and token from the accepted preview. For custom, send the same bytes on stdin. The runtime repeats discovery, checks the proposal against the original revision, writes atomically, then reads back. On conflict preview again and ask only about the changed proposal. Never force a write.

Report success only for `saved` or `unchanged` with matching release, sha256 and roles. Distinguish catalog validation from a live task. Finish with `/poteto-mode <goal and acceptance check>` (`$poteto-mode` in Codex).

Project verification is optional. After `saved` or `unchanged`, check the current project for a `verify-*` skill under `.agents/skills/`, `.claude/skills/` or `.cursor/skills/`. With none, mention `/create-verification-skill` once, and `/create-formal-verification-skill` when relevant. Do not add a setup question.
