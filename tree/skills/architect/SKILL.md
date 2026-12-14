---
name: architect
description: "Sketch types, signatures, and module structure before code, then stay in the loop while implementation fills in. Use for /architect, 'architect this', 'design this', or non-trivial work where jumping to code would lock in the wrong shape."
disable-model-invocation: true
---

# Architect

Use only the adapter returned by the entry check. `codex-native` [Codex](../../docs/harness/codex.md), `claude-native` [Claude Code](../../docs/harness/claude.md), `antigravity-native` [Antigravity CLI](../../docs/harness/antigravity.md), or [Orca](../../docs/harness/orca.md) for `orca` and `catalog`. Its host isolation and dispatch rules take precedence.

Before writing code, trace every system the change touches, then sketch two different shapes for it (types, signatures, module boundaries) and pick the one where each piece of state has one owner, each task has one way to do it, and callers need to know least. Redesign instead of patching if workarounds repeat.

For a large or contested design, run the **arena** skill instead of sketching alone.
