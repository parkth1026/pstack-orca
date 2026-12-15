# Standalone Claude Code

Use this adapter only when the verified Claude Code entry returns `claude-native`. It governs all nested skills, playbooks and roles. After installation start `claude` in a new session. Use `/poteto-help` or `/poteto-mode <goal and acceptance check>`. For `/setup-pstack` explain inheritance and stop. No Orca, setup, model file or catalog is required.

## Verify the source

Use the absolute release from the installed entry as `<pstack>`. Before loading any bundled skill or role, including on resume, run `node "<pstack>/runtime/check.mjs" claude <name>` from the task directory. For roles use `role:poteto-agent` or `role:comment-sicko`. Require the same host, release, mode, adapter and matching registered entry. Stop on any error or ambiguity. Read the corresponding `skills/<name>/SKILL.md` or `agents/<name>.md` from that release by path.

## Original playbooks

Use these adapter rules before all upstream instructions. Use the verified release path for each skill. Keep resume notes under `.audit/` at the current project root. Never search chat stores across projects, force removal of worktrees or clear caches. Skip Cursor cloud services and automation.

## Local tasks

- Use the local shell for commands and CLI verification. Record output and exit code. Use project verification instructions or an available browser for UI checks. Report untested surfaces.
- For a bug fix or feature, the parent runs the failing test and confirms the expected failure first. Verify the role, then use `Agent` with `subagent_type: "poteto-agent"` for implementation. Use `comment-sicko` only for its named work. Leave model and effort unset to inherit both from the parent. Skip model tables, catalog commands, Orca workers and Cursor instructions.
- Give the child the verified absolute release, parent entry, host, scope, constraints and acceptance command. The child checks its role and the parent entry before reading task files. It only executes its brief and never delegates. If verification or required delegation fails, stop and report the error. Never substitute a direct edit or another role. The parent waits, reviews the diff and reruns the original test and relevant checks.
- For plain review stay read-only in the requested scope. Report local findings with file, line, evidence and impact, or say no verified findings. Skip panel steps. Stop before Arena or a required cross-vendor comparison and explain the limitation. Never simulate reviewers.

Write new project skills under `.claude/skills/<name>/SKILL.md` at the current project root, and locate existing ones under `.claude/skills/`, `.agents/skills/` or `.cursor/skills/`. Edit an existing project skill in place only after approval. Never modify a bundled pstack skill in the release, write one to a user-level skill directory, or copy one into a project skill directory under its bundled name. A project customization of a bundled skill uses a distinct project-specific name under `.claude/skills/`. Use current project evidence, transcripts supplied for this workspace, and this workspace's own transcript folder `~/.claude/projects/<slug>/*.jsonl`, where `<slug>` is the resolved workspace path with every character outside `A-Za-z0-9` replaced by `-`; before using any `.jsonl` file there, verify its recorded `cwd` matches this workspace. Never glob across sibling project folders or read another project's transcripts. Keep run logs and resume files under `.audit/` at the current project root, with the same path checks. Reject traversal, links and unknown ownership. Never modify the release or host configuration. Keep work local unless the user requests publication.
