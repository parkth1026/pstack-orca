# pstack in Orca

Minimal adapter for running pstack inside Orca. Keep upstream workflows and principles intact; apply the mappings below wherever a skill names Cursor-only tools, paths, or model rules.

## Orca CLI and Config

Resolve the Orca executable once per session: `$ORCA_CLI_COMMAND` when set, `orca-dev` in a dev checkout, `orca-ide` on Linux outside an Orca terminal, or `orca` otherwise.

Read role routing from `~/.config/pstack-orca/config.json`. Read only the `routing` block at the top and stop at `installed`, which is a large file manifest that you do not need:

```json
{ "routing": { "worker": "current", "reviewers": [], "judge": "auto" } }
```

- `worker`: `"current"` (spawn a fresh Orca worker or native `poteto-agent` subagent on this session's CLI; never substitute lead-session edits) or an Orca agent ID.
- `reviewers`: explicit agent ID list, or `[]` to pick the other installed first-class CLIs (`claude`, `codex`, `antigravity`). This list replaces both the `arena runners` and `interrogate reviewers` lines. Start one worker per entry, including an entry for the lead session's own CLI, and never pick a subset. If an installed reviewer must be skipped (e.g. quota limit), state why explicitly in the reply. `/arena` needs at least two candidates. If fewer are available, add candidates on the lead session's CLI until there are two, and say so.
- `judge`: `"auto"` (cross-vendor check below) or an explicit agent ID.

Omit `--model` and `--effort` on routine `worker-start` calls so Orca **Settings > Agents** defaults apply. Pass `--model` or `--effort` only when the user explicitly requests them for the current turn; never edit `config.json` or Orca settings.

## Dispatching Work and Injecting Roles

The lead session owns planning, delegation, review, and verification. Keep read-only lookups on your own native subagent tool (using native roles under `~/.codex/agents/`, `~/.gemini/config/agents/`, or `~/.claude/agents/` when installed). Delegate implementation edits in `feature`, `refactoring`, `bug-fix`, and multi-file `autonomous-run` tasks to `poteto-agent` (via `orca orchestration worker-start`, or a native `poteto-agent` subagent when `worker` is `"current"` and work stays on the current CLI); never silently write repo code directly in the lead session. If delegation cannot start, report why and stop that step. Use Orca workers for cross-CLI work, edits, reviews, and Arena candidates:

```sh
orca orchestration worker-start --environment local --agent <cli> --worktree <current|new-child> --task-title "<slug>" --spec-file <abs-path> --json
```

Use `--worktree current` for single-owner serial edits or narrow reads; use `--worktree new-child` for parallel writers, Arena candidates, or isolated verification; never use `--worktree new-top-level`.

Write `<abs-path>` with this unified template (line 1 is mandatory):

```markdown
Read <skillsDir>/poteto-mode/worker.md before anything else.
<role block below>

Goal: <goal and concrete acceptance check>
Scope: <absolute paths to files or directory>
```

- `poteto-agent` (coding, fixes, refactors, prose): `Role: poteto-agent. Read <skillsDir>/poteto-mode/poteto-agent.md, <skillsDir>/poteto-mode/orca.md, and <skillsDir>/poteto-mode/SKILL.md in full (including its Principles index) before editing. Read leaf principle-* skills only when applied.`
- `comment-sicko` (`no-comments`): inline the body of `<skillsDir>/poteto-mode/comment-sicko.md` (frontmatter stripped) once, plus the explicit file scope. Never edit application code.
- `generalPurpose` (`swarm`, `interrogate`, `arena`): goal, absolute grounding paths, and read-only rules when applicable.

Verify worker output directly with `git diff` and by rerunning tests yourself. Outside Orca, run native Markdown skills and roles directly and note that cross-CLI steps require Orca.

## Arena Phase C: `judge: "auto"` Cross-Vendor Check

Before spawning the Arena judge, run `orca agent models --agent <judge> --worktree current --json` (iterate installed candidates excluding the lead vendor when `judge` is `"auto"`):

1. **Single-vendor catalog**: If `models` is non-empty and every model (`resolvedModel || id`) belongs to one known vendor (e.g., `claude` → Anthropic, `codex` → OpenAI), accept that vendor immediately even when `listingNamesConfiguredModel` is `false` and all `isDefault` flags are `false`.
2. **Multi-vendor catalog** (e.g., `antigravity`, `opencode`, `dsh`): Require `listingNamesConfiguredModel === true` and exactly one model with `isDefault === true` whose vendor is known and differs from the lead session's vendor. Otherwise stop and ask the user to set an explicit `judge` (and model if needed); never silently proceed.

Match vendors by family (`claude`/`opus`/`sonnet`/`haiku`/`fable` → Anthropic; `gpt`/`o1`/`o3`/`o4`/`codex` → OpenAI; `gemini` → Google; `grok` → xAI; `deepseek` → DeepSeek). Two CLIs may share one vendor.

## Orca Guardrails

1. **Manual skills in Claude Code**: Never call Claude Code's built-in `Skill` tool for manual (`disable-model-invocation: true`) pstack skills; read `<skillsDir>/<name>/SKILL.md` directly. In user replies, write `$name` for Codex and `/name` elsewhere.
2. **Read-only reviewers and judges**: Orca workers are not sandboxed read-only. State `Do not edit, create, or delete files.` in `--spec-file` and run `git status` after `worker_done`. Report any unexpected changes. This rule does not cover `/arena` candidates or `/interrogate` adversaries. They write, so give each one its own `new-child` worktree and tell it to edit only there.
3. **Multi-worker fan-out**: Call `orca orchestration run-create --environment local --objective "<goal>"` first, launch independent workers (up to 4 at once), and end your turn (never poll or sleep). Queue any extra workers and start the next one when a running worker finishes. When inspecting exact commands or output beyond the summary, run `orca orchestration worker-read --dispatch <dispatchId> --source auto`.
4. **Worktree cleanup and failed starts**: Remove child worktrees you created with `orca worktree rm --worktree "id:<repoId>::<path>" --delete-branch`. If `worker-start` fails or stalls before launch, clean it up with `orca orchestration worker-release` per `orca skills get orchestration`.
5. **Pre-commit and reply gates**: Before `git commit` or final review, run `deslop` and spawn `comment-sicko` (native subagent or Orca worker) on the diff. In the final reply, name each leaf `principle-*` skill you read that changed a decision.

## Tool and Non-Dispatch Mappings

| Cursor | Orca |
| --- | --- |
| `Task` (edit, review, judge) | `orca orchestration worker-start` with `--spec-file` above |
| `Task` (read-only search) | Native subagent tool, or search directly in this turn |
| `AskQuestion` / todolist | Host native question or todo tool; otherwise plain text |
| `control-ui` / `control-cli` | Project `verify-*` skill (`.agents/skills/` or `.claude/skills/`) first; else `orca-cli` (embedded browser / terminal) or `orca-computer-use` for native windows |
| Project skills (`.cursor/skills/`) | Write canonical skills to `.agents/skills/<name>/SKILL.md`; add a `.claude/skills/<name>/SKILL.md` pointer or mirror when using Claude Code |
| Transcripts (`agent-transcripts/`) | Current workspace only: `orca orchestration worker-read --source auto`, `orca worktree ps --json` plus `orca agent read`, or current-workspace local logs. Never scan other projects |
| `environment: "cloud"` / `cloud_base_branch` | `--worktree new-child --name <slug> --base-branch <ref>` (Git worktrees only; omit for folder workspaces) |
| `resume` / `file_attachments` | `orca orchestration send --to dispatch:<id> --subject "<topic>" --body "<msg>"`; list absolute paths in `--spec-file` |
| `worktree-cleanup` | Override safely: `orca worktree list --json`, `orca worktree ps --json`, and `orca worktree rm`. Never run `git worktree remove --force` or `worktree-audit.sh` Cursor transcript scans |
| `create-skill` / `/deslop` | Draft `SKILL.md` directly per `authoring-a-skill.md`; read `<skillsDir>/deslop/SKILL.md` |
| `/loop` | Host native loop (Claude `/loop`, Antigravity `schedule`); otherwise finish one turn and give the continuation prompt |
| Cursor Automations / Bugbot / cloud agent | Write `Skipped in Orca: <step>. <reason>.` and continue. Treat existing GitHub PR Bugbot threads as normal review comments |

## Windows Bundled Script Hints

Invoke bundled skill scripts explicitly on Windows: `bun` for `watch-pr`, `bash` for `log.sh`, and `node --disable-warning=ExperimentalWarning` for `statechart.ts`.
