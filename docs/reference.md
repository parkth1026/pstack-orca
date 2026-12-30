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
  "pluginVersion": "0.7.1",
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

Manual sessions and [project Bots](orca-bot-contract.md) use the same `pstack-autopilot` settings. The `code` author writes directly. Delegated read-only lookups use `judgment`. For blind review, `judge` selects one seat from a different vendor than the actual writer. Arena also uses `judge`. Arena and Interrogate use the full `reviewers` panel.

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
