# Configure sparse 5-role routing and cross-vendor judge

`scripts/install.mjs save-routing` persists sparse 5-role routing overrides (`code`, `judgment`, `swarm`, `reviewers`, `judge`) in `<home>/.config/pstack-orca/config.json`, where `{}` means Orca **Settings > Agents** defaults. `scripts/routing.mjs` validates seats (`{ agent, model?, effort? }`, `effort` requires `model`), migrates legacy 3-field inputs fail-closed, and resolves Arena's model-aware ordered cross-vendor `judge` rule without modifying Orca **Settings > Agents**.

## Sub-features

- `routing-save` persists valid sparse overrides (`--routing-file`, `--reset`, or legacy `--worker`/`--reviewers`/`--judge` flags), supports per-slot reviewer fallback chains (`[{ agent }, [{ agent }, { agent }]]`), and omits unoverridden roles.
- `routing-validation` rejects malformed agent IDs, `effort` without `model`, mixed legacy/new keys, empty list roles, or unsupported fields with `code: "invalid_config"`, leaving `config.json` unchanged.
- `routing-corruption-preservation` runs with `{}` and surfaces `routingError` in `status` when `routing` was manually corrupted on disk, preserving the raw corrupted field across `sync` and `remove` until overwritten by `save-routing`.
- `routing-cross-vendor-judge` evaluates ordered `judge` seats (`resolvedModel || model` first when `model` is set, two-step catalog check when `model` is omitted), falls back to auto cross-vendor selection when exhausted, and fails closed rather than picking a same-vendor default.

## How to get to it (user POV)

- Run `node scripts/install.mjs save-routing --routing-file <path> [--home <dir>] [--json]` or `--reset` in a terminal (legacy `--worker <current|agent-id> --reviewers <csv> --judge <auto|agent-id>` also works, but cannot be mixed with `--routing-file` or `--reset`).
- In Orca, open the **pstack setup** sidebar panel (`pstack-setup`, **Setup** view, **Role Overrides** section) where changes save immediately, or invoke `/setup-pstack` (`$setup-pstack` in Codex).

## Driving it with CLI

Preconditions:

- Run from the repository root with Node.js >= 22.
- Create a scratch home: `HOME_DIR=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")`.
- An evidence folder under `.audit/verify-pstack-orca/<run-id>/`.

- **Save valid sparse routing.** Write `{"code":{"agent":"codex","model":"gpt-5.4","effort":"high"},"reviewers":[{"agent":"codex"},[{"agent":"antigravity"},{"agent":"claude"}]]}` to `$EVIDENCE/routing.json` and run `node scripts/install.mjs save-routing --home "$HOME_DIR" --routing-file "$EVIDENCE/routing.json" --json > "$EVIDENCE/routing-save.json"`. Exit code is `0`; JSON has `ok: true` and preserves only the overridden roles (including per-slot `reviewers` fallback chains). Readback: `node scripts/install.mjs status --home "$HOME_DIR" --json` returns the same `routing` object.
- **Reset to defaults.** Run `node scripts/install.mjs save-routing --home "$HOME_DIR" --reset --json > "$EVIDENCE/routing-default.json"`. Exit code is `0`; `routing` is `{}`.
- **Verify legacy flag migration.** Run `node scripts/install.mjs save-routing --home "$HOME_DIR" --worker codex --reviewers claude,antigravity,claude --judge auto --json > "$EVIDENCE/routing-legacy.json"`. Exit code is `0`; `routing` converts to `{ code: { agent: "codex" }, judgment: { agent: "codex" }, swarm: { agent: "codex" }, reviewers: [{ agent: "claude" }, { agent: "antigravity" }] }`.
- **Reject invalid routing.** Write `{"code":{"agent":"codex","effort":"high"}}` to `$EVIDENCE/bad-routing.json` and run `node scripts/install.mjs save-routing --home "$HOME_DIR" --routing-file "$EVIDENCE/bad-routing.json" --json > "$EVIDENCE/routing-invalid.json"; echo "exit=$?" > "$EVIDENCE/routing-invalid.exit"`. Exit code is `1`; JSON has `ok: false` and `code: "invalid_config"`. Readback: `config.json` still holds the previous valid routing.
- **Verify model-aware cross-vendor judge logic.** Run `node --test test/routing.test.mjs > "$EVIDENCE/routing-tests.txt" 2>&1; echo "exit=$?" > "$EVIDENCE/routing-tests.exit"`. Exit code is `0`; tests cover `validateRouting`, legacy fail-closed migration, `inferModelVendor`, `resolveCatalogVendor`, and ordered `selectCrossVendorJudge`.
- **Live Orca catalog check (when Orca CLI is installed).** Run `orca agent installed --json` and `orca agent models --agent <judge> --worktree current --json` to inspect live catalogs. If `orca` is unavailable, record live catalog resolution as unverified with the failed check output rather than faking a catalog.
- **Proof.** Keep `routing-save.json`, `routing-default.json`, `routing-legacy.json`, `routing-invalid.json`, `routing-tests.txt`, the saved `config.json`, and exit files under `$EVIDENCE`.

## Gotchas

- `effort` without `model` fails with `code: "invalid_config"`; selecting a `model` without `effort` (`{ agent, model }`) is valid.
- Valid agent IDs match `^[a-z0-9]+(?:-[a-z0-9]+)*$`.
- Mixing `--routing-file`, `--reset`, and legacy `--worker`/`--reviewers`/`--judge` flags fails with `code: "invalid_config"`.
- When `--home` is omitted and `XDG_CONFIG_HOME` is set, `install.mjs` reads and writes `$XDG_CONFIG_HOME/pstack-orca/config.json`; passing `--home` always uses `<home>/.config/pstack-orca/config.json`.
