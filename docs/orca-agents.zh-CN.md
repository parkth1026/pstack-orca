# Orca 代理兼容性

[中文首页](../README.zh-CN.md) · [English](./orca-agents.md)

## 查找自己的代理

在 Orca 项目终端中运行以下命令。它列出当前工作区所在机器上可用的代理。

```sh
orca agent installed --worktree current
```

第一列是代理 ID。例如，GitHub Copilot 对应 `copilot`，DeepSeek Harness 对应 `dsh`。用 ID 查下表或 [Orca 1.4.310 代理目录](https://github.com/stablyai/orca/blob/v1.4.310/src/shared/agent-launch/catalog/tui-agent-display-names.ts)。

点击状态栏的 **pstack** 检查已登记的入口。若缺少入口，先检查 **Settings → Agents**，启动一次该代理，再打开 **pstack setup**。勾选代理，预览路径，确认安装。

## 入口类型

前 5 个代理可以用原生命令。使用 Claude Code 时，请[从选定的配置目录启动](./reference.zh-CN.md#claude-code-与-grok)。其余 42 个都从通用入口开始，区别在于文件位置。

| 代理数与入口 | 代理 ID |
| --- | --- |
| 5 · [原生入口](../README.zh-CN.md#第一次使用) | `codex`, `claude`, `antigravity`, `omp`, `zcode` |
| 31 · [共享目录](#使用通用入口) | `amp`, `ante`, `autohand`, `cline`, `codebuff`, `command-code`, `copilot`, `crush`, `devin`, `droid`, `dsh`, `freebuff`, `gemini`, `goose`, `jcode`, `kilo`, `kimi`, `mimo-code`, `minimax-code`, `mistral-vibe`, `muse`, `openclaw`, `opencode`, `opencode2`, `pi`, `prime-agent`, `qoder`, `qoder-cn`, `qwen-code`, `reasonix`, `rovo` |
| 6 · [独立目录](#使用通用入口) | `aug`, `codebuddy`, `continue`, `kiro`, `openclaude`, `trae` |
| 5 · [私有目录](#使用通用入口) | `aider`, `claude-agent-teams`, `cursor`, `grok`, `hermes` |

<details>
<summary>入口文件在哪个目录？</summary>

入口文件为 `skills/pstack-orca/SKILL.md`。共享目录通常是 `~/.agents`，私有目录是 `~/.parkth1026-pstack-orca`。按表中顺序，6 个独立目录默认为 `~/.augment`、`~/.codebuddy`、`~/.continue`、`~/.kiro`、`~/.openclaude` 和 `~/.trae-cn`。当首选目录不可用、属于链接或已有其他来源的同名入口时，安装器可能改用私有目录。请复制状态栏中对应代理的实际路径。

这个版本的 Orca 为 44 个 ID 提供[安装规则](https://github.com/stablyai/orca/blob/v1.4.310/src/shared/skills/installation/skill-install-providers.ts)。Aider、Hermes 和 Claude Agent Teams 没有对应规则。移植版也将 Grok 和 Cursor 的入口放在各自的官方插件目录之外。Grok 仍可能发现 Claude Code 的全局技能，详见 [v0.6.0 冲突记录](https://github.com/parkth1026/pstack-orca/issues/13)。

</details>

## 使用通用入口

代理需要能读取文件、运行 Node.js 和 Orca CLI。在 **pstack** 中复制 `Orca portable entry (yes)` 旁边的 `SKILL.md` 完整路径。用该代理在 Orca 中新开聊天。将下文的 `<path>` 和 `copilot` 替换为实际路径和代理 ID。

**1. 首次运行配置。** 核对代理分工后再确认。

```text
读取 "<path>" 中的 pstack-orca 入口。
当前 Orca 代理 ID 是 copilot。
运行 setup-pstack。
```

**2. 单独发送第二条消息。** 代理应返回一条审查指令和指南链接。你可以再决定是否发起审查。

```text
读取 "<path>" 中的 pstack-orca 入口。
当前 Orca 代理 ID 是 copilot。
用 poteto-help 说明如何审查当前分支。
不要修改代码。
```

多个代理可以共用一个入口文件。入口按路径加载 61 个技能和 2 个角色定义。不同客户端对斜杠命令和自动发现的支持各异。状态栏只检查已安装的文件。要确认代理实际执行了任务，请核对任务结果。

## 子任务和裁判限制

下列清单说明各 CLI 的能力。支持指定模型的 CLI 也可以使用 Orca 默认设置。[ADR-0001](./adr/0001-orca-agent-cli.md) 说明工作流如何独立决定角色指令。

- 给发起任务的代理安装入口。Orca 通过 `orca agent installed --worktree current --json` 列出执行机器上的候选代理。接收任务的代理按绝对路径读取经过校验的发布包，无需在自己的技能目录安装入口。服务端还需接受[子任务启动参数](https://github.com/stablyai/orca/blob/v1.4.310/src/cli/specs/orchestration-worker-specs.ts#L47-L49)。
- 可以点名 Grok、Cursor，也可以在执行角色中指定它们。其他宿主自动选择协作代理时会跳过它们。官方插件、技能和设置保持独立。
- `codex`、`claude`、`antigravity`、`omp`、`copilot`、`muse` 和 `pi` 可以显式指定模型，前提是 Orca 的实时目录认可该选择。Arena 裁判的模型厂商必须已知，且与主会话不同。
- 对其余 40 个 ID，普通路由只传入 `--agent`，使用各代理的默认模型。这些代理不能担任 Arena 裁判。Orca 限制了 OpenCode 和 DeepSeek Harness 可选模型的场景。移植版对它们统一使用默认模型。可以通过[模型回退列表](./reference.zh-CN.md#代理优先级与模型回退)在 Grok 和 Cursor 上指定第三方模型。
- 自动测试用模拟数据覆盖 47 个 ID 的注册与路由。实际执行还取决于代理能否运行命令和使用所需工具。核对执行回执和结果后再判断任务是否完成。

## 本地开发

在 Orca 会话中运行 `node scripts/verify-orca-workers.mjs`。脚本在临时目录中只给 Codex 安装入口，查询当前工作树的代理列表，验证 Copilot、DSH 和 Grok 的点名路由、技能及角色路径。可在命令后追加空格分隔的代理 ID 来替换默认目标。

脚本会清理临时目录。退出码 0 表示全部通过，1 表示目标缺失或检查失败，2 表示代理 ID 无效。`dispatched: false` 表示脚本没有启动子任务。

在仓库根目录预览检测结果、单独预览 Copilot，或查询它的入口状态。以下命令不会安装技能。

```sh
node scripts/place.mjs install --detect-orca --dry-run
node scripts/place.mjs install --agent copilot --dry-run
node scripts/place.mjs status --agent copilot --json
```
