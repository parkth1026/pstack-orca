# Configure CLI routing and cross-vendor judge

`scripts/install.mjs save-routing` persists the 3-field CLI routing configuration (`worker`, `reviewers`, `judge`) in `<home>/.config/pstack-orca/config.json`. `scripts/routing.mjs` validates agent IDs and resolves Arena's two-step cross-vendor judge rule without modifying Orca **Settings > Agents**.

## Sub-features

- `routing-save` persists valid `worker`, `reviewers`, and `judge` values and deduplicates `reviewers`.
- `routing-validation` rejects malformed agent IDs, non-array `reviewers`, or unsupported fields with `code: "invalid_config"`.
- `routing-cross-vendor-judge` resolves `judge: "auto"` via single-vendor catalog acceptance (step 1) or multi-vendor `listingNamesConfiguredModel === true` plus unique `isDefault === true` (step 2), failing closed when ambiguous or same-vendor.

## How to get to it (user POV)

- Run `node scripts/install.mjs save-routing --worker <current|agent-id> --reviewers <csv> --judge <auto|agent-id> [--home <dir>] [--json]` in a terminal.
- In Orca, edit `worker`, `reviewers`, and `judge` in the **pstack setup** sidebar panel (`pstack-setup`) and click **Save routing**, or invoke `/setup-pstack` (`$setup-pstack` in Codex).

## Driving it with CLI

Preconditions:

- Run from the repository root with Node.js >= 22.
- Create a scratch home: `HOME_DIR=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")`.
- An evidence folder under `.audit/verify-pstack-orca/<run-id>/`.

- **Save valid routing.** Run `node scripts/install.mjs save-routing --home "$HOME_DIR" --worker codex --reviewers claude,antigravity,claude --judge auto --json > "$EVIDENCE/routing-save.json"`. Exit code is `0`; JSON has `ok: true` and `routing: { worker: "codex", reviewers: ["claude", "antigravity"], judge: "auto" }` (duplicate `claude` removed). Readback: `node scripts/install.mjs status --home "$HOME_DIR" --json` returns the same `routing` object, and `<HOME_DIR>/.config/pstack-orca/config.json` contains those exact fields.
- **Reset to defaults.** Run `node scripts/install.mjs save-routing --home "$HOME_DIR" --worker current --judge auto --json > "$EVIDENCE/routing-default.json"`. Exit code is `0`; `routing` is `{ worker: "current", reviewers: [], judge: "auto" }`.
- **Reject invalid agent IDs.** Run `node scripts/install.mjs save-routing --home "$HOME_DIR" --worker "Bad_ID" --judge auto --json > "$EVIDENCE/routing-invalid.json"; echo "exit=$?" > "$EVIDENCE/routing-invalid.exit"`. Exit code is `1`; JSON has `ok: false` and `code: "invalid_config"`. Readback: `config.json` still holds the previous valid routing.
- **Verify two-step cross-vendor judge logic.** Run `node --test test/routing.test.mjs > "$EVIDENCE/routing-tests.txt" 2>&1; echo "exit=$?" > "$EVIDENCE/routing-tests.exit"`. Exit code is `0`; tests cover `validateRouting`, `inferModelVendor`, `resolveCatalogVendor` (single-vendor catalog vs multi-vendor `listingNamesConfiguredModel` + unique `isDefault`), and `selectCrossVendorJudge`.
- **Live Orca catalog check (when Orca CLI is installed).** Run `orca agent installed --json` and `orca agent models --agent <judge> --worktree current --json` to inspect live catalogs. If `orca` is unavailable, record live catalog resolution as unverified with the failed check output rather than faking a catalog.
- **Proof.** Keep `routing-save.json`, `routing-invalid.json`, `routing-tests.txt`, the saved `config.json`, and exit files under `$EVIDENCE`.

## Gotchas

- `save-routing` requires `--worker` and `--judge`; omitting either fails with `code: "invalid_config"`. Omitting `--reviewers` sets `reviewers: []` (runtime fallback to other installed first-class CLIs).
- Valid agent IDs match `^[a-z0-9]+(?:-[a-z0-9]+)*$` (plus `"current"` for `worker` and `"auto"` for `judge`).
- Model and effort fields are intentionally excluded from `config.json`; passing extra keys to `validateRouting` returns `invalid_config`. Model and effort remain in Orca **Settings > Agents**.
- When `--home` is omitted and `XDG_CONFIG_HOME` is set, `install.mjs` reads and writes `$XDG_CONFIG_HOME/pstack-orca/config.json`; passing `--home` always uses `<home>/.config/pstack-orca/config.json`.
