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

- **Input drift** covers every upstream file used by either builder, including new or removed files in bundled directories.
  1. Read the upstream diff with `git -C <source> diff <old>..HEAD -- <file>` (`<old>` is the commit in `tree/VERSION`).
     Also check local edits and untracked files with `git -C <source> status --short`.
  2. Preserve responsibilities, triggers, order, authorization and verification per [ADR-0002](../../../docs/adr/0002-build-time-orca-compilation.md). Port changes to `scripts/orca-transforms.mjs`, `adapter/replacements/` or the existing renderer in `scripts/build-tree.mjs`. Review every span, section and `dropBlocks` paragraph against the upstream source. Each must match exactly once.
  3. After review, add, remove or update only the affected paths in [scripts/upstream-hashes.json](../../../scripts/upstream-hashes.json). Use the reported SHA-256 for LF-normalized UTF-8 text or unchanged binary bytes. Re-run the dry run before writing outputs.
- **New or removed upstream role** (`EXPECTED_AGENTS` mismatch under `pstack/agents/`):
  1. Inspect the added or removed role in `<source>/pstack/agents/`.
  2. Update `EXPECTED_AGENTS` in `scripts/upstream.mjs` and role rendering in `scripts/build-tree.mjs`, update `ROLE_NAMES` in `scripts/install.mjs` when shipping or dropping the role, and add or update tests in `test/`.
- **Unmapped Cursor mechanism** (`ADAPTER_COVERAGE_RULES` failure):
  1. Inspect the unmapped Cursor tool, path, or rule reported in upstream skills.
  2. Compile pilot host bindings at build time. Keep `adapter/orca.md` readable and limited to runtime behavior. Review each field and its Orca equivalent before updating a path’s `reviewedBindings` digest of emitted instruction paragraphs in `scripts/orca-gates.mjs`. Never accept an unmapped tool or convert a mandatory gate to an optional step.
  3. Rerun `node scripts/sync-upstream.mjs`.
- **Post-compile gate**: Inspect `validate()` errors for full-tree links, skill names, missing targets, exact adapter pointers, forbidden host behavior and independent shipping verification. Fix the source, regenerate and run `node --test test/pilot.test.mjs`. A missing mandatory check, independent reviewer or permission means `BLOCKED`.
- **Guide structure** (missing, duplicate, or unexpected chapter, invalid link, or unmapped Mermaid diagram):
  1. Compare `<source>/pstack/docs/guide/` with `CHAPTER_NUMBERS` and `DIAGRAM_RULES` in `scripts/build-guide.mjs`.
  2. Update those rules, and the matching diagram or chapter count text in `guide/template.html`, then rerun.
- **Changed chapter text** (`Upstream chapter changed since its translation`):
  1. Read the change with `git -C <source> diff <old>..HEAD -- pstack/docs/guide/<file>`.
  2. Update `guide/chapters-zh/<file>` to match, block for block. Keep every heading, paragraph, list item, code fence, inline code, and link target. Preserve bare commands, command arguments and paths. Translate each example line, keeping pure commands unchanged. Links to sections keep the English `#fragment`. A new or renamed chapter needs a matching file, and a removed chapter needs its file deleted.
  3. Set the file's hash in `guide/chapters-zh/source-hashes.json` to the one in the error message, only after the translation is updated.
  4. Reread the matching entry in `CHAPTER_GUIDES` in `guide/template.html`, and update both languages when it no longer matches the chapter.
- **Broken translation** (`chapters-zh/<file> block N ...`): compare block N of the Chinese file with the same block upstream, and restore what the message names.

## 3. Run full local verification

Keep `pstack setup` as the only sidebar with Quick Start command copying and guide access. When skills were added or removed, update `ui/catalog.mjs` and run `node scripts/build-panel.mjs`. The manifest requests no extra capabilities. The static `guide/index.html` must work identically from disk and over read-only loopback with no API requests. Verify all 11 bilingual chapters, the catalog and the 25 fill-and-copy templates.

Run all checks from the repository root and require every check to pass.

```sh
node scripts/build-tree.mjs <source> --check
node --test test/*.test.mjs
node scripts/build-panel.mjs --check
node .agents/skills/verify-pstack-orca/scripts/panel-browser.mjs
node .agents/skills/verify-pstack-orca/scripts/guide-browser.mjs
orca plugin validate . --json
orca plugin inspect . --json
orca plugin check . --json
orca plugin test . --json
```

## 4. Sync local hosts (only after green checks)

Apply the updated tree to installed local hosts only when the user asked to install/sync hosts and Step 3 passes:

```sh
node scripts/sync-upstream.mjs --no-fetch --install
```

Or target specific hosts explicitly:

```sh
node scripts/install.mjs sync --hosts codex,antigravity,claude
```

## Guardrails

- Never edit `tree/` or `guide/index.html` by hand (edit `guide/template.html` or `guide/chapters-zh/` instead); always regenerate via `scripts/sync-upstream.mjs` or `scripts/build-tree.mjs`.
- Never update `scripts/upstream-hashes.json` without inspecting the upstream diff first.
- Never auto-commit, auto-push, or auto-publish a release without explicit user confirmation.
