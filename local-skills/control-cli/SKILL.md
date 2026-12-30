---
name: control-cli
description: Verify a batch command or interactive terminal flow with real inputs, output and exit evidence in Orca.
disable-model-invocation: true
---

# Verify a CLI or TUI

1. Read the project's matching `verify-*` skill first. Follow its setup, checks and cleanup. Use an isolated profile or scratch home for stateful commands. Record the working directory and expected result.
2. For a batch CLI, run the actual entry point in the shell. Capture the command, exit code, stdout and stderr separately. Check the resulting files or read the state back. Exercise a failure case when relevant.
3. For an interactive CLI or TUI, use `orca terminal`. Never use `tmux`. Resolve the executable per [orca.md](../poteto-mode/orca.md) and check `orca skills get orca-cli` and command help for this version.
   - `orca terminal create --worktree current --json` returns `result.terminal.handle`. Use that handle throughout.
   - Inspect `orca terminal read --terminal <handle> --screen --json` before input. Send the launch command or response with `orca terminal send --terminal <handle> --text '<text>' --enter --json`.
   - Use `orca terminal wait --terminal <handle> --for tui-idle --timeout-ms 30000 --json` for a supported agent prompt. Use `--for exit` for the terminal process itself. A command in a persistent shell can finish while the shell stays open.
   - Read `--screen` again and check the expected transition. A timeout or idle prompt alone proves nothing. Preserve the transcript and close only your terminal with `orca terminal close --terminal <handle> --json`.
4. Report the observed behavior and evidence. If the required surface is unavailable, stop with `BLOCKED`, attempted commands and errors. Unit tests cannot stand in for a real run.
