---
name: setup-pstack
description: Configure pstack-orca CLI routing in ~/.config/pstack-orca/config.json. Use for /setup-pstack or changing worker, reviewer, or judge CLIs.
disable-model-invocation: true
---

# Setup pstack

In Orca, read [orca.md](../poteto-mode/orca.md) first; its tool, path, and dispatch mappings take precedence.

pstack-orca delegates model and effort choices to Orca **Settings > Agents**. Configuration lives in `~/.config/pstack-orca/config.json` with three CLI routing fields: `worker`, `reviewers`, and `judge`.

## Steps

1. Open **pstack setup** in the Orca sidebar to sync hosts (`codex`, `antigravity`, `claude`) and edit routing, or edit `~/.config/pstack-orca/config.json` directly.
2. Set `routing.worker` to `"current"` or a specific Orca agent ID.
3. Set `routing.reviewers` to a list of Orca agent IDs, or `[]` to use the other installed first-class CLIs at runtime.
4. Set `routing.judge` to `"auto"` (runs the two-step cross-vendor check in `orca.md`) or an explicit Orca agent ID.
5. From a plugin checkout, you can also run `node scripts/install.mjs save-routing --worker current --reviewers claude,antigravity --judge auto`.
6. Save the configuration. Do not pass `--model` or `--effort` unless overriding for a single turn.

### 7. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof (a `verify-*` skill, or an existing harness). If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with /create-verification-skill." On yes, invoke `/create-verification-skill` (resolves wherever pstack is installed: workspace, user, or plugin). On no, move on without pushing.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill (a project skill that runs a model checker, a proof, or another verifier against the code). If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with /create-formal-verification-skill." On yes, invoke `/create-formal-verification-skill` (resolves wherever pstack is installed: workspace, user, or plugin). On no, move on without pushing.
