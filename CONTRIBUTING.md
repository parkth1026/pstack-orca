# Contributing to pstack for Orca

## Verify a change

Use Node.js 22+, Python 3 with Pillow for image decoding, and the Orca CLI. Run from the repository root.

```sh
python -m pip install Pillow==12.3.0
node scripts/verify.mjs
node scripts/verify.mjs --json
node scripts/verify-store-readiness.mjs --strict-orca --json
```

Run the strict store check on a clean commit. It checks the tracked files, store images, docs, Node tests and all five Orca commands. Without `--strict-orca`, an absent CLI is reported as skipped. `verify.mjs` also runs the panel in Playwright's Chromium headless shell and reports `panel-browser` as skipped when `playwright-core` is missing. See the [release checklist](docs/release-checklist.md).

Run individual checks directly to diagnose failures.

```sh
node --test test/*.test.mjs
node scripts/build-panel.mjs --check
node .agents/skills/verify-pstack-orca/scripts/panel-browser.mjs
node .agents/skills/verify-pstack-orca/scripts/guide-browser.mjs
orca plugin validate . --json
orca plugin inspect . --json
orca plugin check . --json
orca plugin test . --json
orca plugin release-entry . --json
```

Test the bundled Bun tools in a separate checkout so installed dependencies stay out of the release tree. The builder uses `.spec.ts` for Bun discovery outside Orca's Node suite. Verify that all three files run.

```sh
cd tree/skills/poteto-mode/scripts
bun install --frozen-lockfile
bun run typecheck
bun test watch-pr
```

## Browser setup

The guide check and store renderer use Playwright's Chromium headless shell. Set `PLAYWRIGHT_CORE` to the absolute path of a `playwright-core` package directory, or use a local or global installation. The launcher also looks inside a global `@playwright/cli` installation. Run `npx playwright install chromium` with the matching Playwright version. Keep `PLAYWRIGHT_BROWSERS_PATH` the same for installation and verification.

Launch browsers only through `scripts/browser.mjs`. It never starts the installed Chrome or Edge, because Chromium 153 and later test an empty Windows password on each new profile and can [lock the account](https://issues.chromium.org/issues/541310282).

## Change the setup panel

Edit `ui/template.html` or the `ui/*.mjs` modules, then rebuild `ui/panel.html` and check both pages.

```sh
node scripts/build-panel.mjs
node .agents/skills/verify-pstack-orca/scripts/panel-browser.mjs
node .agents/skills/verify-pstack-orca/scripts/guide-browser.mjs
```

Set `PANEL_CHECK` to part of a check name to run only the matching checks, and pass `--out <dir>` to keep screenshots. The checks load the page under Orca's content security policies with a fake worker. `orca plugin check` and `orca plugin test` do not render an HTML panel. Check a live Orca window by hand before a release.

## Regenerate the store images

Follow [Browser setup](#browser-setup) first. The renderer uses Playwright's bundled PNG codec. The approved cover used Chrome 159 on Windows with Segoe UI Variable Display, Cascadia Mono and Microsoft YaHei.

```sh
node scripts/render-store-assets.mjs ../store-assets-preview.html
```

The script renders [the cover](scripts/store-art.html) offline at 2× and averages each 2×2 block into one pixel. Chrome can round text edges differently between runs. The script tries up to 20 fresh browser processes and writes `images/cover.png` only when the RGB pixels match the approved hash. It reads and validates the 512×512 avatar and four screenshots without rewriting them. Omit the HTML path to skip the preview.

Use `--screenshots` to regenerate the cover and screenshots together. Use `--screenshots-only` to verify the existing cover against its approved RGB hash and replace just the four screenshots. The renderer captures `ui/panel.html` through the [test fixture](test/panel-fixture.mjs). Check the [panel crops](scripts/store-panels.html) and both [guide](guide/index.html) themes before committing.

For a newly approved design, update `approvedCoverRGB` in the renderer with the SHA-256 of the approved cover's raw RGB bytes in row order. Update the PNG file hashes and copy in [the listing test](test/store-readiness.test.mjs) after approval.

## Rebuild the upstream tree

Upstream `cursor/plugins` updates run on demand locally with fail-closed drift checks:

```sh
node scripts/sync-upstream.mjs --dry-run
node scripts/sync-upstream.mjs
```

`scripts/sync-upstream.mjs` fetches `cursor/plugins`, compares `HEAD` against [tree/VERSION](./tree/VERSION), and runs [scripts/build-tree.mjs](./scripts/build-tree.mjs) with fail-closed input lock ([upstream-hashes.json](scripts/upstream-hashes.json)), role (`EXPECTED_AGENTS`), and adapter coverage (`ADAPTER_COVERAGE_RULES`) checks. See [.agents/skills/sync-upstream-pstack/SKILL.md](./.agents/skills/sync-upstream-pstack/SKILL.md) for gate resolution and local host installation.

To inspect or rebuild manually against a pinned checkout outside this repository at the commit listed in [tree/VERSION](./tree/VERSION):

```sh
git clone -c core.autocrlf=false https://github.com/cursor/plugins ../cursor-plugins
git -C ../cursor-plugins checkout --detach a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e
node scripts/build-tree.mjs ../cursor-plugins --check
```

Edit [adapter/orca.md](./adapter/orca.md) or [scripts/build-tree.mjs](./scripts/build-tree.mjs), omit `--check` to regenerate `tree/`, and re-run `--check` before committing.

## Scope guidelines

- Preserve workflow responsibilities, triggers, order, authorization boundaries and verification requirements. See [ADR-0002](docs/adr/0002-build-time-orca-compilation.md).
- Compile host bindings via [exact transforms](scripts/orca-transforms.mjs) or reviewed replacement files. Pin every upstream input in `scripts/upstream-hashes.json`. Inspect the upstream diff before changing any hash. Never edit generated files by hand.
- Check the generated tree for valid names, local links, bundled targets and adapter pointers. Run `node --test test/pilot.test.mjs` for negative cases, then the full suite. Missing mandatory verification, independent review or authorization means `BLOCKED`.
- Keep `adapter/orca.md` readable and limited to runtime instructions. Use pure Node.js at build time. Add no Deno, new runtime dependencies or runtime control-plane scripts.
- Never modify user global settings (`~/.claude/settings.json`, `~/.codex/config.toml`, or Orca **Settings > Agents**).
- Keep all automated tests inside isolated temp `HOME` directories.
