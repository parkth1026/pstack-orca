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

## Change the setup panel

`ui/panel.html` is generated. Edit `ui/template.html` or the `ui/*.mjs` modules, then rebuild it and run the browser checks. They need a global `playwright-core` or `@playwright/cli` installation and its matching Chromium headless shell, but no Orca window. If the shell is missing, run `node <playwright-core folder>/cli.js install chromium --only-shell`. You can also set `PLAYWRIGHT_CORE` to the absolute path of the package directory.

Launch browsers only through `scripts/browser.mjs`. It never starts the installed Chrome or Edge, because Chromium 153 and later test an empty Windows password on each new profile and can [lock the account](https://issues.chromium.org/issues/541310282).

```sh
node scripts/build-panel.mjs
node .agents/skills/verify-pstack-orca/scripts/panel-browser.mjs
```

Set `PANEL_CHECK` to part of a check name to run only the matching checks, and pass `--out <dir>` to keep screenshots. The checks load the page under Orca's content security policies with a fake worker. `orca plugin check` and `orca plugin test` do not render an HTML panel. Check a live Orca window by hand before a release.

## Regenerate the store images

The images need the same headless shell and `playwright-core` setup as the browser checks. No Orca window is needed.

```sh
node scripts/render-store-assets.mjs ../store-assets-preview.html
```

The script renders [the artwork](scripts/store-art.html), captures `ui/panel.html` through the [test fixture](test/panel-fixture.mjs), and opens [the guide](guide/index.html) in the headless shell. It writes the PNGs to `images/` and embeds them in the optional preview file. Check the panel crops and guide text before committing. Commit only the images whose content changed. Fonts and the Chromium version can affect rendering.

## Rebuild the upstream tree

Upstream `cursor/plugins` updates run on demand locally with fail-closed drift checks:

```sh
node scripts/sync-upstream.mjs --dry-run
node scripts/sync-upstream.mjs
```

`scripts/sync-upstream.mjs` fetches `cursor/plugins`, compares `HEAD` against [tree/VERSION](./tree/VERSION), and runs [scripts/build-tree.mjs](./scripts/build-tree.mjs) with fail-closed anchor (`UPSTREAM_ANCHORS`), role (`EXPECTED_AGENTS`), and adapter coverage (`ADAPTER_COVERAGE_RULES`) checks. See [.agents/skills/sync-upstream-pstack/SKILL.md](./.agents/skills/sync-upstream-pstack/SKILL.md) for gate resolution and local host installation.

To inspect or rebuild manually against a pinned checkout outside this repository at the commit listed in [tree/VERSION](./tree/VERSION):

```sh
git clone -c core.autocrlf=false https://github.com/cursor/plugins ../cursor-plugins
git -C ../cursor-plugins checkout --detach a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e
node scripts/build-tree.mjs ../cursor-plugins --check
```

Edit [adapter/orca.md](./adapter/orca.md) or [scripts/build-tree.mjs](./scripts/build-tree.mjs), omit `--check` to regenerate `tree/`, and re-run `--check` before committing.

## Scope guidelines

- Keep upstream pstack workflows unmodified.
- Keep `adapter/orca.md` concise (`<= 120` lines) with zero runtime control-plane scripts.
- Never modify user global settings (`~/.claude/settings.json`, `~/.codex/config.toml`, or Orca **Settings > Agents**).
- Keep all automated tests inside isolated temp `HOME` directories.
