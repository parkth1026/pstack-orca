# Manage model routing

Model routing stores role settings in `<home>/.parkth1026-pstack-orca/config/pstack-models.md` and resolves each role to a host, model, and effort using Orca catalogs.

## Sub-features

- `models-read` returns the stored config hash and markdown, or `{"sha256":"missing","markdown":null}` before first write.
- `models-write` validates and atomically writes a complete settings table when `--expected` matches the stored hash.
- `models-route` resolves one configured role and target choice to an agent, model, and effort.
- `models-setup` previews budget-based settings from live Orca catalogs and saves only with the matching `--confirm` token.

## How to get to it (user POV)

- In a terminal from the installed release: `node "<home>/.parkth1026-pstack-orca/releases/<sha>/runtime/models.mjs" read | write --expected <sha|missing> | setup <host> [budget] [--confirm <token>] | route <host> (--role <label> <target> [model [effort]] | --named <agent>)`.
- In a host chat, `/setup-pstack` (OMP/Claude/Antigravity/ZCode) or `$setup-pstack` (Codex) runs the `setup <host>` flow.

## Driving it with node CLI

Preconditions:

- Run from the repository root with Node.js >= 22.
- Installed scratch home: `HOME_DIR=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")`, then `node scripts/place.mjs install --home "$HOME_DIR" --json` exits `0`.
- Resolve the installed runtime:
  ```bash
  RELEASE_ROOT=$(node scripts/place.mjs status --home "$HOME_DIR" --json | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).releaseRoot)")
  MODELS="$RELEASE_ROOT/runtime/models.mjs"
  ```
- A working `orca` CLI on `PATH` (`orca agent installed --worktree current --json` succeeds) for `route` and `setup`. `read` and `write` need no Orca CLI.

- **Read before setup.** Run `node "$MODELS" read > "$EVIDENCE/models-read-empty.json"`. Exit code is `0`; stdout is `{"sha256":"missing","markdown":null}`.
- **Write a complete table.** Send the ten-line table on stdin to `node "$MODELS" write --expected missing > "$EVIDENCE/models-write.json"`:
  ```text
  # defaults: 3
  # budget: medium (high)
  feature, refactoring: inherit-parent
  bug-fix: inherit-parent
  perf-issue: inherit-parent
  hillclimb: inherit-parent
  judgment and prose: inherit-parent
  arena runners: codex, claude
  arena cross-judge pool: peer-1, peer-2
  swarm workers: inherit-parent
  interrogate reviewers: peer-1, peer-2
  ```
  Exit code is `0`; output JSON has a 64-hex `sha256`, `budget: "medium"`, and all nine role keys. Readback: `<HOME_DIR>/.parkth1026-pstack-orca/config/pstack-models.md` exists and its bytes equal the stdin table.
- **Read back and reject stale writes.** Run `node "$MODELS" read > "$EVIDENCE/models-read.json"`. Exit code is `0`; `sha256` matches the write output and `markdown` equals the table. Resend the same table with `--expected missing`; exit code is `1` and stderr is `Configuration changed. Read again.`.
- **Route a passthrough role.** With Orca available, run `node "$MODELS" route omp --role "bug-fix" inherit-parent > "$EVIDENCE/models-route.json"`. Exit code is `0`; JSON has `agent: "omp"`, `model: null`, `effort: null`, the installed `release`, and the current config `sha256`. An unconfigured choice fails with `Route not configured for bug-fix`.
- **Setup preview.** Run `node "$MODELS" setup omp > "$EVIDENCE/models-setup.json"`. Exit code is `0`; JSON `state` is one of `unchanged`, `preview`, `needs-attention`, `saved`, or `choose-source`; `preview` carries a 64-hex `confirm` token and writes nothing until `node "$MODELS" setup omp medium --confirm <token>` is run. `needs-attention` lists unavailable seats with reasons and keeps the saved table unchanged.
- **Proof.** Keep the write/read/route/setup outputs, the table bytes, and a snapshot under `$EVIDENCE`. If Orca is absent, record `route` and `setup` as unverified with the failing `orca` check output; do not fake the catalog.

## Gotchas

- Run `runtime/models.mjs` only from the installed release path; the repository copy fails with `Unsafe runtime path`.
- `route` and `setup` call the Orca CLI (`orca agent installed/models --worktree current --json`). Without Orca they fail with `Orca unavailable...`; `read` and `write` remain usable.
- The config needs `# defaults: 3`, a valid `# budget: <small|medium|large> (<ceiling>)` line, and all nine labels exactly once; missing or duplicate labels fail with `Invalid or incomplete settings` or `Invalid or duplicate role`.
- The judge pool accepts `peer-1`, `peer-2` (excluding self-fallback), catalog-backed bare `<host>` passthrough entries, and explicit `<host> <model> [effort]` pins from known vendors; `auto`, `inherit-parent`, unknown-vendor pins, and defaults-only hosts fail with `Invalid judge` or `Unknown judge vendor`, and unresolved or single-vendor pools make setup report `needs-attention` / Arena warnings.
- Role routes require `--role <label>`; user-named review hosts use `route <host> --named <agent>` (passthrough only).
- `write` requires `--expected missing` or the exact current sha256; any edit between read and write fails with `Configuration changed. Read again.`.
- `setup --confirm` tokens are bound to the release, registration, expected hash, proposal hash, routes, and rules revision; rerun preview after any change.
- Host-default passthrough entries (`model: null, effort: null`) follow Orca **Settings > Agents**; budget changes scale only explicitly pinned efforts.
