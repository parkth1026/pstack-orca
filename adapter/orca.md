# pstack in Orca

Use these runtime rules for all bundled workflows. They override conflicting host instructions in older playbooks and upstream examples.

## Orca CLI and Role Routing

Resolve the Orca executable once per session: `$ORCA_CLI_COMMAND` when set, `orca-dev` in a dev checkout, `orca-ide` on Linux outside an Orca terminal, or `orca` otherwise.

Read `$XDG_CONFIG_HOME/pstack-orca/config.json` when `XDG_CONFIG_HOME` is nonempty, otherwise `~/.config/pstack-orca/config.json` (read top-level `routing`; installer manifests live separately in `install-state.json`).

`routing` stores sparse overrides only (`{}` or missing/invalid `routing` means Orca **Settings > Agents** defaults, omitting `--model` and `--effort`).

Seat shape: `{ "agent": "<cli>", "model"?: "<id>", "effort"?: "<level>" }` (`effort` requires `model`). Single roles (`code`, `judgment`, `swarm`) accept one seat or an ordered `[primary, backup, ...]` list. Never edit `config.json` or Orca settings.

```json
{ "routing": { "code": { "agent": "codex", "model": "gpt-5.4", "effort": "high" } } }
```

- `code`: `feature`, `refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, and code-writing work in `investigation`, `prototype`, `eval`, `shipping`, `autonomous-run`.
- `judgment`: `judgment and prose`, delegated read-only repository lookups, docs, commit messages, and pure design/analysis delegation.
- `swarm`: `swarm workers`, verification, mechanical edits, and `comment-sicko` (`no-comments`).
- `reviewers`: replaces `arena runners` and `interrogate reviewers`. Omitted -> other installed first-class CLIs (`claude`, `codex`, `antigravity`). Configured list -> each entry is one parallel slot: a single seat or an ordered `[primary, backup, ...]` chain.
  - Evaluate each slot independently and start at most one worker per slot (the first candidate installed via `orca agent installed`, not hitting `agent_unconfigured`, and within quota/available; never launch a slot's backups in parallel).
  - Fall back to that slot's next candidate on unavailability or pre-edit startup/quota failure (same-CLI multiple models across slots allowed; never subset slots; max 4 concurrent, queue extras).
  - Skip a slot only when all its candidates fail and say why; if every slot fails, fall back to auto selection and say why. `/arena` needs >= 2 candidates (add on lead CLI if fewer and say so).
- `judge`: ordered list of seats for single-seat cross-vendor judging; omitted -> auto cross-vendor selection below.

**Precedence and dispatch:** Current user choices override configured seats. Ignore deprecated `.mdc` files, `# defaults: 3`, Fable exceptions, dynamic effort and upstream model retry rules.

Any overridden role MUST dispatch via `orca orchestration worker-start` (never native CLI subagents, even on the lead CLI), passing `--model` / `--effort` only when set.
Unoverridden single roles run on the current CLI with Orca defaults (fresh Orca worker or native `poteto-agent` subagent, never substitute lead-session edits).

## Dispatching Work, Fallbacks, and Receipts

If an outer caller already dispatched you as the selected `code` author, implement directly. This overrides playbook delegation for that same writing task. Do not resolve or spawn another `code` author. Other roles still follow routing.

The lead session owns planning, delegation, review, and verification. For unoverridden read-only lookups, use your native subagent tool (using roles under `~/.codex/agents/`, `~/.gemini/config/agents/`, or `~/.claude/agents/` when installed). Delegate implementation edits in `feature`, `refactoring`, `bug-fix`, and multi-file `autonomous-run` tasks to `poteto-agent`. Use Orca workers for overridden roles, cross-CLI work, edits, reviews, and Arena candidates:

```sh
orca orchestration worker-start --environment local --agent <cli> [--model '<id>'] [--effort <level>] --worktree <current|new-child> --task-title '<slug>' --spec-file '<abs-path>' --json
```

Use `--worktree current` for single-owner serial edits or narrow reads; `--worktree new-child` for parallel writers, Arena candidates, or isolated verification; never `--worktree new-top-level`. OpenCode `--model` requires an existing worktree (`new-child` falls back to default). Single-quote path, selector, branch, ID, and free-text arguments across PowerShell 5.1, `pwsh`, and POSIX `sh`, and use `--body-file '<abs-path>'` (or `--spec-file '<abs-path>'`) for complex or multi-line text.

`<skillsDir>` maps by target `--agent`: `~/.claude/skills` for `claude`, and `~/.agents/skills` for `codex` and `antigravity`. For paired remote hosts (`--on '<server>'`), never mix `--item` with `--on` and never pass `--worktree current`; verify remote availability via `orca agent installed --environment '<server>'` (plus `--worktree '<selector>'` for SSH/WSL hosts) and a readable remote `<skillsDir>` first.

Write `<abs-path>` with this unified template (line 1 is mandatory):

```markdown
Read <skillsDir>/poteto-mode/worker.md before anything else.
<role block below>

Goal: <goal and concrete acceptance check>
Scope: <absolute paths to files or directory>
```

- `Playbook-Owner` for a full task dispatched by a coordinator or Bot. Include all these instructions in the role block.
  - `Role: Playbook-Owner (not a poteto-agent delegate).` Read `<skillsDir>/poteto-mode/orca.md` and `<skillsDir>/poteto-mode/SKILL.md` in full. Match one playbook or figure-it-out.
  - Run it end-to-end within the kickoff boundaries up to a local verified frozen commit. Skip PR/MR creation, push, merge, publish and other external writes unless the kickoff explicitly authorizes them.
  - Start Orca helpers for required roles within the kickoff quota without passing `--item`. Keep and list constraint comments. `/arena` is off unless enabled in the kickoff.
  - Do not start a final verifier. An independent reviewer may audit the frozen SHA later. Report the actual branch, full 40-char SHA, touched files, risk surfaces and real-surface evidence.
- `poteto-agent` (coding, fixes, refactors, prose): `Role: poteto-agent. Read <skillsDir>/poteto-mode/poteto-agent.md, <skillsDir>/poteto-mode/orca.md, and <skillsDir>/poteto-mode/SKILL.md in full (including its Principles index) before editing. Read leaf principle-* skills only when applied.`
- `comment-sicko` (`no-comments`): inline the body of `<skillsDir>/poteto-mode/comment-sicko.md` (frontmatter stripped) once, plus the explicit file scope. Never edit application code.
- `generalPurpose` (`swarm`, `interrogate`, `arena`): goal, absolute grounding paths, and read-only rules when applicable.

**Unavailable model/CLI fallback:** For single roles (`code`, `judgment`, `swarm`), try configured seats in order.

1. Fall back only for a missing CLI, `worker-start` failure (`providerRejected` / `start-failed`), or first-turn `modelUnavailable` or quota/rate-limit exhaustion before edits. If state is unknown or writes may have run, inspect `worker-show`, `worker-read` and `git status` (directly in manual lead sessions, or via a read-only worker or receipt for zero-read project Bots) and stop.
2. Clean up with `orca orchestration worker-stop` if still open or `orca orchestration worker-release` if failed with a residual terminal. Start the next configured backup via a fresh `worker-start`. Never pass `--retry-of` because it carries over the failed model and effort.
3. If every configured seat fails this way, including a single seat, start ONE fresh `worker-start` without `--retry-of`, `--model` or `--effort`. Keep `--agent <cli>` when installed and quota is available, otherwise use the current CLI. Explain each fallback.

List roles do not use this default fallback. `reviewers` evaluates each slot independently using that slot's ordered `[primary, backup, ...]` chain (cleaning up failed starts without `--retry-of` before trying the slot's next candidate) and skips a slot only when every candidate in that slot fails. `judge` follows Arena Phase C (never falling back to a same-vendor default).

**Receipts and verification:** Check `launch.effective` from `worker-start` (and `worker-show` runtime settings when inspecting) and report in the reply whenever the actual model or effort differs from the requested override.
In manual lead sessions, verify edits directly with `git diff` and tests; zero-read project Bots obtain the same Git and test evidence via read-only workers or worker receipts. Outside Orca, run native Markdown skills and roles directly and note that routing overrides and cross-CLI steps did not apply.

## Arena Phase C: Cross-Vendor Judge Check

For both catalog queries below, omit `--worktree current` when no workspace is open (including folder-only Bot hosts).
Evaluate `routing.judge` seats in order; when omitted or exhausted, iterate installed CLIs (`claude`, `codex`, `antigravity`, then others) for auto cross-vendor selection:

1. **Seat with `model`**: Resolve vendor from `resolvedModel || model` (matching `id === seat.model` from `orca agent models --agent <cli> --worktree current --json` when available). Skip same-vendor or unknown-vendor entries.
2. **Seat without `model` (or auto)**: Inspect `orca agent models --agent <cli> --worktree current --json`:
   - **Single-vendor catalog**: If `models` is non-empty and every `resolvedModel || id` maps to one known vendor, accept it even when `listingNamesConfiguredModel` is `false` and all `isDefault` flags are `false`.
   - **Multi-vendor catalog** (`antigravity`, `opencode`, `dsh`, `copilot`, etc.): Require `listingNamesConfiguredModel === true` and one `isDefault === true` entry with a known vendor different from the comparison baseline.
3. **Fallback**: If a chosen seat fails to start or hits `modelUnavailable`, try the next valid cross-vendor seat. When the list is exhausted, fall back to auto cross-vendor selection and state why (never fall back to a same-vendor default). If none resolves, stop and ask the user.

Match vendors by family (`claude`/`opus`/`sonnet`/`haiku`/`fable` -> Anthropic; `gpt`/`o1`/`o3`/`o4`/`codex` -> OpenAI; `gemini` -> Google; `grok` -> xAI; `deepseek` -> DeepSeek). Two CLIs may share one vendor.

## Orca Guardrails

1. **Manual skills in Claude Code**: Never call Claude Code's built-in `Skill` tool for manual (`disable-model-invocation: true`) pstack skills; read `<skillsDir>/<name>/SKILL.md` directly. In user replies, write `$name` for Codex and `/name` elsewhere.
2. **Read-only reviewers and judges**: Orca workers are not sandboxed read-only. State `Do not edit, create, or delete repository files.` in `--spec-file` (out-of-repo scratch/evidence outputs are allowed) and verify `git status` after `worker_done` (directly in manual sessions; via read-only worker or receipt for zero-read Bots). Report unexpected edits. `/arena` candidates and `/interrogate` adversaries write in their own `new-child` worktree.
3. **Multi-worker fan-out**: Call `orca orchestration run-create --environment local --objective '<goal>'` first, launch up to 4 independent workers, and end your turn (never poll or sleep). Queue extras and start the next as one finishes. Inspect output with `orca orchestration worker-read --dispatch '<dispatchId>' --source auto`.
4. **Worktree cleanup**: Preserve branches by default. Follow the cleanup rules below even if an upstream playbook says otherwise.
5. **Pre-commit and reply gates**: Before `git commit` or final review, run `deslop` and apply `comment-sicko` on non-trivial diffs or when `routing.swarm` overrides it (skip spawning a zero-finding Orca helper on trivial/small diffs with no override). Name each leaf `principle-*` skill you read that changed a decision.

## Required steps and cleanup

Mandatory verification, independent review and authorization must all be satisfied. If any prerequisite is unavailable, report `BLOCKED` with attempted commands, evidence and the unmet condition. Stop dependent steps. Never skip a required check, count an author's own verdict or treat missing evidence as a pass.

- Prefer only child worktrees from this run. Match `orca orchestration worker-list --run <run> --json` against `orca worktree list --json` and `orca worktree ps --json`. Check active and pinned sessions, ownership, merge state and local changes. Hold ambiguous, active or dirty trees.
- Remove confirmed children before parents using `orca worktree rm --worktree 'id:<repoId>::<path>'`. Never use `git worktree remove --force`, `worktree-audit.sh` or recursive filesystem deletion.
- Pass `--delete-branch` only with explicit authorization for that branch and proof it is merged into the agreed base. Re-list to verify removal.

## Tool and Non-Dispatch Mappings

| Cursor | Orca |
| --- | --- |
| `Task` (edit, review, judge) | `orca orchestration worker-start` with `--spec-file` above |
| `Task` (read-only search) | Native subagent tool, or search directly in this turn |
| `AskQuestion` / todolist | Host native question or todo tool; otherwise plain text |
| `control-ui` / `control-cli` | Follow the matching project `verify-*` skill first, then use bundled [control-ui](../control-ui/SKILL.md) or [control-cli](../control-cli/SKILL.md) |
| Project skills (`.cursor/skills/`) | Write canonical skills to `.agents/skills/<name>/SKILL.md`; add `.claude/skills/<name>/SKILL.md` pointer/mirror for Claude Code |
| Transcripts (`agent-transcripts/`) | Current workspace only: `orca orchestration worker-read --source auto`, `orca worktree ps --json` + `orca agent read`, or local logs. Never scan other projects |
| `environment: "cloud"` / `cloud_base_branch` | `--worktree new-child --name '<slug>' --base-branch '<ref>'` (Git worktrees only; omit for folder workspaces) |
| `resume` / `file_attachments` | Settled dispatches: `orca orchestration send --to 'dispatch:<id>' --type handoff --subject '<topic>' --body '<msg>'` (`--type status` never wakes). Open `ask` waits: `orca orchestration reply --id '<msg>' --body '<answer>'`. Use `--body-file '<abs-path>'` for complex or multi-line bodies, list absolute paths in `--spec-file`, and single-quote all path, ID, and free-text arguments |
| `worktree-cleanup` | Follow Required steps and cleanup above |
| `create-skill` / `/deslop` | Follow the self-contained [authoring playbook](playbooks/authoring-a-skill.md) or read [deslop](../deslop/SKILL.md) |
| `/loop` | Host native loop (Claude `/loop`, Antigravity `schedule`); otherwise finish one turn with continuation prompt |
| Cursor Automations / Bugbot / cloud agent | Use an equivalent Orca worker for required work. Treat existing Bugbot threads as review comments. Report unavailable optional integrations separately. Mandatory steps remain `BLOCKED` until satisfied |

## Windows Bundled Script Hints

Invoke bundled scripts explicitly on Windows: `bun` for `watch-pr`, `bash` for `log.sh`, and `node --disable-warning=ExperimentalWarning` for `statechart.ts`.

Windows agents may start in different default shells, such as `codex` in PowerShell and `claude` in Git Bash or MSYS. Spawning `pwsh` or `powershell` from Git Bash or MSYS inherits the MSYS `PATH`, so GNU `tar`, `find`, and `sort` still shadow `C:\Windows\System32` inside PowerShell and break `.ps1` or native Windows tool checks.

When running `.ps1` scripts or native Windows tool checks from Git Bash, MSYS, or any shell that may inherit MSYS `PATH`, invoke `.ps1` through `pwsh` or `powershell` and prepend `C:\Windows\System32` ahead of MSYS and Git Bash GNU tool directories in `PATH` (verify resolution with `where.exe tar` or `(Get-Command tar.exe).Source` if needed).

Report the executed shell and effective `C:\Windows\System32`-vs-MSYS `PATH` precedence when `PATH` shadowing occurs or a Windows `.ps1` or native tool gate fails or reruns. If a check fails only because `PATH` shadowing ran the wrong tool, rerun it with both the proper Windows shell and `C:\Windows\System32` first in `PATH`, and report that adjustment instead of a product failure.
