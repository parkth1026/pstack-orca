# pstack for Orca

[English](./README.md) · 简体中文

[![CI](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![MIT 许可](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**聚焦 Orca 原生多 Agent CLI（代理命令行工具）编排与纯 Markdown 薄角色注入的 [pstack](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack) 插件。**

插件直接将 61 个纯 Markdown 技能与 2 个原生角色写入全局目录。跨 CLI 任务通过 `orca orchestration worker-start` 与 `--spec-file` 注入角色指令。不配置时（`routing: {}`）全部职责沿用 Orca **Settings > Agents** 默认值；需要时可按职责稀疏覆盖 `code`、`judgment`、`swarm`、`reviewers`、`judge` 的 CLI、模型与 effort，并可单项恢复默认。

## 安装

需要 **Orca 1.4.248+** 与 **Node.js 22+**。

```sh
orca plugin install parkth1026/pstack-orca
```

打开唯一的侧栏面板 **pstack setup**。

1. **安装** 会检测本机 CLI（命令行工具）。选择 Codex、Antigravity 或 Claude Code 同步技能。
2. **Role Overrides（角色覆盖）** 可选配五个角色。可预览上游 `large`、`medium`、`small` 三档预设，也可为单角色选择主备 Agent。设置保存在 `~/.config/pstack-orca/config.json`。
3. **Quick Start（快速入门）** 收录 37 个普通技能、24 条可手动调用的工程原则，另列 13 条流程示例。输入命令名、中英文场景或分类，匹配的分组会自动展开。Codex 选 `$`，Claude Code 和 Antigravity 选 `/`，再一键复制命令。

点击 **打开完整可视化指南**，在 Orca 中阅读总览和 10 章全文。每章都能切换中英文，还可查看四阶段自主工作路线、六个场景和三张流程图，检索目录，填写并复制 23 条提示词模板。把 [guide/index.html](guide/index.html) 单文件发给同事，双击即可离线使用。

插件的 trusted worker（受信任工作进程）使用当前用户账户运行，清单不申请额外的 Orca 权限。

也可以在仓库目录运行安装 CLI：

```sh
node scripts/install.mjs sync --hosts codex,antigravity
node scripts/install.mjs status
node scripts/install.mjs remove --hosts codex
```

检测到旧版 `~/.parkth1026-pstack-orca` 或 `~/.pstack-orca` 残留时，`sync` 返回 `legacy_detected` 并暂停写入。确认路径后执行 `node scripts/install.mjs cleanup-legacy --confirm`（或在面板点击清理）。

## 一等安装宿主

| 宿主 | 技能目录 | 原生角色目录 |
| --- | --- | --- |
| Codex | `~/.agents/skills/`（共享，另写 57 个 `agents/openai.yaml`） | `~/.codex/agents/*.toml` |
| Antigravity CLI | `~/.agents/skills/`（共享） | `~/.gemini/config/agents/*.md` |
| Claude Code | `~/.claude/skills/`（同机 Grok 可见） | `~/.claude/agents/*.md` |

其余已安装 Orca CLI 仍可作为 `routing` 中的透传目标。

## 试跑样例

从根目录运行离线[通知重试样例](./examples/notification-retry/)（需要 **Node.js 22+**）：

```sh
cd examples/notification-retry
node repro.mjs --compare
```

| 实现 | 测试输出 | 退出码 |
| --- | --- | --- |
| `current` | `FAIL  total=4  alice/order-7=[1,2]  others=true` | 1 |
| `overwrite` | `FAIL  total=3  alice/order-7=[2]  others=true` | 1 |
| `keepFirst` | `PASS  total=3  alice/order-7=[1]  others=true` | 0 |

## 参考文档

- [Orca 适配说明](./adapter/orca.md)
- [参考手册](./docs/reference.zh-CN.md)
- [ADR-0001](./docs/adr/0001-orca-agent-cli.md)
- [贡献指南](./CONTRIBUTING.md)
- [更新记录](./CHANGELOG.md)
