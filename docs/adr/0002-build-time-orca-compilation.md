# ADR-0002 Compile Orca host bindings at build time

Accepted for the reversible Phase 1 pilot, 2026-12-30.

[ADR-0001](0001-orca-agent-cli.md) still governs dispatch. Select an Agent CLI and use Orca **Settings > Agents** defaults unless overridden. Keep installed workflows in Markdown. Use pure Node.js for compilation, with no Deno, new runtime dependencies or runtime control plane.

Preserve upstream responsibilities, triggers, ordering, authorization and verification requirements across Codex, Claude Code and Antigravity. Compile host-specific instructions in poteto-mode, Feature, Bug fix, Opening a PR, Shipping and poteto-help. Bundle the two control skills. Replace deslop and the skill authoring playbook. Keep the remaining playbooks upstream.

Both builders consume one snapshot of every bundled upstream input, including scripts, licenses, agents, metadata, README and recursive guide files. Compare its paths and SHA-256 hashes with [the input lock](../../scripts/upstream-hashes.json) before writing either output, even for tree-only builds. Normalize UTF-8 text to LF and keep binary bytes unchanged. Review additions, removals and changes before updating the lock. Translation hashes still track the English source of each Chinese chapter.

Validate the same emitted Markdown in builds and committed trees. Check the Orca adapter separately. Bind reviewed host instructions to their output path and surrounding paragraphs. Match exact spans, section boundaries and dropped blocks once each. Block drift, unused rules and missing targets before writing. Check generated names, links, pointers, pilot purity and independent non-author shipping verdicts. Regenerate the tree and guide together and verify with `--check`.

Keep [orca.md](../../adapter/orca.md) readable and runtime-only. This supersedes ADR-0001’s adapter line limit. Missing mandatory verification, independent review or authorization means `BLOCKED`. Stop the dependent step.

To roll back, revert the pilot commit and rebuild from the same pinned checkout. Host sync is a separate authorized action.
