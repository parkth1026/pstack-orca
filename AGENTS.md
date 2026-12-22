## Agent skills

### Issue tracker

GitHub Issues (`parkth1026/pstack-orca`, via `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.

Before changing Orca delegation, role prompts, model defaults or the upstream revision, read [ADR-0001](./docs/adr/0001-orca-agent-cli.md). Preserve upstream workflows. Route by agent CLI, keep role instructions independent of model selection and respect Orca's per-CLI defaults.
