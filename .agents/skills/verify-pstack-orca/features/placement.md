# Place pstack skills

Skill placement installs the 61 pstack skills and 2 native roles into each initialized agent home, reports the installed state, preserves user-owned skills, and removes only files it manages.

## Sub-features

- `place-install` installs or updates skills and native roles and publishes an immutable release under `<home>/.parkth1026-pstack-orca/releases/<sha>/`.
- `place-dry-run` previews the install plan and writes nothing.
- `place-agent-filter` limits the first install or status/uninstall to named agents.
- `place-status` reports installed counts, plugin version, release identity, and conflicts without writing.
- `place-preserve` keeps a user-owned same-name skill, reports it in `skipped` and `conflicts`, leaves its content unchanged, and exits 1.
- `place-uninstall` removes managed skills and native roles while keeping user-owned files and saved model config.

## How to get to it (user POV)

- Run `node scripts/place.mjs <install|status|uninstall> [--dry-run] [--json] [--home <dir>] [--agent <name>]...` in a terminal.
- In Orca, run `pstack: Install or update skills for my agents`, `pstack: Show installed skills and native roles`, or `pstack: Remove skills from my agents`, or click the `pstack` status bar item.

## Driving it with node CLI

Preconditions:

- Run from the repository root with Node.js >= 22.
- Create a scratch home with all five agent profiles: `HOME_DIR=$(node .agents/skills/verify-pstack-orca/scripts/scratch.mjs create | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).home)")`.
- No `.parkth1026-pstack-orca` folder exists in the scratch home.
- An evidence folder under `.audit/verify-pstack-orca/<run-id>/`.

- **Dry run writes nothing.** Take a snapshot, run the preview, take a second snapshot. Run `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home "$HOME_DIR" --out "$EVIDENCE/before.json"`, then `node scripts/place.mjs install --home "$HOME_DIR" --dry-run --json > "$EVIDENCE/dry-run.json" 2> "$EVIDENCE/dry-run.err"; echo "exit=$?" > "$EVIDENCE/dry-run.exit"`, then `node .agents/skills/verify-pstack-orca/scripts/scratch.mjs snapshot --home "$HOME_DIR" --out "$EVIDENCE/after-dry.json"`. Exit code is `0`, `dry-run.json` has `dryRun: true` and an `impact` object, and `before.json` equals `after-dry.json` (compare files with `node -e`). The scratch home still has no `.parkth1026-pstack-orca` folder.
- **Single-agent install.** Run `node scripts/place.mjs install --home "$HOME_DIR" --agent codex --json > "$EVIDENCE/install-codex.json"`. Exit code is `0`; only `codex` has `status: "ok"` and `placed: 61`; the other profiles are not placed. `<HOME_DIR>/.codex/skills` contains 61 skill folders, `<HOME_DIR>/.codex/agents` contains `poteto-agent.toml` and `comment-sicko.toml`, and `<HOME_DIR>/.parkth1026-pstack-orca/.hosts.json` lists `codex` in `hosts`.
- **Install all initialized hosts.** Run `node scripts/place.mjs install --home "$HOME_DIR" --json > "$EVIDENCE/install.json" 2> "$EVIDENCE/install.err"; echo "exit=$?" > "$EVIDENCE/install.exit"`. Exit code is `0`; each of `claude`, `codex`, `antigravity`, `omp`, `zcode` has `status: "ok"`, `placed: 61`, and empty `skipped`/`conflicts`; `releaseRoot` names an existing folder `<HOME_DIR>/.parkth1026-pstack-orca/releases/<64-hex>`. Readback: `node -e "const fs=require('fs');const h=process.argv[1];console.log(fs.readdirSync(h+'/.omp/agent/skills').length, fs.readdirSync(h+'/.omp/agent/agents').sort().join(','))" "$HOME_DIR"` prints `61 comment-sicko.md,poteto-agent.md`; `<releaseRoot>/VERSION` starts with `pstack 0.15.51`; each installed skill folder holds `.parkth1026-pstack-orca.json` and `SKILL.md`.
- **Status readback.** Run `node scripts/place.mjs status --home "$HOME_DIR" --json > "$EVIDENCE/status.json"`. Exit code is `0`; `pluginVersion` is `0.5.1`, `bundle.skills` is `61`, `bundle.pstackSkills` is `60`, `bundle.extraSkills` is `["deslop"]`, `bundle.roles` is `["comment-sicko","poteto-agent"]`, and every agent has `installed: "yes"` and `placed: 61`.
- **Preserve a user-owned skill.** In a separate scratch home with `claude,omp` profiles, create `<HOME_DIR>/.omp/agent/skills/arena/SKILL.md` with frontmatter `name: arena` and body `owned by the user`. Run `node scripts/place.mjs install --home "$HOME_DIR" --json > "$EVIDENCE/conflict.json"`. Exit code is `1`; the `omp` entry has `skipped: ["arena"]` and a `conflicts` path ending in `skills/arena`; the file still contains `owned by the user`. Doctor exits `1` with `omp: missing or foreign skills: arena` and `omp: 60 stubs, 0 broken, 0 stale, 0 outdated, 2/2 native roles`; `status` prints `omp: 60/61 skills, ... installed partial ... | arena (unmanaged)`.
- **Uninstall keeps user files.** With the model config present (`config/pstack-models.md`), run `node scripts/place.mjs uninstall --home "$HOME_DIR" --json > "$EVIDENCE/uninstall.json"`. Exit code is `0`; each managed agent's `removed` count equals its managed stub count (`61` on a clean install, `60` for `omp` in the conflict fixture above); `keptModels` is `true` when `<HOME_DIR>/.parkth1026-pstack-orca/config/pstack-models.md` exists; each agent's `skills` folder no longer contains managed pstack skill folders; the user-owned `arena` folder remains with its content.
- **Proof.** Keep `before.json`, `after-dry.json`, `install.json`, `install.exit`, `status.json`, and `uninstall.json` under `$EVIDENCE`; confirm `before.json` equals `after-dry.json` and the after-install skill counts inside the saved snapshot.

## Gotchas

- Always pass `--home "$HOME_DIR"`; omitting it installs into the real user profile.
- Use the helper to create the scratch home. `mktemp -d` in Git Bash returns a POSIX `/tmp/...` path that native `node.exe` may resolve as `G:\tmp\...`.
- Antigravity install fails with `Initialize Antigravity CLI first. Migration status unknown.` when `<HOME_DIR>/.gemini/config/.migrated` is absent; the helper creates it.
- Install exit code 1 with `skipped` or `conflicts` means user-owned entries were preserved, not that managed files failed to install. Inspect those fields and the human summary.
- `--json` prints the machine result only; human summary lines are omitted, so assert on parsed JSON and files, not text.
- `status` ignores `--dry-run`; status is always read-only.
- Do not run the Orca command-palette entry points outside Orca; the CLI path does not verify Orca host registration or UI rendering.
