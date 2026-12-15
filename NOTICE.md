# Notice

This is a community port. It is not made, reviewed, or endorsed by Lauren Tan, Cursor, or the Orca team.

The README banner uses the [pstack logo](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/assets/logo.png) by [Lauren Tan (@poteto)](https://github.com/poteto) ([MIT](./tree/LICENSE)).

Initial Orca Plugin v2 base scaffold (`orca-plugin.json`, `main.mjs`, `skill-placement.mjs`, `adapter/orca.md`, `scripts/`, `test/`) is derived from [Tauri-EPO/pstack-orca](https://github.com/Tauri-EPO/pstack-orca) (`db1b064`, MIT license).

`tree/` is generated from [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan, MIT license. `tree/VERSION` names the pstack version and the `cursor/plugins` commit it came from. `scripts/build-tree.mjs` and `adapter/isolation.mjs` apply the port's adaptations: one adapter-routing line added under the title of each skill that uses Cursor names, `docs/harness/orca.md` and standalone host adapters (`docs/harness/codex.md`, `docs/harness/claude.md`, `docs/harness/antigravity.md`) added, Cursor-specific setup/delegation/transcript instructions rewritten to use the private runtime (`runtime/`), project skills written to `.agents/skills/` with a plain-file delegating stub in `.claude/skills/` and run notes to `.audit/` in the project, links to omitted files pointed at GitHub, and the guide images and `statechart` test corpus left out to keep the plugin small. `agent-placement.mjs` renders native `poteto-agent` and `comment-sicko` role files per host from `tree/agents/`.

For the five native profiles, the installer copies each skill's frontmatter into the stub it writes. For `poteto-mode`, `interrogate` and `poteto-help` in these stubs, it drops `disable-model-invocation: true` (and omits Codex's `agents/openai.yaml` policy), so these agents can load `poteto-mode` and `interrogate` from the user's words and use `poteto-help` to route any remaining manual skill by name. In `poteto-help`'s stub it also appends the list of remaining manual skill names to `description` and adds a direct-routing line pointing to `<pstack>/skills/<name>/SKILL.md`. The generated tree preserves upstream skill names and adapts the setup instructions in `poteto-help` for Orca.

The other Orca profiles share a `pstack-orca` entry per directory. It checks the active release and loads upstream skills and role definitions by path.

`scripts/build-tree.mjs` is adapted from `scripts/generate-pstack-harness-trees.mjs` in the same repository, MIT license.

`tree/skills/deslop` is copied unchanged from [cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit) by Cursor, MIT license, at the same commit as pstack. Its license text is `tree/LICENSE.cursor-team-kit`.

Report a problem with the port here, not to pstack.
