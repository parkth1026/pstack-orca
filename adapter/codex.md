# Standalone Codex

Use this adapter only when the verified Codex entry returns `mode: codex-native`. It governs all nested skills, playbooks and roles in this session. An explicit request for another host, a particular unavailable model, or a cross-vendor judge cannot be met by substituting a local agent. Explain the limitation before starting that work.

## Original playbooks

Use these adapter rules before all upstream instructions. Use the verified release path for each skill. Keep resume notes under `.audit/` at the current project root. Never search chat stores across projects, force removal of worktrees or clear caches. Skip Cursor cloud services and automation.

## Local tasks

- Use the current Codex session and its native tools. No Orca executable, plugin, catalog, model file or setup is needed. Skip all catalog, Orca worker and Cursor-specific instructions. In user-facing examples write `$poteto-help` and `$poteto-mode`. A new task can start directly with `$poteto-mode <goal and acceptance check>`.
- Use only the verified absolute release from the installed entry. Before loading another bundled skill or role, run `node "<pstack>/runtime/check.mjs" codex <name>` or use `role:<name>` in the task directory. Verify the same release, mode and source. Stop on failure or ambiguity. Read the corresponding `skills/<name>/SKILL.md` or `agents/<name>.md` in that release. Resolve links from the file you read.
- For `control-cli` run the project's command in the local shell and record output and exit code. For UI use the project's verification instructions or an available browser tool. Report any untested surface. Use Codex planning and question tools where available.

## Delegation

- Map a playbook's `Task` to native `spawn_agent`. For a bug fix or feature, reproduce with a failing test in the main thread, delegate implementation to `agent_type="poteto-agent"`, wait for completion, review the diff and rerun the original command yourself. Use the registered `comment-sicko` for its named work. A delegate executes its brief only. It never starts the parent playbook.
- Check the requested role before dispatch. Use `fork_turns="none"` to start a fresh child, including in ephemeral sessions without stored history. Include the verified absolute paths, scope, constraints and acceptance check in its brief. Inherit the session model and effort by leaving both unset. Wait with the native wait tool. If a required delegate cannot start, report the failure before editing. Never report a direct edit as delegated.
- Stop before starting Arena or a comparison that needs a second vendor. Do not read Orca configuration or call another host. For `$setup-pstack` explain inheritance and how to start a local task. Change model or effort through Codex itself.

## Scope

Write new project skills under `.agents/skills/<name>/SKILL.md` at the current project root, and locate existing ones under `.agents/skills/`, `.claude/skills/` or `.cursor/skills/`. Edit an existing project skill in place only after approval. Never modify a bundled pstack skill in the release, write one to a user-level skill directory, or copy one into a project skill directory under its bundled name. A project customization of a bundled skill uses a distinct project-specific name under `.agents/skills/`. Use current project evidence, the current session's evidence and transcripts supplied for this workspace. Never scan global session stores across projects. Keep run logs and resume files under `.audit/` at the current project root. Reject links, traversal and unknown ownership. Never modify the installed release, host configuration or other agents' files. Recheck the entry on resume. Keep work local unless the user requests publication. Report unavailable cloud or automation steps without pretending they ran.
