---
name: setup-pstack
description: Configure pstack-orca role routing overrides in the active config.json. Use for /setup-pstack or changing code, judgment, swarm, reviewers, or judge overrides.
disable-model-invocation: true
---

# Setup pstack

In Orca, read [orca.md](../poteto-mode/orca.md) first; its tool, path, and dispatch mappings take precedence.

pstack-orca works out of the box with Orca **Settings > Agents** defaults (`routing: {}`). Optional sparse overrides live in `$XDG_CONFIG_HOME/pstack-orca/config.json` when set, otherwise `~/.config/pstack-orca/config.json`, across five role keys: `code`, `judgment`, `swarm`, `reviewers`, and `judge`.

## Steps

1. Open **pstack setup** in the Orca sidebar to sync hosts (**1. Install**), configure optional per-role overrides or apply the upstream **pstack presets** (`large` / `medium` / `small`) in **2. Role Overrides**, and copy starter prompts from **3. Quick Start**, or edit the active `config.json` directly.
2. Leave `routing` as `{}` to use Orca **Settings > Agents** defaults for every role, or add overrides only for the roles you want to change.
3. Single roles (`code`, `judgment`, `swarm`) take one seat `{ "agent": "<cli>", "model"?: "<id>", "effort"?: "<level>" }` or an ordered primary + backup array of seats (`effort` requires `model`).
4. Panel roles: `reviewers` takes a non-empty array of parallel slots where each slot is one seat or an ordered `[primary, backup, ...]` fallback array; `judge` takes an ordered non-empty array of seats `[{ "agent": "<cli>", "model"?: "<id>", "effort"?: "<level>" }]`. Omitting `reviewers` picks the other installed first-class CLIs; omitting `judge` runs the cross-vendor check in `orca.md`.
5. From a plugin checkout, run `node scripts/install.mjs save-routing --routing-file routing.json` to apply overrides or `node scripts/install.mjs save-routing --reset` to restore all defaults.
6. Changes in the panel save immediately and never modify Orca **Settings > Agents**. Any role can be individually reset to default.

### 7. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof (a `verify-*` skill, or an existing harness). If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with /create-verification-skill." On yes, invoke `/create-verification-skill` (resolves wherever pstack is installed: workspace, user, or plugin). On no, move on without pushing.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill (a project skill that runs a model checker, a proof, or another verifier against the code). If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with /create-formal-verification-skill." On yes, invoke `/create-formal-verification-skill` (resolves wherever pstack is installed: workspace, user, or plugin). On no, move on without pushing.
