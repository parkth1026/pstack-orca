# AC-004 Real Cross-CLI E2E Receipt

- Date: 2026-12-23
- Lead session host: Antigravity (Google)
- Worker target: `codex` (OpenAI, cross-CLI and cross-vendor; retried after initial `claude` dispatch hit weekly quota limit before editing)
- Contract: `G:/GIT/AI_WorkFlow/pstack-orca/.aes-workflow/grilling/2026-12-22-pstack-orca-core-redesign/3-contract/contract.md`
- Refactored worktree: `G:/GIT/workspaces/pstack-orca/core-redesign-v1` (branch `refactor/core-redesign-v1`)

## 1. Isolated Test Environment

- Temp `HOME`: `C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-home-OHpGQY`
- Temp repo: `C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-repo-zc6FdP`
- Sync command: `node G:/GIT/workspaces/pstack-orca/core-redesign-v1/scripts/install.mjs sync --hosts codex,antigravity,claude --home <temp-home>`
- Sync output: `Synced hosts: codex, antigravity, claude (417 written, 0 skipped)`

## 2. Baseline Reproduction (Before Fix)

Command:

```sh
node C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-repo-zc6FdP/examples/notification-retry/repro.mjs
```

Output & exit code:

```text
FAIL  total=4  alice/order-7=[1,2]  others=true
exit=1
```

## 3. Verbatim `--spec-file` (`spec-fix.md`)

```markdown
Read C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-home-OHpGQY/.agents/skills/poteto-mode/worker.md before anything else.
Role: poteto-agent. Read C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-home-OHpGQY/.agents/skills/poteto-mode/poteto-agent.md, C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-home-OHpGQY/.agents/skills/poteto-mode/orca.md, and C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-home-OHpGQY/.agents/skills/poteto-mode/SKILL.md in full (including its Principles index) before editing. Read leaf principle-* skills only when applied.

Goal: Fix duplicate notifications in C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-repo-zc6FdP/examples/notification-retry/notify.mjs. Keep the first message per (userId, eventId). Only edit notify.mjs. Do not edit anything outside C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-repo-zc6FdP. Do not commit.
Scope: C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-repo-zc6FdP/examples/notification-retry/notify.mjs
Acceptance: node C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-repo-zc6FdP/examples/notification-retry/repro.mjs exits 0 with PASS  total=3  alice/order-7=[1]  others=true.
```

- Zero references to `check.mjs`, `models.mjs`, `plan-worker`, `start-worker`, or `inspect-worker`.

## 4. Orca Dispatch History

### Attempt 1: `claude` (stopped due to weekly usage limit)

Command (no `--model`, no `--effort`):

```sh
orca orchestration worker-start --environment local --agent claude --worktree current --task-title "ac004-fix-notification-retry" --spec-file "C:/Users/parking/AppData/Roaming/orca/acp-temp/antigravity/run-kyF9qC/pstack-ac004-repo-zc6FdP/spec-fix.md" --json
```

Receipt:

- `dispatchId`: `ctx_eb6cd1d5d801`
- `taskId`: `task_9d810d0d4a61`
- `runId`: `run_1ddf61214c97`
- Observed Orca defaults: `model=claude-opus-5-5`, `effort=medium`
- Outcome: failed immediately with `usageLimitReached` (`[system] Claude hit its weekly limit.`, `resetsAt: 2026-12-25T03:00:00.000Z`). No files edited.
- Stopped via: `orca orchestration worker-stop --dispatch ctx_eb6cd1d5d801` (`state=stopped`, `alreadySettled=true`).

### Attempt 2: `codex` retry (user-authorized after Claude quota exhaustion)

Command (no `--model`, no `--effort`, reusing `task_9d810d0d4a61`'s spec):

```sh
orca orchestration worker-start --environment local --task task_9d810d0d4a61 --retry-of ctx_eb6cd1d5d801 --agent codex --json
```

Receipt:

- `dispatchId`: `ctx_a193ced619b2`
- `taskId`: `task_9d810d0d4a61`
- `runId`: `run_1ddf61214c97`
- `terminal`: `structworker_5da12390-a813-4a55-8744-ddadb1a6de11`
- Observed Orca defaults: `model=gpt-6.3-astra`, `effort=medium` (`runtime.source="admitted"`)
- Outcome: `succeeded`

## 5. `worker-read --source auto` Summary

Source: `transcript (provider=codex)` (`dispatchId=ctx_a193ced619b2`).

1. Read `worker.md` in full from `<temp-home>/.agents/skills/poteto-mode/worker.md`.
2. Read `poteto-agent.md`, `orca.md`, and `SKILL.md` in full from `<temp-home>/.agents/skills/poteto-mode/`.
3. Read leaf principles (`principle-foundational-thinking`, `principle-fix-root-causes`).
4. Edited only `examples/notification-retry/notify.mjs` to remove `attempt` from the deduplication key.
5. Ran `repro.mjs` (exit 0) and sent `worker_done` (`messageId=msg_380ed0fa1588`).

## 6. `comment-sicko` Review

- Subagent: native `comment-sicko` (`AC-004 Comment Reviewer`, conversation `fa7d8435-ffc6-4bde-b7db-9159a971e1eb`)
- Scope: `examples/notification-retry/notify.mjs`
- Result:
  - Touched files: none
  - Deletion count: `0` (all 4 lines / 178 bytes are code only, 0 comments or suppressions)
  - `MUST KILL` flags: none
  - Skips: none

## 7. `git diff` (Inspected in Isolated Repo)

```diff
diff --git a/examples/notification-retry/notify.mjs b/examples/notification-retry/notify.mjs
index 3ee83b0..0822ee8 100644
--- a/examples/notification-retry/notify.mjs
+++ b/examples/notification-retry/notify.mjs
@@ -1,4 +1,4 @@
 export function sendOnce(inbox, userId, eventId, attempt) {
-  const key = JSON.stringify([userId, eventId, attempt])
+  const key = JSON.stringify([userId, eventId])
   if (!inbox.has(key)) inbox.set(key, { userId, eventId, attempt })
 }
```

## 8. Post-Fix Verification (Before → After)

| Stage | Command | Output | Exit |
| --- | --- | --- | --- |
| Before | `node repro.mjs` | `FAIL  total=4  alice/order-7=[1,2]  others=true` | `1` |
| After | `node repro.mjs` | `PASS  total=3  alice/order-7=[1]  others=true` | `0` |

- `MAIN_REPO` (`G:/GIT/AI_WorkFlow/pstack-orca`, branch `feature/parking-dev`) remained untouched.
- Both temp directories (`pstack-ac004-home-OHpGQY`, `pstack-ac004-repo-zc6FdP`) were removed after verification.
