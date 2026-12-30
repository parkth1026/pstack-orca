---
name: deslop
description: Remove AI-generated code slop and match local style before committing.
---

# Remove AI code slop

Review the task diff against its agreed base ref with `git diff <base>...HEAD`. For uncommitted work use `git diff HEAD` and inspect new files reported by `git status --short`. Include both when applicable. Limit edits to changes introduced by this task.

- Remove redundant narration and comments inconsistent with local style. Keep constraint comments and list them for `comment-sicko`.
- Remove unnecessary defensive checks and try/catch blocks on trusted paths.
- Fix casts to `any` used to bypass type errors.
- Simplify deep nesting with early returns where clearer.
- Match surrounding code and remove other generated boilerplate.

Keep edits focused. Preserve behavior unless fixing a clear bug. Check the resulting diff, rerun affected tests and summarize in one to three sentences.
