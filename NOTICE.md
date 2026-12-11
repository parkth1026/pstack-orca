# Notice

This is a community port. It is not made, reviewed, or endorsed by Lauren Tan, Cursor, or the Orca team.

Initial Orca Plugin v2 base scaffold (`orca-plugin.json`, `main.mjs`, `skill-placement.mjs`, `adapter/orca.md`, `scripts/`, `test/`) is derived from [Tauri-EPO/pstack-orca](https://github.com/Tauri-EPO/pstack-orca) (`db1b064`, MIT license).

`tree/` is generated from [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan, MIT license. `tree/VERSION` names the pstack version and the `cursor/plugins` commit it came from. The only changes to the sources' text are the ones `scripts/build-tree.mjs` makes, plus the one the installer makes in stubs, described in the next paragraph. The generator's are: one line added under the title of each skill that uses Cursor names, links to files the tree leaves out pointed at GitHub, `docs/harness/orca.md` added, and the guide images and the `statechart` test corpus left out to keep the plugin small.

The installer copies each skill's frontmatter into the stub it writes. For `poteto-mode`, `interrogate` and `poteto-help` in every agent's stubs, it drops `disable-model-invocation: true` (and omits Codex's `agents/openai.yaml` policy), so every agent can load `poteto-mode` and `interrogate` from the user's words and use `poteto-help` to route any remaining manual skill by name. In `poteto-help`'s stub it also appends the list of remaining manual skill names to `description` and adds a direct-routing line pointing to `<pstack>/skills/<name>/SKILL.md`. `tree/` keeps pstack's original frontmatter unchanged.

`scripts/build-tree.mjs` is adapted from `scripts/generate-pstack-harness-trees.mjs` in the same repository, MIT license.

Five skills in `tree/skills/` (`grilling`, `diagnosing-bugs`, `writing-for-agents`, `research`, `wizard`) are copied unchanged from [mattpocock/skills](https://github.com/mattpocock/skills) by Matt Pocock, MIT license, at the commit `tree/VERSION` names. His license text is `tree/LICENSE.mattpocock-skills`. This is not made, reviewed, or endorsed by Matt Pocock.

`tree/skills/deslop` is copied unchanged from [cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit) by Cursor, MIT license, at the same commit as pstack. Its license text is `tree/LICENSE.cursor-team-kit`.

Report a problem with the port here, not to pstack or to mattpocock/skills.
