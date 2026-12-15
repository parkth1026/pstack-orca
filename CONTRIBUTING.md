# Contributing to pstack for Orca

[English README](./README.md) · [开发与贡献](#开发与贡献) · [中文首页](./README.zh-CN.md)

Report port issues [in this repository](https://github.com/parkth1026/pstack-orca/issues). Include the plugin and Orca versions, OS, Node.js version, agent, installation source, command, expected behavior and actual output. Remove credentials, personal paths, private code and chat history.

## Check a change

Use a full Git checkout and Node.js 22 or later. The test suite reads historical commits. Orca CLI is needed for plugin validation. `release-entry` inspects committed HEAD. Preview placement before applying anything to a real profile.

```sh
node --test test/*.test.mjs
orca plugin validate . --json
orca plugin release-entry . --json
node scripts/place.mjs install --detect-orca --dry-run
node scripts/doctor.mjs --home "$HOME"
```

The last command checks an existing installation. A missing or partial install can produce a nonzero exit code. Keep the two READMEs in sync. The [notification example](./examples/notification-retry/) should fail before the fix and pass after it. Verify that the overwrite variant still fails.

## Rebuild the upstream tree

Edit [the adapters](./adapter/) or [the generator](./scripts/build-tree.mjs). The generated `tree/` comes from the revision in [tree/VERSION](./tree/VERSION). Keep the upstream checkout outside this repository to stay below Orca's inspection limit. Use a fresh sibling directory for these commands.

```sh
git clone -c core.autocrlf=false https://github.com/cursor/plugins ../cursor-plugins
git -C ../cursor-plugins checkout --detach a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e
node scripts/build-tree.mjs ../cursor-plugins --check
```

After editing adapters, omit `--check` to regenerate `tree/`, review the diff and run the check again. Include your verification commands and results with your change.

## 开发与贡献

移植版问题请提交到[本仓库](https://github.com/parkth1026/pstack-orca/issues)。请提供插件和 Orca 版本、操作系统、Node.js 版本、代理、安装来源、复现命令、预期行为和实际输出。删去凭据、个人路径、私有代码和聊天记录。

1. 使用包含完整历史的 Git 副本和 Node.js 22 或更新版本。执行[检查命令](#check-a-change)。插件校验依赖 Orca CLI。`release-entry` 检查已提交的 HEAD。`--dry-run` 预览安装，最后一条命令检查已有安装。未安装或安装不完整时，检查可能返回非零退出码。
2. 修改使用说明时同步更新中英文首页。验证[通知样例](./examples/notification-retry/)的三种实现。原始实现和覆盖写入应失败，只保留首次通知时应通过。
3. 修改适配逻辑时，编辑 [adapter](./adapter/) 或[生成脚本](./scripts/build-tree.mjs)。按[上游重建步骤](#rebuild-the-upstream-tree)在仓库外准备独立副本，使用 [tree/VERSION](./tree/VERSION) 记录的提交。去掉 `--check` 重新生成 `tree/`，检查改动后再次运行校验。提交变更时附上验证命令和结果。
