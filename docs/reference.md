# Reference (v1)

## Configuration

Directory: `~/.config/pstack-orca/` (or `$XDG_CONFIG_HOME/pstack-orca/` when `--home` is omitted and `XDG_CONFIG_HOME` is set). `XDG_CONFIG_HOME` may lie outside home or be a symlink; a symlinked `pstack-orca` directory or config/state file inside it is refused. `sync` and `remove` change no skill file when the required config/state files are not writable.

Settings are split into two files so AI sessions read only lightweight routing overrides without hash noise:

- `config.json` (lightweight user/AI routing config; never stores `installed` file hashes):

```json
{
  "version": 1,
  "routing": {}
}
```

- `install-state.json` (installer-only metadata and per-file SHA-256 ownership manifest):

```json
{
  "version": 1,
  "pluginVersion": "0.7.2",
  "installed": {}
}
```

Legacy monolithic `config.json` files (containing both `routing` and `installed`) remain readable before migration and migrate automatically on the next `sync`, `remove`, `save-routing`, or activation resync by writing `install-state.json` atomically first and then slimming `config.json`.

`routing` is a sparse override map across five roles. Only overridden keys are stored; deleting a key (or clicking reset in the panel) restores Orca defaults for that role:

```json
{
  "routing": {
    "code": { "agent": "codex", "model": "gpt-5.4", "effort": "high" },
    "judgment": { "agent": "claude" },
    "swarm": { "agent": "claude", "model": "opus", "effort": "high" },
    "reviewers": [
      { "agent": "codex" },
      [
        { "agent": "antigravity" },
        { "agent": "claude", "model": "opus", "effort": "high" }
      ]
    ],
    "judge": [
      { "agent": "antigravity" },
      { "agent": "codex" }
    ]
  }
}
```

- Single roles (`code`, `judgment`, `swarm`): one seat `{ "agent": "<cli>", "model"?: "<id>", "effort"?: "<level>" }` or a non-empty ordered `[primary, backup, ...]` array (a 1-element array canonicalizes to a single seat object). Setting `effort` requires `model`. On startup or turn-1 pre-edit model/quota failure, dispatch advances to the next configured backup seat before falling back to Orca defaults.
- `reviewers`: non-empty list of parallel slots, where each slot is a single seat or a non-empty ordered `[primary, backup, ...]` array (a 1-element slot array canonicalizes to a single seat object). Omitted picks the other installed first-class CLIs (`claude`, `codex`, `antigravity`). Each slot is evaluated independently to launch at most one worker (its first installed, configured, within-quota candidate, falling back within the slot on `agent_unconfigured`, unavailability, or pre-edit quota/startup failure); same-CLI multiple models across slots are allowed and up to 4 run concurrently.
- `judge`: ordered non-empty list of seats. Omitted runs automatic cross-vendor selection. Seats with `model` resolve vendor from `resolvedModel || model` first; seats without `model` use the two-step catalog check. Never falls back to a same-vendor default.
- Agent IDs are validated strictly by lowercase slug syntax (`^[a-z0-9]+(?:-[a-z0-9]+)*$`) rather than a hardcoded CLI allowlist, keeping `config.json` portable across machines and forward-compatible with custom or future Orca CLIs.
- Legacy 3-field configs (`worker`, `reviewers`, `judge`) are auto-migrated fail-closed on read (mixed legacy/new keys or invalid types fail with `invalid_config`).
- Manually corrupted `routing` falls back to `{}` at runtime, reports `routingError` in `status`, and is preserved untouched across `sync` and `remove` until overwritten by `save-routing`.
- `install-state.json` -> `installed.<host>.files`: exact path to SHA-256 map used for unmanaged/modified protection and reference-counted removal.

Manual sessions and [project Bots](orca-bot-contract.md) use the same `pstack-autopilot` settings and companion decision protocol (`local-skills/pstack-autopilot/SKILL.md` and `decisions.md`, synced to `tree/skills/pstack-autopilot/`). The `code` author writes directly. Delegated read-only lookups use `judgment`. For blind review, `judge` selects one seat from a different vendor than the actual writer. Arena also uses `judge`. Arena and Interrogate use the full `reviewers` panel.

## `pstack-autopilot` decision workflow

`pstack-autopilot` packages `poteto` engineering best practices for non-experts around high-quality product decisions without blind-box guessing:

- **Product-angle triage & noise filtering**: Clarifying questions cover product direction, boundaries, deliverable shape, user impact, and workflow changes rather than low-level engineering trivia. Reversible, in-scope, zero-red-line choices backed by `>70%` evidence proceed autonomously and are logged rather than interrupting the user. Only contested tradeoffs (`<=70%`), irreversible/external-write actions, or cross-repo product intent escalate to the user, with known facts, explicit recommendation, per-option user impact, and calibrated percentages summing to `100%`.
- **3-tier "no blind box" input fidelity**: Tier 1 (simple/local tradeoffs) uses structured `Needs you` cards or concise choices plus calibrated percentages; Tier 2 (complex technical/architecture choices) delivers deep research as a standalone interactive HTML comparison report; Tier 3 (UI/visual/UX decisions) delivers a high-fidelity image mockup or near-final interactive HTML prototype so the user sees the outcome before signing off.
- **Orca native dual-track channels**: When `ORCA_CHAT_SCRATCH_DIR` is set and writable, write standalone HTML reports or prototypes (`< 512 KB`, zero network requests; pure PNG/WebP mockups wrapped in a minimal `<img src="...">` HTML page with no external CDN scripts) directly inside it and render inline via `::orca-visual{file="<filename.html>" title="..."}`, while co-attaching the same report or mockup to `orca bot item set <n> --status needs-you --comment-file ... --file ... --ask ... --option ... --recommended <k>` for notifications and mobile. When `ORCA_CHAT_SCRATCH_DIR` is unset or unwritable, skip `::orca-visual` completely and deliver via `--file` or an openable out-of-repo path. For waking IM threads, `--file` works in both Slack and Feishu/Lark, while `--choice` buttons (and `--card-file`) work in Slack threads only (Feishu/Lark uses `--file` plus weighted numbered text options or the native Item card). `orca bot post --to owner --text ...` sends an external DM and requires explicit owner opt-in / prior channel authorization (otherwise stay in the active Orca chat / Item timeline); `orca artifacts share '<report.html>'` is used only when the user explicitly asks to publish through Orca (never auto-share; a generic request for "a link", "a page", or an external URL is not authorization, and any user-named host or provider wins; on `artifact_sharing_disabled` or `sharing_unavailable_on_host`, nothing was uploaded, so do not retry and deliver the file another way).
- **4-layer autonomous decision audit trail**: (1) Bot sessions log each autonomous default via `orca bot item comment <n> --text ...` with four fields (chosen default, observed evidence, rejected alternative, user impact & rollback cost) while staying `In progress` (manual sessions write to an out-of-repo decision log); (2) include an "Autonomous Decisions Rollup" table at the next human checkpoint; (3) Bot sessions use ask-less `orca bot item set <n> --status needs-you --comment ...` (or owner-authorized `orca bot post --to owner --text ...`) for non-blocking previews/summaries, while manual sessions post a concise non-blocking inline summary in the active chat; (4) because `ORCA_CHAT_SCRATCH_DIR` is chat-lifetime only and `orca bot item link <n> <ref>` stores a mutable reference, save long-term reports/prototypes to a stable out-of-repo path—Bot sessions attach frozen snapshots via `orca bot item comment <n> --text ... --file ...` and link durable refs via `orca bot item link <n> <ref>`, while manual sessions maintain a durable out-of-repo evidence index and include its paths in the handoff.

Activation checks installed hosts for new bundled paths even at the same version. Conflicting files and symlinks alone do not trigger another sync.

## CLI `save-routing`

- `node scripts/install.mjs save-routing --routing-file routing.json`
- `node scripts/install.mjs save-routing --reset`
- Legacy flags `--worker <current|cli> --reviewers <csv> --judge <auto|cli>` remain supported for migration (cannot be mixed with `--routing-file` or `--reset`).

## Quick Start catalog

Quick Start has three tabs with 14 task examples, 40 skills and all 24 `principle-*` commands. Each example shows its limit beside the title, and only the one that merges is highlighted. A search covers all three tabs, both languages and the `keywords` aliases on each entry. The tabs then show live counts and filter the results. An exact command or alias ranks first, then alias, title with limit, description and group matches. Abbreviations of one or two letters match whole words first. The default is `/` unless Codex is the only installed host. In that case it is `$`. The prefix also applies to commands inside examples.

Blanks are edited inside the command and are kept separately for each example and language until the panel closes. An empty blank keeps its `<placeholder>`. Line breaks become spaces. A command over 1024 characters is not copied.

The build compares names in the merged `tree/skills/*/SKILL.md` output with [the sidebar catalog](../ui/catalog.mjs) and the Visual Guide. The guide includes 40 skills (including `/deslop`), 22 playbooks and 24 principles. Examples and playbooks do not count as skills. Run `node scripts/build-tree.mjs <upstream> --check` to verify both outputs.

## Handlers

The only panel, **pstack setup**, uses seven handlers (`status`, `agent-models`, `sync`, `remove`, `save-routing`, `cleanup-legacy`, and `open-guide`). The manifest declares `capabilities: []`. The trusted worker still runs as the current user.

- Quick Start uses `open-guide` with `{ action: 'copy-command', command }` to copy a command through the system clipboard utility. Success returns `copied: true`. On failure, the panel shows the full command already selected, so Ctrl/⌘+C copies it.
- With `{ section, lang }`, `open-guide` opens or reuses a tab. The default section is `autonomy`. A reused tab returns `reused: true` and reports `navigated: false` if it could only focus the tab.
- The loopback server binds to a random port on `127.0.0.1`, checks the exact Host header and serves only `GET` and `HEAD` on `/` and `/index.html` with `Cache-Control: no-store`. The same `guide/index.html` works offline. Use `#autonomy?lang=zh`, `#autonomy?lang=en` or `#prompts` to navigate. The 11 bilingual chapters and 25 fill-and-copy templates need no API requests.

Error codes are `legacy_detected`, `invalid_hosts`, `not_installed`, `invalid_config`, `confirmation_required` and `io_error`.

## Filesystem protection

All writes and deletes refuse symbolic links/junctions (`lstatSync`), compare case-insensitive path identity on Windows/macOS, skip unmanaged files, and preserve user-modified managed files.
