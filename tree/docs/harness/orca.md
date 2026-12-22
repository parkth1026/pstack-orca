# pstack in Orca

Only `orca` and `catalog` modes use this file. If the verified entry returns `codex-native`, `claude-native` or `antigravity-native`, stop here and use only the returned standalone adapter.

Verify the actual running host and source on every invocation, including resume. Only registered hosts may start pstack. Orca workers use the registered source from their brief. Stop on ambiguous source, missing file, or version mismatch. `<pstack>` is the immutable absolute release directory supplied by the verified entry. Never infer it from a project, environment variable or plugin search.

The `<actual-host>` argument is the agent running the command, such as `codex`, `claude` or `antigravity`, never `orca`. Orca is the session mode.

Load Orca's own tools directly with `orca skills get orchestration`, `orca skills get orca-cli` or `orca skills get orca-computer-use`. These are not pstack entries. Never pass their names to `runtime/check.mjs`. Use the resolved Orca executable below. No pstack registration is required for these tools.

As the initiator, before reading a bundled pstack skill, including a nested one, run `node "<pstack>/runtime/check.mjs" <actual-host> <skill-name>` from the task directory. For a registered native role use `role:<name>` without a plugin prefix. Compare the returned file to the selected entry. Reject a different path, a shared source, an unknown host or any check failure. Never load an unverified project copy as a replacement.

For an Orca worker, run `node "<pstack>/runtime/check.mjs" <worker-host> <entry> --worker <registered-source>` from the task directory on kickoff, resume and before every nested skill or role. Keep the original registered source and the actual worker host. Require `worker: true`, `mode: "orca"`, matching host, entry and release, and the absolute release paths for `path` and `adapter`. Use only verified files. The worker-only `worker` entry resolves to `worker.md`. Follow the generated loading instructions for your role. Workers do not run the coordinator’s model commands. Stop on mismatch or failure. A worker never delegates, starts setup or uses the source as its own host.

If the entry check returns `gateway`, this is a portable Orca session. Use the returned absolute `path` in the verified release for each skill and role, including nested calls. For `role:poteto-agent` and `role:comment-sicko` read the verified Markdown file as instructions. Never assume a native role or slash command exists. Never load an official plugin as a fallback. If file access, command execution or delegation is unavailable, stop the affected step and report it.

Use `$<name>` in Codex and `/<name>` in Claude Code, Antigravity CLI, OMP and ZCode, with native roles `poteto-agent` and `comment-sicko`. Verify role bodies against `<pstack>/agents/<name>.md`. On OMP pass the verified instructions by path, never auto-load a skill by name. Antigravity CLI loads both native roles from the private Antigravity configuration under `~/.gemini/config/agents/`. For native read-only delegation use `invoke_subagent` with the verified role. Run the role check alone and wait for success before reading task files. If a role is unavailable, supply its verified instructions in the brief to a validated worker or stop.

In every command below, use the Orca executable resolved by the bundled `orca-cli` or `orchestration` skill: `$ORCA_CLI_COMMAND` when set, `orca-dev` in a dev checkout, `orca-ide` on Linux outside an Orca terminal, or `orca` otherwise. If a Cursor field has no row, drop it and say so. Never pass a flag or value that the tool or the `orca` CLI rejects.

## Original playbooks

All 22 playbooks use the upstream text. The following rules override every linked file, example, worker brief and resume instruction.

- Before opening a skill, pass its name to the entry check. Use the returned `entry` for the folder. Never select a same-name global skill.
- Ignore hard-coded model defaults. Resolve each role through Models. Map cloud work to a validated child worktree when possible. Do not use the Cursor cloud service.
- For `authoring-a-skill` use the project skills path below. For `show-me-your-work` keep the log at `decisions.tsv` or `.audit/<task-slug>.tsv` at the current project root, as the skill says. For `autopilot-full` and `pause-safely` store logs and resume files only under `.audit/` at the current project root. Ignore temporary paths and agent stores.
- For `eval` and `session-pickup` use only the current workspace's transcripts named below. Never search other projects' sessions. Check the entry and route again on resume.
- For `worktree-cleanup` use only the Orca cleanup procedure below. Never scan chat stores, force removal, prune other worktrees, delete caches or run simulator cleanup. Hold active, pinned or uncertain worktrees.

## Delegation boundary

Apply the Models gate below before any delegation. Inside Orca use the managed `start-worker` command, which calls `orca orchestration worker-start` once, for all delegated output, including code, reviews and files. Native roles (poteto-agent and comment-sicko) are available only for read-only lookup inside Orca or for standalone host sessions. Outside Orca use native delegation and report unavailable capabilities. The Orca CLI instructions below apply only inside Orca.

Work that another agent hands back goes to an Orca worker. Searching and reading stays with you.

- Submit only the goal, absolute inputs, scope, constraints and acceptance criteria as `task`. Never concatenate another kickoff, skill-loading instructions, role body or model settings. Load `orca skills get orchestration` once for placement, reporting and recovery. The runtime supplies the complete brief.
- A subagent that only searches or reads (`readonly: true` explorers, lookups, "find where X is defined") is yours. Use your own subagent tool if you have one. Otherwise do the search yourself in this turn.
- Use the bundled **orca-cli** skill for worktrees, terminals, and a handoff where nothing comes back.

## Plan every Orca worker

The coordinator must use this step before every Orca start, including retries. A route alone is a preview. Do not compose a parallel brief, run a second agent inside the worker, or change global host arguments. If native role identity, tool restrictions or enforced read-only access are required, stop this step. A brief cannot enforce them.

1. Read the release and model configuration as below. From the task directory run `node "<pstack>/runtime/models.mjs" plan-worker <actual-host>` with JSON on stdin. Use one request per seat. Example for a fresh Orca bug fix:
   ```json
   {"workflow":"bug-fix","choice":"current-cli","sha256":"<read.sha256>","task":"<goal, absolute inputs, scope and acceptance criteria>"}
   ```
2. Use the workflow for the actual task. `feature` and `refactoring` use the joint feature line. `bug-fix`, `perf-issue` and `hillclimb` use their own lines. `helper` (ordinary delegated help), `prose`, `review` and `no-comments` use judgment and prose. `swarm` and `verify` use swarm workers. `interrogate`, `arena-runner` and `arena-judge` use their respective panel lines. Pass the entire configured seat as `choice`. For an explicitly named review host replace choice with `named`. For an explicit saved preference replace it with `fallback` (list name only). Keep all panel and judge restrictions below. Set `readOnly:true` for any inspect-only request. Never run no-comments on a read-only review.
3. For `current-cli`, omit `parent`. Require the actual host with no model or effort flags. Stop if it is unavailable. Never switch hosts automatically. Only for `auto` and `inherit-parent`, include the actual parent host and exact parent model from the active session. Do not infer it from host defaults. If unavailable or unsupported, stop and report it. Plan all seats before launch. Check the plan release, sha256 and requested target. Record `role`, `roleReason`, `modelPolicy` and `specSha256`. The workflow alone selects the brief. Direct playbook work, including bug investigation, fixes, prose and helpers, uses `poteto-agent` even with `auto` or `inherit-parent`. Review, verification, Swarm, Interrogate and Arena seats use `generalPurpose` with their respective task instructions. Only `no-comments` uses `comment-sicko`. The role is a result, never an input.
4. From the same project root, send JSON on stdin to `node "<pstack>/runtime/models.mjs" start-worker <actual-host>`. Use `{"request":<original request object>,"planId":"<planId>","seatId":"<unique stable seat ID>","worktree":"current"}`. For a child use `"worktree":"new-child"` with `"name":"<child-name>"`. For multiple seats include the shared `"run":"<run_id>"`. Seat IDs and names start with an ASCII letter or digit and use letters, digits, underscores and hyphens (96 characters maximum). Save this envelope and the receipt. Reuse the same seat ID for the same attempt. Never run a separate worker-start. A lost receipt or existing reservation requires recovery via worker-list, never a blind retry.
5. After worker_done or before a resume, send that identical envelope to `node "<pstack>/runtime/models.mjs" inspect-worker <actual-host>` from the same session and directory. For `poteto-agent` add an inspection-only `principles` array of the reported `principle-*` names in read order. Use `[]` only for a confirmed empty list. It checks the dispatch, task text and available entry checks against the rebuilt plan. `readEvidence` requires a complete transcript with successful, separate full-file reads in kickoff order, including the declared principles. Missing, truncated or unsupported records remain unverified. Confirm the declaration against the work and check the artifact separately. Compare the effective host, model and any pinned effort immediately on launch. Stop a mismatched worker. Missing evidence stays unverified. Do not accept unproven required behavior. Check role-specific reads, scope and outputs independently. A successful receipt never proves native identity. Report workflow, role and reason, delivery, requested and observed model/effort, dispatch ID and evidence gaps.
6. `verify-worker <actual-host>` compares supplied observations only. Never use that comparison, worker self-reports or the plan alone as proof of execution. A worker started outside this procedure is unmanaged.

## Tools

| Cursor | Orca |
| --- | --- |
| `Task` that produces an artifact | Use `plan-worker` then `start-worker` above. Only the runtime supplies the spec and launch flags. |
| `Task` that only searches or reads | Your own subagent tool, or do it yourself. See the one rule. |
| `AskQuestion` | Your agent's own question tool. With none, ask in plain text. |
| Open a todolist, or copy steps into the todolist tool | Your agent's own todo tool. With none, keep the list in your reply and update it at each phase. |
| Run another pstack skill (`/name` or "the **name** skill") | Read `<pstack>/skills/<name>/SKILL.md` and follow it. Never call your agent's skill tool for a pstack skill, because Claude Code refuses typed-only skills through its Skill tool and tells the model to stop. When you tell the user to type it, write the name in the form their agent uses, such as `$name` in Codex or `/name` elsewhere. |
| The **create-skill** skill, Cursor's built-in for authoring a `SKILL.md` | Draft SKILL.md directly with name, description and instructions. Continue at step 2 of <pstack>/skills/poteto-mode/playbooks/authoring-a-skill.md. |
| `/deslop` from the `cursor-team-kit` plugin | Read `<pstack>/skills/deslop/SKILL.md` and follow it. It ships with this install. |
| `control-ui` from `cursor-team-kit`, "the control skill" for a web, IDE or Electron surface | The project's own verification skill first: a skill named `verify-<app>` under `.agents/skills/`, `.claude/skills/` or `.cursor/skills/` in the current project. With none, Orca's built-in browser through the bundled **orca-cli** skill for a web page, and the bundled **orca-computer-use** skill for a native window. Say which one you used. |
| `control-cli` from `cursor-team-kit`, "the control skill" for a CLI or TUI | The project’s own verification skill under `.agents/skills/`, `.claude/skills/` or `.cursor/skills/` first. With none, an Orca terminal through the bundled **orca-cli** skill: create it with the command under test, send one input at a time, wait with `--for exit` (or `--for tui-idle` for a TUI) and `--timeout-ms`, then read with `terminal read` (add `--screen` for a TUI). Do not use `tmux`. |
| Cursor's `/loop` command | Your agent's own loop command if it has one, such as `/loop` in Claude Code. Otherwise say so, do as much as one turn allows, and tell the user what to send to continue. |

## Workers end your turn

A Cursor `Task` returns in the same turn. An Orca worker does not. Each phase that fans out becomes two turns:

1. When a phase starts more than one worker, create the Run first with `orca orchestration run-create --environment local --objective "<goal>"` and use its ID in each envelope. Start independent seats in parallel using one managed command per seat, up to four at once. Follow Orca wake and recovery instructions.
2. Orca wakes you with each `worker_done`. When every worker of the phase has settled, go on to the next phase. Start the rest of a larger group as earlier workers return.

A `worker_done` message is a summary. When a step needs the exact command a worker ran and what it printed, read `orca orchestration worker-read --dispatch <dispatch_id> --source auto` (it reads the transcript when available and falls back to labeled terminal output).

Never poll, sleep, or watch a worker's terminal. If a worker stops without `worker_done`, follow the orchestration skill's recovery reference. Proceed with N-1 only where the skill allows a dropout, and say so.

## Subagent fields

| Cursor | Orca |
| --- | --- |
| `subagent_type: generalPurpose` | Use only `worker.md`, the `worker` check and the task. Do not preload a role, the coordinator adapter or the full skill. When the same call only searches or reads, the one rule wins and the work is yours. |
| `poteto-agent` | Verify and read the role, then check and read the entire `poteto-mode` skill including its Principles index before work. Read individual principles only when applied. |
| `comment-sicko` | The generated brief embeds the body of `<pstack>/agents/comment-sicko.md` once. Check the role. Do not reload the role file or full skill. Limit edits to comments in the supplied scope. |
| The `model:` line in an agent file | Ignore it. Use only the validated route. |
| `readonly: true` on a searcher | Yours. See the one rule. |
| `readonly: true` on a judge or reviewer | A worker. Orca has no read-only worker, so the spec says "Do not edit, create, or delete files", and you run `git status` in its worktree when it reports. Report any change it made. |
| `readonly: false` | A worker. |
| `environment: "cloud"`, or "its own worktree" | `--worktree new-child --name <short-name>`. Name the branch or commit the worker starts from with `--base-branch`. `new-child` creates Git worktrees only; folder projects stay in `--worktree current`, and multi-repo folder workspaces also pass `--repo <selector>`. |
| `environment: "local"` | `--worktree current`. |
| `cloud_base_branch: <b>` | `--base-branch <b>` with `--worktree new-child`. |
| `run_in_background: true` | Omit. Every worker runs in the background. |
| `resume` | `orca orchestration send --to dispatch:<dispatch_id> --subject "<topic>" --body "<message>"`. It reaches a working worker when its turn ends and reopens a finished one. |
| `file_attachments` | List the absolute paths in the spec. |

## Models

In Orca, preflight all Arena runner routes before starting any worker. Pass each saved choice unchanged. For a local pair of bare hosts the runtime can return `skipped` and a different `agent` when Orca no longer lists a host. Report the temporary replacement and launch only the returned agent. Stop before launch if the pair cannot resolve. Keep all judge checks.

For a user-requested saved model preference such as "Opus 5.5", match a unique configured name in `fallbacks` (for example `opus-5.5`). Run `node "<pstack>/runtime/models.mjs" route <actual-host> --fallback <name>` for that explicit request. For roles configured with `fallback/<name>`, use that literal choice with `--role`. A named agent still uses `--named`. Never use a fallback list for a judge. Report the selected model, host, effort, `fallback.choice` and any `fallback.skipped` reasons. Verify release and configuration hash as below. Do not infer equivalent model IDs or substitute unlisted providers. Grok and Cursor allow exact third-party pins only in an explicit fallback list. After a worker launched from that named list fails, run `node "<pstack>/runtime/models.mjs" failover <actual-host> --fallback <name>` with stdin JSON `{"choice":"<fallback.choice>","error":"<worker error text>"}`. A quota or rate-limit error cools that exact choice and returns the next listed route. Launch only that route, once. `Not a quota failure` means stop. Do not retry judges, named hosts, or unlisted models. Later `route --fallback` calls skip a cooled choice until its `until` time. Without a reset time in the error, the wait is 60 seconds. The catalog still cannot read remaining quota.

1. Run `node "<pstack>/runtime/models.mjs" read`. This is the only configuration source. If missing, offer setup and stop delegation. Stop on invalid settings. If a linked field becomes invalid, report the warning and stop only the affected role. Do not substitute another role. Never search old configurations or pass a configuration path.
2. For route previews before every worker, native delegate, reviewer, Arena seat, judge, retry or resume, run `node "<pstack>/runtime/models.mjs" route <actual-host> --role "<role label>" <target|current-cli|auto|inherit-parent|peer-1|peer-2> [model [effort]]` (or `node "<pstack>/runtime/models.mjs" route <actual-host> --named <agent>` when the user explicitly named which Orca agent to run for a review or second opinion). `--role` is mandatory on every role route. Quote the exact role label, including any spaces and commas, and use its exact configured entry. For example, use `route codex --role "arena cross-judge pool" antigravity gemini-4-hydrogen low` only if configured. When the user explicitly names review hosts (such as "review with claude and antigravity"), use `--named <agent>` for each named host instead of borrowing `arena cross-judge pool`; `--named` rejects model or effort overrides and always returns `model: null, effort: null` so Orca **Settings > Agents** defaults apply. For an un-named multi-host read-only plan or code review (or cross-vendor second opinion), use `interrogate reviewers` seats with a read-only review brief; reserve Interrogate's run-proof brief for adversarial breakage hunting, `judgment and prose` for single-seat local judgment or prose, and `arena cross-judge pool` exclusively for Arena Phase C's single cross-judge. Verify the returned release and sha256 against this release and the read result. Stop on error, ambiguity, mismatch or an unavailable runtime or catalog. Never substitute another target, omit a rejected model or bypass validation. Outside Orca the same check is required.
3. The following defaults describe the route preview. For Orca workers the validated plan takes precedence, including strict inheritance for `auto` and `inherit-parent`. Use only the returned fields `--agent <agent> --model <model> --effort <effort>`. Pass `--model <model>` only when `model` is non-null, and `--effort <effort>` only when `effort` is non-null. A bare `<agent>` entry (such as `codex`, `claude`, `antigravity` or `omp`), `--named <agent>`, or an alias (`current-cli`, `auto`, `inherit-parent`, `peer-1`, `peer-2`) returns `model: null, effort: null` and delegates using that host's configured Orca defaults (**Settings > Agents** or the agent CLI), which can differ from the current chat model. `auto` and `inherit-parent` resolve `<agent>` to `<actual-host>` when installed on the execution host. `peer-1` and `peer-2` dynamically pick the remaining two hosts from `codex`, `claude` and `antigravity` excluding `<actual-host>` (falling back to another healthy host only if fewer than two triad peers are available, and never falling back to `<actual-host>` in `arena cross-judge pool`). Disallowed-vendor filtering applies to pinned `<agent> <model>` entries and catalog `isDefault` entries; passthrough entries delegate effective model selection to Orca **Settings > Agents** or the host CLI. `arena cross-judge pool` accepts `peer-1`, `peer-2`, catalog-backed bare hosts (`codex`, `claude`, `antigravity`, `omp`, `copilot`, `muse`, `pi`), and explicit `<agent> <model> [effort]` entries from a known vendor, rejecting `current-cli`, `auto`, `inherit-parent`, unknown-vendor pins, and defaults-only hosts. Each `arena cross-judge pool` route returns `judge: { kind: "static" | "dynamic", vendor }`: `static` when the seat pins a known-vendor model or targets a host whose entire catalog belongs to one known vendor, and `dynamic` when a passthrough host spans multiple vendors. Arena Phase A requires at least one `static` seat whose `vendor` differs from the parent's vendor before fan-out (stop Arena if the parent vendor is unknown); Arena Phase C verifies `receipt.model` on the `start-worker` result for a `dynamic` seat, stopping that worker and falling back to an eligible seat if the effective model is disallowed or shares the parent's vendor. Native delegation requires the same verified host and model. Do not infer hosts from `claude-`, `gemini-` or `gpt-` prefixes. Check the actual vendor before judging. A judge must differ from the parent’s vendor and preferably from every runner's vendor.
4. Resume only a dispatch from this workspace, host and release with unchanged configuration, target and model. Verify these against the original receipt before reading its transcript or sending to it. Stop if provenance is missing.

## setup-pstack

Follow the private setup skill. Its `node "<pstack>/runtime/models.mjs" setup <actual-host>` command handles discovery and validation. It previews the first configuration and checks an existing table without saving it. Only the runtime reads optional official rules. Report sources, differences and unresolved roles. Never edit official rules. Use its confirmation token only after approval. Do not call the low-level writer during setup. For custom choices use the same discovery rules below.

Use `orca agent installed --worktree current --json` on the execution host. Verify the source host is registered in the private .hosts.json. In Orca, only the current worktree's installed list determines worker candidates. Workers need no pstack installation. Outside Orca, targets still require registration. For Codex, Claude Code, Antigravity, OMP, Copilot, Muse and Pi require a live, valid `orca agent models --agent <agent> --worktree current --json` catalog for the requested route. Other installed agents, including ZCode, use their own defaults via `--agent` alone. Never pin a model or effort on these paths or use them as judges. In Orca, Grok and Cursor accept explicit names or configured roles. Never select them automatically across hosts. Keep their official skills, roles and rules untouched. `arena cross-judge pool` defaults to `peer-1, peer-2` (or the single available catalog-backed host) and also accepts explicit `<agent> <model> [effort]` pins from a known vendor. For example, if explicitly supported, `antigravity gemini-4-neon xhigh` maps to `--agent antigravity --model gemini-4-neon --effort xhigh`, while bare `omp` maps to `--agent omp` with `model: null, effort: null`. Do not launch probes during setup to guess models. Follow `<pstack>/skills/setup-pstack/SKILL.md` for confirmation and guarded writes.

## Paths and transcripts

- Read bundled skills and roles only by absolute path in the verified release. Use local copies of linked upstream files. Do not fetch remote instructions as a fallback.
- Write new project skills to `.agents/skills/<name>/SKILL.md` at the current project root as the canonical skill directory, and keep `features/`, `scripts/`, and `references/` there. Also write a plain UTF-8 regular-file delegating stub to `.claude/skills/<name>/SKILL.md` without symlinks, junctions, or hard links. Copy `name`, `description`, and any `disable-model-invocation: true` field into the stub YAML frontmatter so it matches the canonical skill. Write a two-sentence stub body that instructs reading `.agents/skills/<name>/SKILL.md` from the repository root in full and resolving `features/`, `scripts/`, and `references/` from `.agents/skills/<name>/`. When `automate-me` uses a handle category at `.agents/skills/<handle>/<handle>-mode/SKILL.md`, keep the stub flat at `.claude/skills/<handle>-mode/SKILL.md` and point it to that canonical path and directory. Locate existing project skills under `.agents/skills/`, `.claude/skills/`, or `.cursor/skills/`. Treat a `.claude/skills/` delegating stub and its `.agents/skills/` target as one skill. Resolve every path component first. Reject traversal, links, junctions, hard links, shared directories, and unknown ownership. Never edit the release or host discovery directories. Project skills are read explicitly by path.
- Edit the canonical project skill in place only after approval, and keep the `.claude/skills/` stub frontmatter synced when frontmatter changes. Never modify a bundled pstack skill in the release, write one to a user-level skill directory, or copy one into a project skill directory under its bundled name. A project customization of a bundled skill uses a distinct project-specific name under `.agents/skills/` with its matching `.claude/skills/` delegating stub.
- Read only this workspace's transcripts: verified dispatches of the current workspace or Run through `orca orchestration worker-read --dispatch <dispatch_id> --source auto`, current-worktree sessions listed by `orca worktree ps --json` and read with `orca agent read <orcaSessionId>` (excluding `grok` and `cursor` sessions), or transcripts the user supplied. Never search across projects with Orca's global search, or scan other projects' session directories. Skip the history step when none is available.
- Keep run logs and resume files under `.audit/` at the current project root, with the same path checks as project skills.
- Treat upstream automation and webhook recipes as reference material only. Never activate external bots, create routines, request credentials or delegate through a webhook.

## Cursor-only features

Orca has no Cursor Automations, Bugbot, Cursor cloud agents, or built-in PR tool. When a step needs one, put one line in your reply, `Skipped in Orca: <step>. <reason>.`, then go on to the next step. Do not stop, ask, or retry. When a later step needs what the skipped step made, leave a placeholder and name it in the line.

| Cursor | Orca |
| --- | --- |
| Cursor Automations: routines, `update_state` routine calls, `api2.cursor.sh/automations` webhooks, routine wakes, and `SendToUser` secret requests | Skip with the line. |
| Bugbot | Bugbot comments on a GitHub PR are ordinary review threads, so triage them with the forge command that the step gives. Skip a step that starts, waits for, or configures Bugbot when the PR has no Bugbot check or comment. |
| Cursor cloud agents | `environment: "cloud"` maps to a child worktree, as in Subagent fields. Skip a step that needs the cloud agent itself. |
| A built-in PR tool | Use the forge command that the step gives, such as `gh pr create`. That is not a skip, so write no line. |

## Clean up the worktrees you created

Each `--worktree new-child` or `new-top-level` start leaves a worktree and a branch behind. Removing them is part of finishing, not a favour.

1. Clean up when the Run has settled and its result is safe: merged, cherry-picked, or reported to the user who then said what to keep.
2. Remove only worktrees this Run created. `orca orchestration worker-list --environment local --run <run_id>` names them.
3. Remove child worktrees before their parent, each with `orca worktree rm --worktree "id:<repoId>::<path>" --delete-branch` (or `"path:<path>"` when unique). Orca stops the sessions in it and keeps any branch whose commits it cannot prove are merged.
4. Never use `git worktree remove`, `rm -rf`, or `--force` for this. A removal Orca refuses is a decision for the user: name the worktree and the reason.
5. End your reply with the worktrees removed and every branch Orca kept, with the commit each one holds.

| Cursor | Orca |
| --- | --- |
| The Worktree cleanup playbook: `git worktree list`, `git worktree remove --force <path>` | `orca worktree list --json` for worktrees, `orca worktree ps --json` (or `orca agent list --json`) to detect active chats and agents, and `orca worktree rm`, with the same gates: a pinned or active chat wins, and uncommitted work needs the user's decision first. |
