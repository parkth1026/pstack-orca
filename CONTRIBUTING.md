# Contributing to pstack for Orca

## Verify a change

Use Node.js 22+, Python 3 with Pillow for image decoding, and the Orca CLI. Run from the repository root.

```sh
python -m pip install Pillow==12.3.0
node scripts/verify.mjs
node scripts/verify.mjs --json
node scripts/verify-store-readiness.mjs --strict-orca --json
```

Run the strict store check on a clean commit. It checks the tracked files, store images, docs, Node tests and all five Orca commands. Without `--strict-orca`, an absent CLI is reported as skipped. See the [release checklist](docs/release-checklist.md).

Run individual checks directly to diagnose failures.

```sh
node --test test/*.test.mjs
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

## Regenerate the store images

Use Chrome, a global `playwright-core` or `@playwright/cli` installation, and Orca Desktop with `plugin shot --scenario` support. You can also set `PLAYWRIGHT_CORE` to the absolute path of the package directory. Maximize Orca, then minimize it before running the command in a separate terminal.

```sh
node scripts/render-store-assets.mjs ../store-assets-preview.html
```

The script renders [the artwork](scripts/store-art.html), captures the real setup panel with the [fresh and normal scenarios](ui/panel.check.ts), and opens [the guide](guide/index.html) in Chrome. It writes the PNGs to `images/` and embeds them in the optional preview file. Check the panel crops and guide text before committing. Fonts, display scaling, and Orca and Chrome versions can affect rendering.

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
