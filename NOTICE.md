# Notice

This is a community port. It is not made, reviewed, or endorsed by Lauren Tan, Cursor, or the Orca team.

The original [pstack logo](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/assets/logo.png) is by [Lauren Tan (@poteto)](https://github.com/poteto) ([MIT](./tree/LICENSE)).

Initial Orca Plugin v2 base scaffold (`orca-plugin.json`, `main.mjs`, `skill-placement.mjs`, `adapter/orca.md`, `scripts/`, `test/`) is derived from [Tauri-EPO/pstack-orca](https://github.com/Tauri-EPO/pstack-orca) (`db1b064`, MIT license).

`tree/` is generated from [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan, MIT license. `tree/VERSION` names the pstack version and the `cursor/plugins` commit it came from. `scripts/build-tree.mjs` adapts setup instructions and links to `adapter/orca.md`. It omits guide images and the statechart test corpus, names the Bun tests `.spec.ts` and adapts their mock GitHub CLI for Windows.

The **pstack setup** panel syncs 64 Markdown skill entries with companion scripts and 2 native roles (`poteto-agent` and `comment-sicko`) to Claude Code, Codex and Antigravity. See the [README](./README.md#permissions-and-local-files) for trusted-worker access and per-host removal.

`scripts/build-tree.mjs` is adapted from `scripts/generate-pstack-harness-trees.mjs` in [Tauri-EPO/pstack-orca](https://github.com/Tauri-EPO/pstack-orca), MIT license.

`tree/skills/deslop` is copied unchanged from [cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit) by Cursor, MIT license, at the same commit as pstack. Its license text is `tree/LICENSE.cursor-team-kit`.

Report a problem with the port here, not to pstack.
