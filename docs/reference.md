# Reference (v1)

## Configuration

Path: `~/.config/pstack-orca/config.json` (or `$XDG_CONFIG_HOME/pstack-orca/config.json` when `--home` is omitted and `XDG_CONFIG_HOME` is set). `XDG_CONFIG_HOME` may lie outside home or be a symlink; a symlinked `pstack-orca` directory or config file inside it is refused. `sync` and `remove` change no skill file when `config.json` is not writable.

Default configuration (all roles use Orca **Settings > Agents** defaults):

```json
{
  "version": 1,
  "pluginVersion": "0.7.1",
  "routing": {},
  "installed": {}
}
```

`routing` is a sparse override map across five roles. Only overridden keys are stored; deleting a key (or clicking reset in the panel) restores Orca defaults for that role:

```json
{
  "routing": {
    "code": { "agent": "codex", "model": "gpt-5.4", "effort": "high" },
    "judgment": { "agent": "claude" },
    "swarm": { "agent": "claude", "model": "opus", "effort": "high" },
    "reviewers": [
      { "agent": "claude", "model": "fable", "effort": "high" },
      { "agent": "codex" }
    ],
    "judge": [
      { "agent": "antigravity" },
      { "agent": "codex" }
    ]
  }
}
```

- Single roles (`code`, `judgment`, `swarm`): one seat `{ "agent": "<cli>", "model"?: "<id>", "effort"?: "<level>" }` or a non-empty ordered `[primary, backup, ...]` array (a 1-element array canonicalizes to a single seat object). Setting `effort` requires `model`. On startup or turn-1 pre-edit model/quota failure, dispatch advances to the next configured backup seat before falling back to Orca defaults.
- `reviewers`: non-empty list of seats. Omitted picks the other installed first-class CLIs (`claude`, `codex`, `antigravity`). Same-CLI multiple models are allowed; up to 4 run concurrently.
- `judge`: ordered non-empty list of seats. Omitted runs automatic cross-vendor selection. Seats with `model` resolve vendor from `resolvedModel || model` first; seats without `model` use the two-step catalog check. Never falls back to a same-vendor default.
- Legacy 3-field configs (`worker`, `reviewers`, `judge`) are auto-migrated fail-closed on read (mixed legacy/new keys or invalid types fail with `invalid_config`).
- Manually corrupted `routing` falls back to `{}` at runtime, reports `routingError` in `status`, and is preserved untouched across `sync` and `remove` until overwritten by `save-routing`.
- `installed.<host>.files`: exact path to SHA-256 map used for unmanaged/modified protection and reference-counted removal.

## CLI `save-routing`

- `node scripts/install.mjs save-routing --routing-file routing.json`
- `node scripts/install.mjs save-routing --reset`
- Legacy flags `--worker <current|cli> --reviewers <csv> --judge <auto|cli>` remain supported for migration (cannot be mixed with `--routing-file` or `--reset`).

## Handlers

Ten panel handlers: `status`, `agent-models`, `sync`, `remove`, `save-routing`, `cleanup-legacy`, `prompts`, `targets`, `dispatch`, and `open-guide`. User-editable prompt templates live in `~/.config/pstack-orca/prompts.json` (independent of `config.json`). `open-guide` returns `reused` when it focused an open guide tab and `navigated: false` when that tab could not be moved to the requested section. Errors use the closed code set: `legacy_detected`, `invalid_hosts`, `not_installed`, `invalid_config`, `confirmation_required`, `io_error`.

## Filesystem protection

All writes and deletes refuse symbolic links/junctions (`lstatSync`), compare case-insensitive path identity on Windows/macOS, skip unmanaged files, and preserve user-modified managed files.
