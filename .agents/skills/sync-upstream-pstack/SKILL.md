---
name: sync-upstream-pstack
description: Sync upstream cursor/plugins pstack into this repo on demand, resolve fail-closed patch drift gates, run verification, and optionally update local hosts. Use when the user asks to "更新 pstack", "同步上游 pstack", "升级 pstack-orca", or "sync upstream pstack".
---

# Sync upstream pstack

Pull upstream `cursor/plugins`, regenerate `tree/` and `guide/index.html` through fail-closed gates, verify the repo locally, and sync local hosts on demand without GitHub Actions CI.

## 1. Fetch and check upstream

Run a dry run first from the repository root to fetch `cursor/plugins`, compare `tree/VERSION` against upstream `HEAD`, and run `scripts/build-tree.mjs` gates without modifying `tree/`:

```sh
node scripts/sync-upstream.mjs --dry-run
```

If upstream has new commits and all gates pass, regenerate `tree/`:

```sh
node scripts/sync-upstream.mjs
```

## 2. Resolve fail-closed patch gates

When `scripts/build-tree.mjs` aborts, inspect the upstream change before updating any gate:

- **Anchor drift** (`UPSTREAM_ANCHORS` mismatch for `setup-pstack/SKILL.md`, `poteto-help/SKILL.md`, or `agents/poteto-agent.md`):
  1. Read the upstream diff with `git -C <source> diff <old>..HEAD -- <file>` (`<old>` is the commit in `tree/VERSION`).
  2. Port any meaningful upstream behavior change into the matching patcher in `scripts/build-tree.mjs`.
  3. Update the file's SHA-256 in `UPSTREAM_ANCHORS` inside `scripts/build-tree.mjs` and rerun `node scripts/sync-upstream.mjs`.
- **New or removed upstream role** (`EXPECTED_AGENTS` mismatch under `pstack/agents/`):
  1. Inspect the added or removed role in `<source>/pstack/agents/`.
  2. Update `EXPECTED_AGENTS` and role rendering in `scripts/build-tree.mjs`, update `ROLE_NAMES` in `scripts/install.mjs` when shipping or dropping the role, and add or update tests in `test/`.
- **Unmapped Cursor mechanism** (`ADAPTER_COVERAGE_RULES` failure):
  1. Inspect the unmapped Cursor tool, path, or rule reported in upstream skills.
  2. Add the minimal Orca mapping in `adapter/orca.md`, keeping `adapter/orca.md` at `<= 120` lines with zero control-plane scripts.
  3. Rerun `node scripts/sync-upstream.mjs`.
- **Guide structure** (missing, duplicate, or unexpected chapter, invalid link, or unmapped Mermaid diagram):
  1. Compare `<source>/pstack/docs/guide/` with `CHAPTER_NUMBERS` and `DIAGRAM_RULES` in `scripts/build-guide.mjs`.
  2. Update those rules, and the matching diagram or chapter count text in `guide/template.html`, then rerun.
- **Changed chapter text** (no gate fails): reread the matching entry in `CHAPTER_GUIDES` in `guide/template.html`, and update both languages when it no longer matches the chapter.

## 3. Run full local verification

Run all checks from the repository root and require every check to pass:

```sh
node scripts/build-tree.mjs <source> --check
node --test test/*.test.mjs
orca plugin validate . --json
orca plugin check . --json
orca plugin test ./ui --json
```

## 4. Sync local hosts (only after green checks)

Apply the updated tree to installed local hosts only when the user asked to install/sync hosts or after Step 3 passes:

```sh
node scripts/sync-upstream.mjs --no-fetch --install
```

Or target specific hosts explicitly:

```sh
node scripts/install.mjs sync --hosts codex,antigravity,claude
```

## Guardrails

- Never edit `tree/` or `guide/index.html` by hand (edit `guide/template.html` instead); always regenerate via `scripts/sync-upstream.mjs` or `scripts/build-tree.mjs`.
- Never update `UPSTREAM_ANCHORS` without inspecting the upstream diff first.
- Never auto-commit, auto-push, or auto-publish a release without explicit user confirmation.
