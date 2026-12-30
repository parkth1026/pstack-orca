### Authoring or modifying a skill

**You own the skill's voice.**

1. Write the canonical project skill at `.agents/skills/<name>/SKILL.md`. Start with YAML frontmatter between `---` lines. Set `name` to the folder name and `description` to the action and when to invoke it. For Claude Code, add a pointer at `.claude/skills/<name>/SKILL.md` with matching frontmatter and direct it to read `../../../.agents/skills/<name>/SKILL.md` relative to the pointer.
2. State the inputs, ordered actions, authorization boundaries, stop conditions and proof of completion. Keep only instructions that change decisions. Match tone to scope. Follow [encode-lessons-in-structure](../../principle-encode-lessons-in-structure/SKILL.md) and point to source definitions such as types, READMEs and configuration. Link to other skills by path. An existing user-installed `writing-for-agents` can help edit prose. It is optional.
3. Validate both entry points, frontmatter, referenced files and cross-skill links. Run test cases for structural changes, including a failure path. Subjective wording alone needs no structural test.
4. Run **Opening a PR** within the task's authorization.

Propose a new skill when the same uncaptured workflow recurs.

**Reply:** summary of the skill, key design decisions and validation notes.
