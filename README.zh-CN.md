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

打开侧边栏 **pstack setup**，按单页三段入职流程操作：**1. 安装**（展示本机检测态、一键同步 `codex` / `antigravity` / `claude`，并列出其余可透传的已检测 CLI）、**2. Role Overrides**（可选稀疏覆盖 `code`、`judgment`、`swarm`、`reviewers`、`judge`，单角色支持主备顺延，并提供上游 `large` / `medium` / `small` 三档推荐预览，配置保存在 `~/.config/pstack-orca/config.json`）、**3. Quick Start**（核心原则、可复制 Prompt 模板、项目验证技能，以及一键在 Orca 内置浏览器大屏打开 **pstack Visual Guide**——含 4 阶放心挂机路线图、六大高频场景、3 张流程图、23 条可编辑提示词，以及上游指南总览与 10 个章节的中英双语全文，章内可一键对照。指南是单个自包含文件 `guide/index.html`，也可以直接从磁盘离线打开）。

打开右侧栏 **pstack prompts**（快捷键 `Mod+Alt+P`）使用可编辑快捷 Prompt 工作台（持久化在 `~/.config/pstack-orca/prompts.json`）：按场景查用法与示例、表单填空 `<占位符>`，一键填入当前 CLI 终端输入框（不自动回车）、直接发送到对话或新开 Agent。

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
