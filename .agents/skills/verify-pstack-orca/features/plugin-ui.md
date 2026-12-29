# Validate Orca plugin manifest, worker, and UI panel

The Orca plugin (`orca-plugin.json`, `main.mjs`, `ui/panel.tsx`, `ui/prompts-panel.tsx`) exposes 10 panel handlers (`status`, `agent-models`, `sync`, `remove`, `save-routing`, `cleanup-legacy`, `prompts`, `targets`, `dispatch`, `open-guide`), three commands (`parkth1026-pstack.status`, `parkth1026-pstack.guide`, `parkth1026-pstack.prompts`), and one status bar item (`parkth1026-pstack`). `pstack setup` renders a bilingual (Chinese / English) single-page three-step flow (**1. Install** -> **2. Role Overrides** -> **3. Quick Start**) with Visual Guide launch; `pstack prompts` (`Mod+Alt+P`) provides an editable prompt workbench with live placeholder fill and active terminal/chat delivery. Orca CLI validates the manifest, static checks, UI component tests, and release entry.

## Sub-features

- `plugin-validate` checks `orca-plugin.json` schema, manifest version, command IDs, panel entry, and status bar item declaration.
- `plugin-check` runs static plugin compatibility and API checks on the repository.
- `plugin-ui-test` executes the Orca UI component test harness against `./ui` (`ui/panel.tsx`).
- `plugin-release-entry` verifies the release package entry metadata for distribution.
- `plugin-worker-unit` verifies `main.mjs` activation, `autoResyncIfNeeded`, status bar updates, async `detectAgents` / `listAgentModels` (with normalized `efforts` strings), commands, and all 10 panel handlers via Node tests.
- `guide-page-unit` runs `node --test test/guide-page.test.mjs`, which executes the real `guide/index.html` script against `startGuideServer` in the test DOM from `test/guide-dom.mjs`. It covers delivery modes, placeholders, copy and its failure message, save, language races, failed target refreshes, offline mode, corrupted storage, tabs, chapter rendering, filters, cross-category search hints, scene marks, chapter guides above the complete chapter text in Chinese and English, the in-chapter language switch, links to sections of other chapters in both languages, the readiness gate, and escaping. It does not cover layout, CSS, or a real browser.
- `guide-browser` runs `node .agents/skills/verify-pstack-orca/scripts/guide-browser.mjs`, which drives `guide/index.html` in real Chrome from disk and through `startGuideServer`. It covers network requests, themes, keyboard focus, contrast, diagram legibility, overflow from 320 to 1200 px, what fits on a 1280x800 screen, all 11 chapters in both languages, the in-chapter language switch, the chapter text measure, the narrow target bar and stacked mistakes, section navigation, and recovery when no target source answers. It needs `playwright-core` (global install or `PLAYWRIGHT_CORE`) and exits `2` when that is missing.

## How to get to it (user POV)

- Run `orca plugin validate . --json`, `orca plugin check . --json`, `orca plugin test ./ui --json`, and `orca plugin release-entry . --json` from the repository root.
- Run `node --test test/plugin-worker.test.mjs` for isolated worker unit tests.
- In Orca, open the **pstack setup** sidebar panel (`pstack-setup`, single-page **1. Install** / **2. Role Overrides** / **3. Quick Start** flow), click the `pstack` status bar item, or run `pstack: Show installed status`.

## Driving it with CLI

Preconditions:

- Run from the repository root with Node.js >= 22.
- A working `orca` CLI on `PATH` (or `$ORCA_CLI_COMMAND`) for `orca plugin ...` checks.
- An evidence folder under `.audit/verify-pstack-orca/<run-id>/`.

- **Validate plugin manifest.** Run `orca plugin validate . --json > "$EVIDENCE/plugin-validate.json" 2> "$EVIDENCE/plugin-validate.err"; echo "exit=$?" > "$EVIDENCE/plugin-validate.exit"`. Exit code is `0` and JSON reports a valid manifest (`id: "parkth1026-pstack-orca"`, `version: "0.7.1"`).
- **Run plugin static checks.** Run `orca plugin check . --json > "$EVIDENCE/plugin-check.json" 2> "$EVIDENCE/plugin-check.err"; echo "exit=$?" > "$EVIDENCE/plugin-check.exit"`. Exit code is `0` with no errors.
- **Run UI panel tests.** Run `orca plugin test ./ui --json > "$EVIDENCE/plugin-ui-test.json" 2> "$EVIDENCE/plugin-ui-test.err"; echo "exit=$?" > "$EVIDENCE/plugin-ui-test.exit"`. Exit code is `0`; `ui/panel.tsx` compiles and passes Orca's UI check.
- **Verify release entry.** Run `orca plugin release-entry . --json > "$EVIDENCE/plugin-release-entry.json" 2> "$EVIDENCE/plugin-release-entry.err"; echo "exit=$?" > "$EVIDENCE/plugin-release-entry.exit"`. Exit code is `0` with valid release metadata.
- **Run plugin worker unit tests.** Run `node --test test/plugin-worker.test.mjs > "$EVIDENCE/plugin-worker.txt" 2>&1; echo "exit=$?" > "$EVIDENCE/plugin-worker.exit"`. Exit code is `0`; all worker activation, `orcaLaunch`, async `agent-models`, status bar, and handler tests pass.
- **Run the guide in a real browser.** Run `node .agents/skills/verify-pstack-orca/scripts/guide-browser.mjs --out "$EVIDENCE/guide" > "$EVIDENCE/guide-browser.txt" 2>&1; echo "exit=$?" > "$EVIDENCE/guide-browser.exit"`. Exit code is `0` and every line starts with `PASS`. Exit code `2` means the check did not run. The script replaces the page clipboard, so a real system clipboard write stays unverified.
- **Proof.** Keep all six output files and exit files under `$EVIDENCE`. If `orca` is unavailable in the environment, record the `orca plugin ...` checks as unverified with the command failure output and do not claim UI or manifest validation passed.

## Gotchas

- `orca plugin ...` commands verify manifest, bundle, and UI component tests, not live sidebar rendering or mouse clicks inside a running Orca desktop window. Never mark live Orca UI interaction verified through CLI output alone.
- `main.mjs` probes `orca agent installed --json` and `orca agent models --agent <id> --worktree current --json` asynchronously (stripping `ELECTRON_RUN_AS_NODE` on launch, caching successful probes) and returns `[]` on installed-agent probe failure so `statusReport` falls back to `['claude', 'codex', 'antigravity']`.
- Do not point `main.mjs` handlers directly at the real user profile during manual verification; rely on `test/plugin-worker.test.mjs` or pass `--home "$HOME_DIR"` via `scripts/install.mjs`.
