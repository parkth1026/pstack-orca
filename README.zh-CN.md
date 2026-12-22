# pstack for Orca

[English](./README.md) · 简体中文

[![发布版本](https://img.shields.io/github/v/release/parkth1026/pstack-orca)](https://github.com/parkth1026/pstack-orca/releases/latest)
[![持续集成](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![MIT 许可](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**让一个 AI 编程助手写代码，请其他助手找出问题，再用同一条命令复现。**

在 [Orca](https://github.com/stablyai/orca) 里用 [pstack](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack) 审查分支、修复缺陷或比较方案。例如，在 Codex 中运行 `$interrogate`。如果你已配置 Claude Code 和 Antigravity CLI 参与审查，它们可以独立测试这次改动。Codex 会复跑验证命令，只报告能复现的问题。

[离线试跑](#试跑样例) · [安装](#安装) · [47 个代理](./docs/orca-agents.zh-CN.md) · [常用任务](#常用任务) · [帮助](#帮助与维护)

官方 pstack 在 Cursor 内选择模型。在 Orca 中，[工作流决定角色](./docs/adr/0001-orca-agent-cli.md)。首次配置时，日常派工使用 `current-cli`，沿用当前 Agent CLI（代理命令行工具）的默认模型和推理强度。已有配置保持不变。参见[切换方法](./docs/reference.zh-CN.md#orca-如何选择代理)。

![pstack for Orca，多个代理协作编写代码、审查改动并运行测试。](./docs/assets/pstack-for-orca.png)

[Lauren Tan (@poteto)](https://github.com/poteto) 创建了 pstack。[@parkth1026](https://github.com/parkth1026) 维护这个 Orca 社区移植版。[来源与改编说明](./NOTICE.md)

## 安装

准备 **Orca 1.4.248+** 和 **Node.js 22+**。先启动并登录你要使用的 Agent (代理)。如果使用 Antigravity CLI，先运行一次 `agy agents`。代理的默认设置在 **Settings → Agents** 中。

```sh
orca plugin install parkth1026/pstack-orca
```

1. 核对本地 Node.js 进程申请的权限。如果 Orca 返回 `approval_required`（退出码 3），接受后执行终端给出的批准命令。已安装的用户可以在 **Settings → Plugins** 更新。
2. 打开侧边栏的 **pstack setup**，勾选需要主动启动 pstack 的代理，点击 **Preview changes**。已登记的入口会一起更新。只接收子任务的代理无需安装入口。
3. 核对写入路径，点击 **Confirm install**。点击 **Cancel** 不会写入文件。

**同时使用 Grok 和 Claude Code 时**，请保持 **Use global Claude Code profile** 未勾选。旧版用户可在预览前取消勾选，迁移已登记的入口。之后要[用隔离目录启动 Claude](./docs/reference.zh-CN.md#claude-code-与-grok)，才能看到这些命令。

### 第一次使用

点击状态栏的 **pstack**。原生入口安装完整时会显示 `61/61 skills` 和 `2/2 native roles`。数量偏少时，先[检查缺失项](./docs/reference.zh-CN.md#常见问题)。

在 Orca 中选择代理，**新开聊天**。按下方示例分两次发送消息。第一次配置时，核对并确认代理分工。所有代理共用一份配置。第二次询问用法时，代理应返回一条审查指令和指南链接。你可以再决定是否启动审查。

**Codex**

```text
$setup-pstack
```

```text
$poteto-help 怎么审查当前分支？
```

**Claude Code、Antigravity CLI、OMP 或 ZCode**

```text
/setup-pstack
```

```text
/poteto-help 怎么审查当前分支？
```

**Copilot 等其余 42 个代理**使用通用入口。复制 `Orca portable entry (yes)` 旁的 `SKILL.md` 路径，再[按示例发送两条消息](./docs/orca-agents.zh-CN.md#使用通用入口)。

## 试跑样例

**两种修复都留下了 3 条通知，哪一种丢掉了 Alice 的首次通知？** Alice 的订单通知重试了一次。Bob 有相同编号的订单。Alice 还有另一笔订单。每个用户的每笔订单都应只保留首次通知。

[下载当前源码 ZIP](https://github.com/parkth1026/pstack-orca/archive/refs/heads/main.zip) 并解压，或使用最新的 `main` 分支副本。从根目录运行[离线样例](./examples/notification-retry/)。只需 **Node.js 22+**，无需安装 Orca、下载依赖或调用模型。

```sh
cd examples/notification-retry
node repro.mjs --compare
```

看输出里的 `alice/order-7`。`[2]` 表示重试覆盖了首次通知。`[1]` 表示保留了首次通知。对照命令展示三种结果，正常退出码为 `0`。最后一列是用 `node repro.mjs` 单独测试每种实现时的退出码。

| 实现 | 测试输出 | 退出码 |
| --- | --- | --- |
| `current` 原始实现 | `FAIL  total=4  alice/order-7=[1,2]  others=true` | 1 |
| `overwrite` 覆盖旧通知 | `FAIL  total=3  alice/order-7=[2]  others=true` | 1 |
| `keepFirst` 保留首次通知 | `PASS  total=3  alice/order-7=[1]  others=true` | 0 |

<details>
<summary>在 Orca 中让代理修复这个问题</summary>

在 Orca 中打开仓库副本或解压后的根目录。向 Codex 发送以下任务。其他原生入口把开头的 `$` 换成 `/`。

```text
$poteto-mode 修复重复通知问题。
工作目录为 examples/notification-retry/
每个用户、每个事件只保留首次通知。
只改 notify.mjs。修复前后都在该目录
运行 node repro.mjs。
报告两次输出和退出码。不要提交。
```

自己在样例目录运行 `node repro.mjs`。修复前退出码应为 `1`，修复后应为 `0`。可直接[对照两种修复](./examples/notification-retry/solutions.mjs)。这个样例验证代码行为，未评估代理发现缺陷的概率。

</details>

## 常用任务

选择你要完成的任务。以下示例使用 Codex 命令。

| 目标 | 示例 |
| --- | --- |
| 了解陌生分支 | `$poteto-help 修改代码前，应该怎样调查这个分支？` |
| 修复缺陷 | `$poteto-mode 先复现问题，修复后再运行失败的测试。` |
| 审查改动 | `$interrogate 检查重试修复是否丢失数据。不要修改代码。` |
| 比较方案 | `$poteto-mode 用 Arena 比较两种设计，用同一组测试验收。` |
| 复用验证步骤 | `$create-verification-skill 记录如何在本地验证这个应用。` |
| 记录决策 | `$show-me-your-work 为这次任务保留决策记录。` |

### 一次审查如何进行

```mermaid
flowchart LR
  A[Codex 编写代码] --> B[Claude Code 审查]
  A --> C[Antigravity CLI 审查]
  B --> D[Codex 复跑验证命令]
  C --> D
  D --> E[报告能复现的问题]
```

图中是一种可用配置。[Interrogate](./tree/skills/interrogate/SKILL.md) 优先选择其他可用代理，也可能回退到当前代理。如果没有复现任何问题，它会说明结果。修复需要单独发起。

[Arena](./tree/skills/arena/SKILL.md) 在独立的 Git worktree (工作树) 中比较候选方案。裁判和主会话的模型必须来自不同厂商。审查和 Arena 都会增加模型调用。启动大型任务前，先了解[模型路由和预算](./docs/reference.zh-CN.md#模型和成本)。

## 代理支持

从 v0.6.0 起，插件识别 [Orca 1.4.310 的 47 个代理 ID](./docs/orca-agents.zh-CN.md)。**5 个代理**安装原生技能和角色。**42 个代理**使用通用入口，需要能读取文件并运行 Node.js 和 Orca CLI。注册测试使用模拟数据。请用真实任务核对所选代理的能力。[兼容性与限制](./docs/reference.zh-CN.md#代理与运行模式)

插件包含 [pstack 0.15.51](./tree/VERSION) 的 60 个技能、[deslop](./tree/skills/deslop/SKILL.md) 和[两个角色定义](./tree/agents/)。它复用 Orca 的代理默认配置，保留 Grok 和 Cursor 的官方插件文件。不同工具可共用项目技能。

## 帮助与维护

- **安装与审查问题**　[恢复中断的安装](./docs/reference.zh-CN.md#常见问题)，或[检查 Grok 技能冲突](./docs/host-isolation.md)。请保留安装锁和恢复日志。
- **私有代码与配置**　先了解[文件写入和任务委派范围](./docs/reference.zh-CN.md#插件会写入哪些文件)。已有安装请查看[更新与卸载步骤](./docs/reference.zh-CN.md#更新与卸载)。
- **深入了解**　[10 章使用指南](./tree/docs/guide/README.md) · [常见场景与陷阱](./tree/docs/guide/10-recipes-and-pitfalls.md) · [CI (持续集成) 结果](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
- **反馈**　[搜索已有问题](https://github.com/parkth1026/pstack-orca/issues) · [反馈缺陷](https://github.com/parkth1026/pstack-orca/issues/new?template=bug.yml) · [提出需求](https://github.com/parkth1026/pstack-orca/issues/new?template=feature.yml)

[开发与贡献](./CONTRIBUTING.md#开发与贡献) · [更新记录](./CHANGELOG.md) · [MIT 许可](./LICENSE) · [来源与改编](./NOTICE.md)
