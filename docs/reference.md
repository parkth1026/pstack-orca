# Reference (v1)

## Configuration

Path: `~/.config/pstack-orca/config.json` (or `$XDG_CONFIG_HOME/pstack-orca/config.json` when unset override is not provided).

```json
{
  "version": 1,
  "pluginVersion": "1.0.0",
  "routing": {
    "worker": "current",
    "reviewers": [],
    "judge": "auto"
  },
  "installed": {}
}
```

- `routing.worker`: `"current"` or an Orca agent ID.
- `routing.reviewers`: list of Orca agent IDs (`[]` selects the other installed first-class CLIs at runtime). `/interrogate` and `/arena` start one worker per ID.
- `routing.judge`: `"auto"` (two-step cross-vendor check) or an Orca agent ID.
- `installed.<host>.files`: exact path to SHA-256 map used for unmanaged/modified protection and reference-counted removal.

## Handlers

`status`, `sync`, `remove`, `save-routing`, and `cleanup-legacy`. Errors use the closed code set: `legacy_detected`, `invalid_hosts`, `not_installed`, `invalid_config`, `confirmation_required`, `io_error`.

## Filesystem protection

All writes and deletes refuse symbolic links/junctions (`lstatSync`), compare case-insensitive path identity on Windows/macOS, skip unmanaged files, and preserve user-modified managed files.
