# Contributing to pstack for Orca

## Verify a change

Run from the repository root with Node.js 22+ and Orca CLI:

```sh
node scripts/verify.mjs
node scripts/verify.mjs --json
```

Or run the individual checks directly:

```sh
node --test test/*.test.mjs
orca plugin validate . --json
orca plugin check . --json
orca plugin test ./ui --json
orca plugin release-entry . --json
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
