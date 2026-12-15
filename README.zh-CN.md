# pstack for Orca

[English](./README.md) · 简体中文

[![发布版本](https://img.shields.io/github/v/release/parkth1026/pstack-orca)](https://github.com/parkth1026/pstack-orca/releases/latest)
[![持续集成](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![MIT 许可](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**让一个 AI 编程助手写代码，再请其他助手用测试找出它漏掉的问题。**

在 [Orca](https://github.com/stablyai/orca) 里用你熟悉的 Agent (代理) 运行 [pstack](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack)。例如，用 Codex 写完修复后运行 `$interrogate`。当三个代理都已配置且可用时，Claude Code 和 Antigravity CLI 可以分别审查。Codex 会复跑验证命令，只报告能复现的问题。

[安装](#安装) · [试跑样例](#试跑样例) · [常用任务](#常用任务) · [47 个代理](./docs/orca-agents.md) · [指南](./tree/docs/guide/README.md)

![pstack for Orca，多个代理协作编写代码、审查改动并运行测试。](./docs/assets/pstack-for-orca.png)

[Lauren Tan (@poteto)](https://github.com/poteto) 创建了 pstack。[@parkth1026](https://github.com/parkth1026) 维护这个 Orca 社区移植版。[来源与改编说明](./NOTICE.md)

## 安装

准备 **Orca 1.4.248+**、**Node.js 22+**，并登录要使用的代理。在 **Settings → Agents** 中选择代理支持的默认模型和推理档位。使用 Antigravity CLI 时，先运行一次 `agy agents`。

```sh
orca plugin install parkth1026/pstack-orca
```

插件会运行本地 Node.js 进程，检测已安装的代理，写入原生技能和角色或通用入口。如果 Orca 返回 `approval_required`（退出码 3），请先核对权限。接受后，执行终端给出的完整批准命令。你也可以在 **Settings → Plugins** 中安装或更新。

1. 点击状态栏的 **pstack**。原生入口安装完整时，显示 `61/61 skills` 和 `2/2 native roles`。安装器会跳过用户自有文件。如果数量偏少，请先[检查冲突](./docs/reference.zh-CN.md#常见问题)。
2. 使用[通用入口](./docs/orca-agents.md#using-a-portable-entry)时，找到 `Orca portable entry (yes)`，复制状态栏显示的 `SKILL.md` 路径。按下表后的示例操作。
3. 在项目中**新开 Orca 聊天**。首次运行配置命令，核对代理分工后确认设置。所有代理共用一份配置。

| 代理 | 配置 | 获取帮助 | 启动任务 |
| --- | --- | --- | --- |
| Codex | `$setup-pstack` | `$poteto-help` | `$poteto-mode <目标>` |
| Claude Code、Antigravity CLI、OMP、ZCode | `/setup-pstack` | `/poteto-help` | `/poteto-mode <目标>` |

<details>
<summary>如何使用通用入口（以 Copilot 为例）</summary>

将 `<path>` 替换为状态栏显示的路径，将 `copilot` 换成[当前代理 ID](./docs/orca-agents.md)。先发送第一条请求，核对并确认配置，再单独发送第二条。

```text
读取 "<path>" 中的 pstack-orca 入口。
当前 Orca 代理 ID 是 copilot。
运行 setup-pstack。
```

```text
读取 "<path>" 中的 pstack-orca 入口。
当前 Orca 代理 ID 是 copilot。
用 poteto-help 说明如何审查当前分支。
不要修改代码。
```

</details>

## 试跑样例

**通知数量对了，为什么修复仍然可能出错？** Alice 的订单通知重试了一次。Bob 有相同编号的订单，Alice 还有另一笔订单。每个用户的每笔订单都应只保留第一次通知。

在本仓库的测试副本中，从根目录运行[样例](./examples/notification-retry/)。只需 Node.js，无需安装其他依赖或调用模型。

```sh
cd examples/notification-retry
node repro.mjs
```

首次运行应失败，退出码为 `1`。在 Orca 中打开仓库根目录，向 Codex 发送以下任务。其他原生入口把开头的 `$` 换成 `/`。

```text
$poteto-mode 修复重复通知问题。
工作目录为 examples/notification-retry/
每个用户、每个事件只保留第一次通知。
只改 notify.mjs。修复前后都在该目录
运行 node repro.mjs。
报告两次输出和退出码。不要提交。
```

自己再运行一次相同的测试命令。两种修复都会留下 3 条通知，只有一种保留了 Alice 的**第一次**通知。

| 实现 | 测试输出 | 退出码 |
| --- | --- | --- |
| 原始实现 | `FAIL  total=4  alice/order-7=[1,2]  others=true` | 1 |
| 覆盖旧通知 | `FAIL  total=3  alice/order-7=[2]  others=true` | 1 |
| 保留首次通知 | `PASS  total=3  alice/order-7=[1]  others=true` | 0 |

可直接对照[三种实现](./examples/notification-retry/README.md)。表中记录了[本地测试结果](./examples/notification-retry/repro.mjs)，未评估代理发现缺陷的概率。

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

从 v0.6.0 起，插件识别 [Orca 1.4.310 的 47 个代理 ID](./docs/orca-agents.md)。**5 个代理**安装原生技能和角色。**42 个代理**使用通用入口，需要能读取文件并运行 Node.js 和 Orca CLI。注册测试使用模拟数据。请用真实任务核对所选代理的能力。[兼容性与限制](./docs/reference.zh-CN.md#代理与运行模式)

插件包含 [pstack 0.15.51](./tree/VERSION) 的 60 个技能、[deslop](./tree/skills/deslop/SKILL.md) 和[两个角色定义](./tree/agents/)。它复用 Orca 的代理默认配置，保留 Grok 和 Cursor 的官方插件文件。不同工具可共用项目技能。

## 帮助与维护

- **安装和运行会改哪些文件？** 在私有仓库使用前，先查看[文件、配置和任务委派说明](./docs/reference.zh-CN.md#插件会写入哪些文件)。
- **更新或卸载插件。** 运行 `orca plugin list --json` 查找对应的 `pluginKey`，再按[更新与卸载步骤](./docs/reference.zh-CN.md#更新与卸载)操作。
- **哪些环境已测试？** [CI (持续集成)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml) 在 Linux、macOS 和 Windows 运行测试。实际任务还需核对参与的代理和执行结果。
- **获取帮助。** 阅读 [10 章使用指南](./tree/docs/guide/README.md)或[常见场景与陷阱](./tree/docs/guide/10-recipes-and-pitfalls.md)，也可以[反馈移植版问题](https://github.com/parkth1026/pstack-orca/issues)。

[开发与贡献](./CONTRIBUTING.md#开发与贡献) · [更新记录](./CHANGELOG.md) · [MIT 许可](./LICENSE) · [来源与改编](./NOTICE.md)
