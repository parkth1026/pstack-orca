# Validate Orca plugin manifest, worker, and UI panel

The only panel, `pstack setup`, has two views, Quick Start and Setup (Install and Role Overrides). Check that `orca-plugin.json` declares no additional capabilities, two commands (`parkth1026-pstack.status` and `parkth1026-pstack.guide`) and one status bar item. The seven panel handlers are `status`, `agent-models`, `sync`, `remove`, `save-routing`, `cleanup-legacy`, and `open-guide`.

## Sub-features

- `plugin-validate` checks `orca-plugin.json` schema, manifest version, command IDs, panel entry, and status bar item declaration.
- `plugin-check` runs static plugin compatibility and API checks on the repository.
- `panel-browser` runs `node .agents/skills/verify-pstack-orca/scripts/panel-browser.mjs`, which drives `ui/panel.html` in Playwright's Chromium headless shell under both of Orca's content security policies with a fake worker. It covers 304 exact commands across 62 commands, 14 examples, two languages and both prefixes, blanks, overlapping and failed copies, input methods, the keyboard, search ranking, guide navigation, recovery from errors, every Setup and Role Overrides action, presets, and overflow and contrast at 360 and 420 px. It needs `playwright-core` (global install or `PLAYWRIGHT_CORE`) and exits `2` when that is missing. Set `PANEL_CHECK` to run only matching checks.
- `panel-build` runs `node scripts/build-panel.mjs --check` and fails when `ui/panel.html` is older than its sources. `test/panel-build.test.mjs` and `test/panel-logic.test.mjs` cover the builder, catalog, blanks and presets.
- `plugin-test` runs `orca plugin test . --json` from the plugin root. It does not render an HTML panel.
- `plugin-release-entry` verifies the release package entry metadata for distribution.
- `plugin-worker-unit` verifies `main.mjs` activation, `autoResyncIfNeeded`, status bar updates, async `detectAgents` / `listAgentModels` (with normalized `efforts` strings), commands, and all seven panel handlers via Node tests.
- `theme-unit` runs `node --test test/theme.test.mjs`, which keeps the panel and guide on one palette, checks 4.5:1 contrast for each text color and surface, and rejects colors and serif fonts from the retired theme.
- `guide-page-unit` runs `node --test test/guide-page.test.mjs`, which executes the real `guide/index.html` script against `startGuideServer` in the test DOM from `test/guide-dom.mjs`. It covers placeholder previews, copy and its fallbacks, URL language and section changes, offline mode, corrupted storage, tabs, chapter rendering, filters, cross-category search hints, scene marks, chapter guides above the complete chapter text in Chinese and English, the in-chapter language switch, links to sections of other chapters in both languages, the readiness gate, and escaping. It does not cover layout, CSS, or a real browser.
- `guide-browser` runs `node .agents/skills/verify-pstack-orca/scripts/guide-browser.mjs`, which drives `guide/index.html` in Playwright's Chromium headless shell from disk and through `startGuideServer`. It covers network requests, themes, keyboard focus, contrast, diagram legibility, overflow from 320 to 1200 px, what fits on a 1280x800 screen, 38 skills including `/deslop` and `/pstack-autopilot`, 22 playbooks, 24 principles, all 11 chapters in both languages, the in-chapter language switch, the chapter text measure, stacked mistakes, section navigation, 44 px touch controls and all 25 templates. Both entry points must make zero API requests. It needs `playwright-core` (global install or `PLAYWRIGHT_CORE`) and exits `2` when that is missing.

## How to get to it (user POV)

- Run `orca plugin validate . --json`, `orca plugin inspect . --json`, `orca plugin check . --json`, `orca plugin test . --json`, and `orca plugin release-entry . --json` from the repository root.
- Run `node --test test/plugin-worker.test.mjs` for isolated worker unit tests.
- In Orca, open the **pstack setup** sidebar panel (`pstack-setup`, **Quick Start** and **Setup** views), click the `pstack` status bar item, or run `pstack: Show installed status`.

With a host installed and no conflicts, check that the panel opens on Quick Start. With no host, legacy files or an invalid routing block, it opens on Setup. In Quick Start, check the counts of 14 tasks, 38 skills and 24 principles. Search for `修bug`, `pr`, `I'm going to bed`, `/deslop`, `委派` and a missing term. At 360 and 420 px, check that the limits stay in one right-hand column and the command bar stays at the bottom. Fill in a blank, switch between `/` and `$`, copy the command and paste it into a scratch editor. Switch language and open the Visual Guide twice. Check tab reuse, the requested language and the same reading and copying behavior as the standalone `guide/index.html`.

## Driving it with CLI

Preconditions:

- Run from the repository root with Node.js >= 22.
- A working `orca` CLI on `PATH` (or `$ORCA_CLI_COMMAND`) for `orca plugin ...` checks.
- An evidence folder under `.audit/verify-pstack-orca/<run-id>/`.

- **Validate plugin manifest.** Run `orca plugin validate . --json > "$EVIDENCE/plugin-validate.json" 2> "$EVIDENCE/plugin-validate.err"; echo "exit=$?" > "$EVIDENCE/plugin-validate.exit"`. Exit code is `0` and JSON reports a valid manifest (`id: "parkth1026-pstack-orca"`, `version: "0.7.1"`).
- **Run plugin static checks.** Run `orca plugin check . --json > "$EVIDENCE/plugin-check.json" 2> "$EVIDENCE/plugin-check.err"; echo "exit=$?" > "$EVIDENCE/plugin-check.exit"`. Exit code is `0` with no errors.
- **Run the panel in a real browser.** Run `node .agents/skills/verify-pstack-orca/scripts/panel-browser.mjs --out "$EVIDENCE/panel" > "$EVIDENCE/panel-browser.txt" 2>&1; echo "exit=$?" > "$EVIDENCE/panel-browser.exit"`. Exit code is `0` and the final count shows that all checks passed. Exit code `2` means the checks did not run.
- **Run the plugin tests.** Run `orca plugin test . --json > "$EVIDENCE/plugin-test.json" 2> "$EVIDENCE/plugin-test.err"; echo "exit=$?" > "$EVIDENCE/plugin-test.exit"`. Exit code is `0`.
- **Verify release entry.** Run `orca plugin release-entry . --json > "$EVIDENCE/plugin-release-entry.json" 2> "$EVIDENCE/plugin-release-entry.err"; echo "exit=$?" > "$EVIDENCE/plugin-release-entry.exit"`. Exit code is `0` with valid release metadata.
- **Run plugin worker unit tests.** Run `node --test test/plugin-worker.test.mjs > "$EVIDENCE/plugin-worker.txt" 2>&1; echo "exit=$?" > "$EVIDENCE/plugin-worker.exit"`. Exit code is `0`; all worker activation, `orcaLaunch`, async `agent-models`, status bar, and handler tests pass.
- **Run the guide in a real browser.** Run `node .agents/skills/verify-pstack-orca/scripts/guide-browser.mjs --out "$EVIDENCE/guide" > "$EVIDENCE/guide-browser.txt" 2>&1; echo "exit=$?" > "$EVIDENCE/guide-browser.exit"`. Exit code is `0` and the final count shows that all checks passed. Exit code `2` means the check did not run. The script replaces the page clipboard, so a real system clipboard write stays unverified.
- **Proof.** Keep all seven output files and exit files under `$EVIDENCE`. If `orca` is unavailable in the environment, record the `orca plugin ...` checks as unverified with the command failure output and do not claim UI or manifest validation passed.

## Gotchas

- `orca plugin ...` commands verify the manifest and bundle, not the panel. `panel-browser` uses a fake worker, so it proves neither the real sidebar nor a system clipboard write. Never mark live Orca UI interaction verified through either.
- `main.mjs` probes `orca agent installed --json` and `orca agent models --agent <id> --worktree current --json` asynchronously (stripping `ELECTRON_RUN_AS_NODE` on launch, caching successful probes) and returns `[]` on installed-agent probe failure so `statusReport` falls back to `['claude', 'codex', 'antigravity']`.
- Do not point `main.mjs` handlers directly at the real user profile during manual verification; rely on `test/plugin-worker.test.mjs` or pass `--home "$HOME_DIR"` via `scripts/install.mjs`.
