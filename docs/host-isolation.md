# Claude Code and Grok discovery

[Setup and migration](./reference.md#claude-code-and-grok) · [中文迁移步骤](./reference.zh-CN.md#claude-code-与-grok) · [Discovery list](./host-discovery.json)

In the v0.7.0 check on Windows, the private Claude profile added **zero** duplicate skills to Grok. Moving back to the global profile reproduced [the original conflict](https://github.com/parkth1026/pstack-orca/issues/13).

| Step in one temporary home | Official Grok skills | Collisions | Relevant roles |
| --- | ---: | ---: | ---: |
| Official pstack only | 60 | 0 | 2 |
| Add Codex, Cursor and Grok entries | 60 | 0 | 2 |
| Add private Claude Code | 60 | 0 | 2 |
| Switch Claude to global | 60 | 60 | 4 |
| Migrate Claude back to private | 60 | 0 | 2 |
| Remove the Claude registration | 60 | 0 | 2 |
| Add an unrelated global `teach` skill | 60 | 1 | 2 |
| Add private Claude Code again | 60 | 1 | 2 |

Grok 2.0.21 reported the official plugin as enabled at every step. All official skill paths and file digests stayed the same. The test checked the existing model rule digests and the loading of a temporary `.cursor/rules/pstack-models.mdc` fixture. The last two rows kept the original `user:teach` source and bytes.

Claude Code 2.1.346 listed 60 commands, `comment-sicko` and `poteto-agent` when initialized with the private directory. The empty default profile listed none of these entries. The installer recorded 61 skills. [`typescript-best-practices`](../tree/skills/typescript-best-practices/SKILL.md) declares TypeScript path filters and was absent from the initial command list in the empty project. This check does not establish on-demand loading, model execution or delegation.

## Reproduce

With the official pstack enabled in Grok and Claude Code available on PATH, run from a checkout. Pass the Claude executable as the first argument if necessary.

```sh
node scripts/verify-host-isolation.mjs
```

The [test](../scripts/verify-host-isolation.mjs) creates a temporary home and empty project. It uses the existing Grok plugin source for `inspect --json`, starts Claude with a separate configuration and sends only an initialization request. It removes the temporary home on exit. The saved list omits local paths and configuration contents.

To inspect your own environment, run `node scripts/check-grok-isolation.mjs`. It prints local paths. Review `managedByPort` and `otherOrUnknown` separately. A nonzero exit can indicate an unrelated conflict. Redact paths before sharing output. Project-local shared skills may still be visible in both tools.
