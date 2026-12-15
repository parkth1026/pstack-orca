# 代理与模型配置参考

[返回首页](../README.zh-CN.md) · [English](./reference.md) · [配置工作流](../tree/skills/setup-pstack/SKILL.md)

## 代理与运行模式

插件为以下 5 个原生入口安装技能，以及 `poteto-agent` 和 `comment-sicko` 两个角色。在 Orca 内，首次使用时运行配置命令并核对分工。下表最后一列说明**在 Orca 外**运行同一个代理时的行为。

| Agent (代理) | 技能与角色目录 | 独立终端模式 |
| --- | --- | --- |
| Codex | `$CODEX_HOME/skills` 和 `$CODEX_HOME/agents`。默认根目录为 `~/.codex`。 | `codex-native` |
| Claude Code | `~/.claude/skills` 和 `~/.claude/agents` | `claude-native` |
| Antigravity CLI | `~/.gemini/antigravity-cli/skills` 和 `~/.gemini/config/agents`。先运行 `agy agents`。 | `antigravity-native` |
| OMP (oh-my-pi) | `~/.omp/agent/skills` 和 `~/.omp/agent/agents` | `catalog`，依赖 Orca 模型目录 |
| ZCode | `~/.zcode/skills` 和 `~/.zcode/agents` | `catalog`，依赖 Orca 模型目录 |

三种 `*-native` 模式沿用当前会话的模型和推理档位，无需运行 Orca 配置。审查只在本地进行，无法启动 Arena。在 Orca 内，5 个原生入口允许自动发现 `poteto-mode`、`interrogate` 和 `poteto-help`。其余技能需按名称调用。

从 v0.6.0 起，另外 [42 个 Orca 代理 ID](./orca-agents.md) 可通过指定文件路径调用技能。ZCode 可以用默认模型执行任务。Codex、Claude Code、Antigravity CLI、OMP、Copilot、Muse 和 Pi 可以指定通过模型目录校验的模型。其余 40 个代理只用默认模型，不能担任 Arena 裁判。

## Orca 如何选择代理

在 Codex 中运行 `$setup-pstack`。其他原生入口使用 `/setup-pstack`。确认前先查看配置预览。再次运行可以检查已保存的分工。如果某个角色不可用，可以恢复该代理，或在 **Customize** 中替换它。其他可用角色仍可继续工作。

| 角色 | 推荐配置 |
| --- | --- |
| 功能开发、重构、缺陷修复、性能优化、迭代优化、文案和并行任务 | `inherit-parent` 优先使用当前符合条件的代理。 |
| `interrogate reviewers` | 有多个代理时，`peer-1` 和 `peer-2` 优先从 Codex、Claude Code、Antigravity CLI 中选择当前代理以外的代理。其次使用其他符合条件的代理，最后可回退到当前代理。只有一个可用代理时，默认只安排一个审查者。 |
| `arena runners` | 在两个独立的 Git worktree (工作树) 中生成候选实现。一个代理也能执行两份任务。 |
| `arena cross-judge pool` | 按顺序选一名裁判，默认 `peer-1, peer-2`（禁止回退到主会话自身）。支持带模型目录的宿主默认透传（单一厂商目录作为 `static` 席位、多厂商目录作为 `dynamic` 席位并在启动回执校验）以及显式指定已知厂商模型。Arena Phase A 要求至少存在一个与主会话异厂商的 `static` 保底席位，否则在生成候选方案前停止。 |

不同代理可能使用同一家厂商的模型。[Interrogate](../tree/skills/interrogate/SKILL.md) 会复跑命令，验证审查发现。[Arena](../tree/skills/arena/SKILL.md) 按同一组标准比较候选方案，整合后再测试。

## 模型和成本

日常更换模型时，在 Orca **Settings → Agents** 或代理的命令行工具中调整。插件只指定代理时，会省略 `--model` 和 `--effort`。此时使用代理的默认配置，可能与当前聊天选择的模型不同。

在配置流程中使用 **Change budget** 可调整已明确指定的推理档位。下表给出档位上限。它不会限制 Token (词元) 用量、费用或代理数量。

| 预算 | 主任务与裁判 | 并行任务与审查 |
| --- | --- | --- |
| `small` | `medium` | `low` |
| `medium`（默认） | `high` | `medium` |
| `large` | `xhigh` | `high` |

[模型路由程序](../runtime/models.mjs) 会检查明确指定的模型 ID 和目录中标有 `isDefault` 的模型，排除名称中含有 `grok`、`cursor` 或 `xai` 的模型。沿用代理默认配置时，最终模型由 Orca 或代理的命令行工具决定。

## 插件会写入哪些文件

- **安装文件**。本地 Node.js 进程将发布包存到 `~/.parkth1026-pstack-orca/releases/<sha256>/`。调用前会检查发布包和受管入口。安装器跳过同名用户文件。如果项目内存在同名技能，请核对实际加载来源。
- **模型配置**。用配置命令管理 `~/.parkth1026-pstack-orca/config/pstack-models.md`。首次配置可读取 `~/.cursor/rules/pstack-models.mdc` 和 `~/.claude/rules/pstack-models.md` 的兼容规则。`@cursor` 和 `@claude` 引用会跟随原规则更新。插件不会改写这两份官方规则。
- **项目文件**。创建项目技能时，完整文件放在 `.agents/skills/`，转发文件放在 `.claude/skills/`。插件也会查找 `.cursor/skills/` 中已有的技能。部分工作流会写入 `decisions.tsv` 或 `.audit/`。分享前请检查内容。
- **任务委派**。审查代理可能在独立工作树中收到未提交的改动。处理私有代码前，请核对代理和相关服务的数据政策。审查指令要求代理保留原代码。运行后请检查工作树。

[Orca 适配说明](../tree/docs/harness/orca.md)列出了代理检查、项目边界，以及如何用 Orca 工作树、GitHub CLI 和浏览器工具处理 Cursor 专属功能。

## 常见问题

| 现象 | 处理方法 |
| --- | --- |
| `approval_required`，退出码 3 | 核对权限、版本和仓库。接受后执行终端给出的完整批准命令。 |
| 缺少技能或角色 | 在命令面板运行 **pstack: Show installed skills and native roles**。检查目录是否初始化、入口是否改动、是否同名。保留自己的文件。解决冲突后运行 **pstack: Install or update skills for my agents**，再新开聊天。 |
| 审查代理没有启动 | 重新运行配置，检查可用代理、所选模型和执行回执。状态栏只检查安装文件。 |
| Arena 没有合格的裁判 | 给裁判指定厂商已知且与主会话厂商不同的模型。普通任务和审查仍可使用。 |
| 发现多个安装实例 | 运行 `orca plugin list --json`，按安装来源核对 `pluginKey`。本地目录安装与 Git 安装可能使用不同的键。 |

## 更新与卸载

在 **Settings → Plugins** 更新。也可以把 `<pluginKey>` 替换为上面查到的值，运行 `orca plugin update <pluginKey>`。更新后新开聊天。

卸载时，先在 Orca 命令面板运行 **pstack: Remove skills from my agents**。再运行 `orca plugin uninstall <pluginKey>`。卸载会保留模型配置和用户自有技能。

[开发与贡献](../CONTRIBUTING.md#开发与贡献) · [报告移植版问题](https://github.com/parkth1026/pstack-orca/issues)
