# Contributing to pstack for Orca

[English README](./README.md) · [开发与贡献](#开发与贡献) · [中文首页](./README.zh-CN.md)

[Search existing issues](https://github.com/parkth1026/pstack-orca/issues) · [Report a bug](https://github.com/parkth1026/pstack-orca/issues/new?template=bug.yml) · [Request a feature](https://github.com/parkth1026/pstack-orca/issues/new?template=feature.yml)

For agent problems, tell us which step failed. Did the status bar show the entry? Did the agent load the skill? Did a task run? Include the smallest reproducible example. Remove credentials, personal paths, private code and chat history.

For a documentation change, run these focused checks from the repository root with Node.js 22+. They compare the English and Chinese agent lists against the runtime and replay the [three notification cases](./examples/notification-retry/) in separate temporary directories.

```sh
node --test test/notification-retry.test.mjs
node --test --test-name-pattern "installation group" test/portable.test.mjs
```

## Check a change

Use a full Git checkout and Node.js 22 or later. The test suite reads historical commits. Orca CLI is needed for plugin validation. `release-entry` inspects committed HEAD. Preview placement before applying anything to a real profile.

```sh
node --test test/*.test.mjs
orca plugin validate . --json
orca plugin check . --json
orca plugin test ./ui --json
orca plugin release-entry . --json
node scripts/place.mjs install --detect-orca --dry-run
node scripts/doctor.mjs --home "$HOME"
```

The last command checks an existing installation. A missing or partial install can produce a nonzero exit code. Scope Orca's Node.js runner to `ui`. The vendored `watch-pr` tests require Bun and a POSIX shell. See the [host discovery checks](./docs/host-isolation.md) for the optional Claude Code and Grok integration test. Keep both READMEs and the [agent guides](./docs/orca-agents.md) in sync. In a pull request, include the commands you ran, their results and anything you could not verify.

## Rebuild the upstream tree

Compare upstream changes with [ADR-0001](./docs/adr/0001-orca-agent-cli.md) first. Keep the upstream workflow and role instructions. Check any Cursor model settings against Orca's per-CLI defaults. Document any new behavior difference and how to verify it.

Edit [the adapters](./adapter/) or [the generator](./scripts/build-tree.mjs). The generated `tree/` comes from the revision in [tree/VERSION](./tree/VERSION). Keep the upstream checkout outside this repository to stay below Orca's inspection limit. Use a fresh sibling directory for these commands.

```sh
git clone -c core.autocrlf=false https://github.com/cursor/plugins ../cursor-plugins
git -C ../cursor-plugins checkout --detach a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e
node scripts/build-tree.mjs ../cursor-plugins --check
```

After editing adapters, omit `--check` to regenerate `tree/`, review the diff and run the check again. Include your verification commands and results with your change.

## 开发与贡献

同步上游前先核对 [ADR-0001](./docs/adr/0001-orca-agent-cli.md)。保留官方工作流和角色指令。遇到 Cursor 选模规则，先检查是否会覆盖 Orca 中各 CLI 的默认设置。新增行为差异须说明原因和验证方法。

[搜索已有问题](https://github.com/parkth1026/pstack-orca/issues) · [反馈缺陷](https://github.com/parkth1026/pstack-orca/issues/new?template=bug.yml) · [提出需求](https://github.com/parkth1026/pstack-orca/issues/new?template=feature.yml)

反馈代理问题时，请说明状态栏是否显示入口、代理是否加载技能、任务是否执行。附上最小复现示例，删去凭据、个人路径、私有代码和聊天记录。

1. 使用包含完整历史的 Git 副本和 Node.js 22 或更新版本。执行[检查命令](#check-a-change)。插件校验依赖 Orca CLI。`release-entry` 检查已提交的 HEAD。`--dry-run` 预览安装，最后一条命令检查已有安装。未安装或安装不完整时，检查可能返回非零退出码。
2. 修改使用说明时同步更新中英文首页和[代理指南](./docs/orca-agents.zh-CN.md)。本文开头的两条测试命令会在三个临时目录中验证[通知样例](./examples/notification-retry/)，并核对中英文代理清单和实际代码。
3. 修改适配逻辑时，编辑 [adapter](./adapter/) 或[生成脚本](./scripts/build-tree.mjs)。按[上游重建步骤](#rebuild-the-upstream-tree)在仓库外准备独立副本，使用 [tree/VERSION](./tree/VERSION) 记录的提交。去掉 `--check` 重新生成 `tree/`，检查改动后再次运行校验。提交变更时附上验证命令和结果。
