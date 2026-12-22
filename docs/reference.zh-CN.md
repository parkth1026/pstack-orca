# 代理与模型配置参考

[返回首页](../README.zh-CN.md) · [English](./reference.md) · [配置工作流](../tree/skills/setup-pstack/SKILL.md)

## 代理与运行模式

插件为以下 5 个原生入口安装技能，以及 `poteto-agent` 和 `comment-sicko` 两个角色。在 Orca 内，首次使用时运行配置命令并核对分工。下表最后一列说明**在 Orca 外**运行同一个代理时的行为。

| Agent (代理) | 技能与角色目录 | 独立终端模式 |
| --- | --- | --- |
| Codex | `$CODEX_HOME/skills` 和 `$CODEX_HOME/agents`。默认根目录为 `~/.codex`。 | `codex-native` |
| Claude Code | [所选配置目录](#claude-code-与-grok)下的 `skills/` 和 `agents/`。新安装默认使用 `~/.parkth1026-pstack-orca/claude-profile`。 | `claude-native` |
| Antigravity CLI | `~/.gemini/antigravity-cli/skills` 和 `~/.gemini/config/agents`。先运行 `agy agents`。 | `antigravity-native` |
| OMP (oh-my-pi) | `~/.omp/agent/skills` 和 `~/.omp/agent/agents` | `catalog`，依赖 Orca 模型目录 |
| ZCode | `~/.zcode/skills` 和 `~/.zcode/agents` | `catalog`，依赖 Orca 模型目录 |

三种 `*-native` 模式沿用当前会话的模型和推理档位，无需运行 Orca 配置。审查只在本地进行，无法启动 Arena。在 Orca 内，5 个原生入口允许自动发现 `poteto-mode`、`interrogate` 和 `poteto-help`。其余技能需按名称调用。

从 v0.6.0 起，另外 [42 个 Orca 代理 ID](./orca-agents.md) 可通过指定文件路径调用技能。ZCode 可以用默认模型执行任务。Codex、Claude Code、Antigravity CLI、OMP、Copilot、Muse 和 Pi 可以指定通过模型目录校验的模型。其余 40 个代理在普通路由中使用默认模型，不能担任 Arena 裁判。Grok 和 Cursor 还可以通过[模型回退列表](#代理优先级与模型回退)指定第三方模型。

## Orca 如何选择代理

根据 [ADR-0001](./adr/0001-orca-agent-cli.md)，首次配置 Orca 时，六项日常分工使用 `current-cli`。同一份配置在 Codex 会话中传入 `--agent codex`，在 Claude Code 会话中传入 `--agent claude`。两者都无需父模型编号。Orca 沿用当前 Agent CLI（代理命令行工具）的默认值，省略 `--model` 和 `--effort`。当前 CLI 或必需的模型目录不可用时，派工停止。此别名不能附加模型或推理强度，也不能用于裁判。

在 Codex 中运行 `$setup-pstack`。其他原生入口使用 `/setup-pstack`。如需切换已有分工，选择 **Customize**，把指定行改为 `current-cli`，例如 `bug-fix: current-cli`。核对预览后确认。单独复查会保留已有选择。首次配置可从官方规则读取预算和评审、竞赛席位。若要导入日常分工，须在确认前明确选择 `cursor` 或 `claude`，只从所选来源读取这些分工。

| 角色 | 当前配置向导的建议与限制 |
| --- | --- |
| 功能开发与重构、缺陷修复、性能优化、迭代优化、判断与文案、Swarm 工作代理 | `current-cli` 跟随当前 CLI。只填 CLI 名称时，各会话都使用指定 CLI 的默认值。用 `agent model [effort]` 可指定模型和可选的推理强度。 |
| `interrogate reviewers` | 有多个代理时，`peer-1` 和 `peer-2` 优先从 Codex、Claude Code、Antigravity CLI 中选择当前代理以外的代理。其次使用其他符合条件的代理，最后可回退到当前代理。只有一个可用代理时，默认只安排一个审查者。 |
| `arena runners` | 在两个独立的 Git worktree (工作树) 中生成候选实现。一个代理也能执行两份任务。 |
| `arena cross-judge pool` | 按顺序选一名裁判，默认 `peer-1, peer-2`（禁止回退到主会话自身）。支持带模型目录的宿主默认透传（单一厂商目录作为 `static` 席位、多厂商目录作为 `dynamic` 席位并在启动回执校验）以及显式指定已知厂商模型。Arena Phase A 要求至少存在一个与主会话异厂商的 `static` 保底席位，否则在生成候选方案前停止。 |

不同代理可能使用同一家厂商的模型。[Interrogate](../tree/skills/interrogate/SKILL.md) 会复跑命令，验证审查发现。[Arena](../tree/skills/arena/SKILL.md) 按同一组标准比较候选方案，整合后再测试。

## 工作代理角色和模型继承

按已安装的 [Orca 派工规则](../tree/docs/harness/orca.md#plan-every-orca-worker)操作。主会话提供任务和工作流。运行时仅根据工作流返回 `role` 和 `roleReason`。每个工作代理校验受管版本并读取 `worker.md`。工作代理不再选择模型或继续派工。

| 角色 | 追加的执行要求 |
| --- | --- |
| `generalPurpose` | 校验 `worker` 入口并执行任务。无需加载完整技能或角色文件 |
| `poteto-agent` | 校验并读取角色、适配器和完整的 `poteto-mode`，含原则索引。按需读取具体原则 |
| `comment-sicko` | 校验角色。任务书直接包含一份角色正文。只允许修改指定范围内的注释 |

1. `models.mjs route` 只预览模型。`plan-worker` 生成任务书及摘要，不启动工作代理。普通辅助任务用 `helper`。点名只读评审用 `review` 和 `named`。
2. `start-worker` 接收原请求、计划编号、席位编号和工作树选项。它重新计算计划，用标准输入把任务书交给本机 Orca。同一主会话、项目目录和席位编号只允许启动一次。`.audit/pstack-dispatch/` 保存占位记录和回执，不保存任务正文。启动结果不明时查 Orca 记录，禁止换编号盲重试。
3. 完成或恢复前，用相同输入执行 `inspect-worker`。它比对实际派发、任务书和可用的入口校验记录。检查 `poteto-agent` 时，在外层加入 `principles` 数组。按读取顺序列出工作代理报告的 `principle-*` 名称。未知时省略。`readEvidence` 要求按任务书顺序逐个用 `Get-Content -Raw` 或 `cat` 读文件，并比对完整输出。记录截断、声明缺失或命令无法识别时保留未验证状态。派工结束后，若 Orca 的投影缺少宿主，启动记录和执行记录必须同时确认宿主。`verify-worker` 仅比对调用者提供的数据。角色实际读取、原生身份和任务结果需分别取证。

功能开发、问题调查、修复、文案和普通辅助任务使用 `poteto-agent`。评审、验证、Swarm、Interrogate 和 Arena 席位使用 `generalPurpose`。只读审查跳过注释清理。只有 `no-comments` 使用注释清理角色。已保存的 `auto` 和 `inherit-parent` 保持同样的角色分工。两者即使在路由预览中没有显示模型，`plan-worker` 也要求提供父会话的实际宿主和准确模型编号。编号未知或无法指定时，规划停止。

## 代理优先级与模型回退

Orca 临时关闭某个代理后，默认的 `arena runners` 会在派发前跳过它。此规则适用于本地配置中只写了两个代理名的组合。系统保留可用席位，从健康的代理中选择未占用的代理补位。没有可用替补时停止派发。重新启用代理后，下一次按原顺序选择。点名代理、指定模型和裁判资格仍按原规则检查。

在 Codex 中输入以下请求。其他代理使用 `/setup-pstack`。

> $setup-pstack 给 Opus 5.5 设置代理优先级。首选 Copilot，其次 Antigravity，最后 OMP。先预览，保留现有角色设置。

在 **Customize → Model fallback** 中核对每个代理的模型 ID、推理档位、首个可用选项与跳过原因。确认后，设置和角色表一起保存在私有的 `pstack-models.md` 中。下面是一条示例配置。

```text
fallback/opus-5.5: copilot claude-opus-5.5, antigravity claude-opus-5-5, omp github-copilot/claude-opus-5.5
```

可以直接指定 `opus-5.5`，或把某个角色设为 `bug-fix: fallback/opus-5.5`。在 Orca 中运行 `node "<pstack>/runtime/models.mjs" route codex --fallback opus-5.5` 可查看选择结果。名称是用户设置的标签。系统只按顺序检查列出的精确 ID，不猜测模型是否等价。只有清单中明确写出的第三方模型可以通过 Grok 或 Cursor 指定。裁判不使用此列表。改变预算会保留列表内的推理档位。

系统按列表检查下一项。跳过条件有四个。代理已关闭。模型目录读不到。模型或推理档位不可用。该选项正在冷却。全部不可用时停止。模型目录不能读取剩余额度。

任务启动之后，只有额度耗尽或速率限制会切换到下一项。父会话调用 `failover`。输入是启动结果里的 `fallback.choice`，以及 worker 的错误文本。运行时写入一条冷却记录。运行时返回下一条路由。其他错误停止。到达 `until` 后，该选项恢复。错误文本没有重置时间时，等待 60 秒。错误文本给出重置时间时，使用该时间。最长 14 天。裁判不使用这次切换。点名代理不使用这次切换。

打开 **pstack setup**。选择 **Order model fallback**。可以调整已保存列表的顺序。可以从模型目录添加模型。确认后保存。面板使用与 setup 相同的预览令牌。对话配置仍然可用。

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

## Claude Code 与 Grok

Grok 能发现 `~/.claude` 下的技能和角色。使用官方 pstack 时，请在 **pstack setup** 中取消勾选 **Use global Claude Code profile**。旧版全局入口会保留原位置，直到你预览并确认迁移。安装程序会先核对旧文件和目标路径，只迁移本插件登记的入口。个人技能和登录数据留在原处。

Claude 的隔离目录单独保存[设置、凭据和历史记录](https://code.claude.com/docs/en/env-vars)，首次启动可能需要重新登录。用下面的命令启动 Claude，或让 Orca 启动的 Claude 进程继承相同的环境变量。如果启动器无法传入变量，可以从终端启动，或选择其他已登记的代理。默认 Claude 会话看不到隔离目录中的命令。

```sh
CLAUDE_CONFIG_DIR="$HOME/.parkth1026-pstack-orca/claude-profile" claude
```

使用 PowerShell 时，请在新终端执行下面的命令。用完后关闭该终端。

```powershell
$env:CLAUDE_CONFIG_DIR = Join-Path $HOME '.parkth1026-pstack-orca/claude-profile'
claude
```

也可以在源码根目录依次执行预览、迁移和检查。要切回全局目录，请将两条命令中的 `private` 都改为 `global`。这可能让 [Grok 再次出现同名冲突](./host-isolation.md)。指定 `--agent` 时，程序也会刷新已登记的代理。省略 `--agent` 时，命令会选择所有已初始化的原生代理。加上 `--detect-orca` 还会选中检测到的通用代理。

```sh
node scripts/place.mjs install --agent claude --claude-profile private --dry-run
node scripts/place.mjs install --agent claude --claude-profile private
node scripts/doctor.mjs --home "$HOME"
```

## 常见问题

| 现象 | 处理方法 |
| --- | --- |
| `approval_required`，退出码 3 | 核对权限、版本和仓库。接受后执行终端给出的完整批准命令。 |
| 缺少技能或角色 | 在命令面板运行 **pstack: Show installed skills and native roles**。检查配置目录、本地改动和同名文件。保留自己的文件。解决冲突后在 **pstack setup** 预览并确认，再新开聊天。 |
| `Installation locked` 或 `Interrupted installation` | 等写入进程退出后，运行 **pstack: Recover an interrupted installation**，再预览并确认。也可重试原安装或卸载命令。状态查询、诊断和预览只读。 |
| `Recovery conflict` 或 `Unmanaged bundle` | 备份提示中的文件、登记表和恢复日志。对照可信备份，确认后再移走个人文件。旧版中断后若缺少归属记录，需要手动核对。不要删锁、恢复日志或整个配置目录来强行重试。 |
| `Missing or changed host root: codex` | 核对 `.hosts.json` 登记的目录。只为本次命令指定原安装的 `CODEX_HOME`。不同账号的终端可能指向不同目录。 |
| `Source host unavailable (not registered)` | 在 **pstack setup** 中为发起任务的代理安装入口，确认后新开会话。 |
| `Host unavailable in Orca` | 在执行任务的工作树运行 `orca agent installed --worktree current --json`。核对代理 ID。若列表里已有该代理，检查发起者的技能入口是否仍指向旧版发布包。 |
| 审查代理没有启动 | 重新运行配置，检查可用代理、所选模型和执行回执。状态栏只检查安装文件。 |
| Arena 没有合格的裁判 | 给裁判指定厂商已知且与主会话厂商不同的模型。普通任务和审查仍可使用。 |
| 发现多个安装实例 | 运行 `orca plugin list --json`，按安装来源核对 `pluginKey`。本地目录安装与 Git 安装可能使用不同的键。 |

## 更新与卸载

在 **Settings → Plugins** 更新。也可以把 `<pluginKey>` 替换为上面查到的值，运行 `orca plugin update <pluginKey>`。更新后，在 **pstack setup** 预览并确认，再新开聊天。激活插件和查询状态都不会添加代理。要单独移除某个代理，在源码根目录执行 `node scripts/place.mjs uninstall --agent claude`，将 `claude` 换成目标 ID。

卸载时，先在 Orca 命令面板运行 **pstack: Remove skills from my agents**。再运行 `orca plugin uninstall <pluginKey>`。卸载会保留模型配置和用户自有技能。

[开发与贡献](../CONTRIBUTING.md#开发与贡献) · [报告移植版问题](https://github.com/parkth1026/pstack-orca/issues)
