---
name: control-ui
description: Verify a real web, desktop or mobile interaction in Orca and capture observable results.
disable-model-invocation: true
---

# Verify a UI

1. Read and follow the project's matching `verify-*` skill first. Identify the user action, expected change and the surface that owns it. Use scratch data and record the initial state.
2. Resolve the executable per [orca.md](../poteto-mode/orca.md). Check `orca skills get <topic>` and command help for version-exact syntax. Drive the actual target.
   - **Web**. Read `orca skills get orca-cli --reference browser`. Serve fixtures over local HTTP on loopback instead of `data:` URLs. Use `orca browser tab create --url <url> --json`, pin its page ID with `--page` and use `snapshot --interactive`, `click` and `fill`. Read the field back. On IME or input rejection, refresh the snapshot, refocus and retry with `type` or `fill` after checking for partial input. Confirm the resulting UI before submitting.
   - **Desktop**. Read `orca skills get orca-computer-use`. Use `orca computer` on the identified app window. Windows may require foreground access. Never take focus or use `--restore-window` without explicit authorization.
   - **Mobile**. Read `orca skills get orca-emulator` for iOS or `orca skills get orca-emulator-android` for Android. Use `orca emulator` with the intended simulator or device. Check the screen after each action.
3. Use Playwright or CDP only when Orca cannot cover the required web check, such as profiling or headless execution. Explain the gap. A browser page cannot prove a native sidebar works.
4. Capture the final visible state, screenshot or accessibility snapshot and compare with the expected result. Close only tabs and servers you created. If no real verification surface is available, stop with `BLOCKED` and list attempted commands and errors. Never pass on unit tests alone.
5. Report the four-field acceptance disclosure: `build version` (commit SHA, build ID, or package version), `runtime environment` (OS, browser/host/device, and execution mode), `data source` (live, fixture, or mocked backend), and `unverified surfaces` (any platform, native container, or path not exercised).
