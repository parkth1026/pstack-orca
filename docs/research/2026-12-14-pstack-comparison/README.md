# pstack-orca 和官方 pstack 有哪些区别

2026-12-14 · Windows · [逐项核对 60 个技能、22 套流程和 2 个角色](inventory.md) · [本地使用说明](../../../README.md)

> **范围更新**　[首版只交付 Orca 插件](orca-scope.md)。下文记录 `0.2.0` 的对比结果，原先对独立模式的改进建议已暂缓。当前验收见 [0.3.0 真实派发和重放](../2026-12-14-orca-acceptance/README.md)。

**我们的版本保留了原版的工程原则，改了谁来执行、用什么模型、怎样验收。** 最明显的变化发生在新功能开发。官方 Cursor 版要求对有多种合理实现的功能发起 Arena (多方案竞赛)。我们的独立模式把实现交给同一宿主的子智能体。若用户明确要求跨厂商裁判，独立模式会停在派发之前。需要这项能力时再用 Orca。

**交付范围有一个关键差异。** 本机安装与当前工作区是 `0.2.0`，内容摘要为 `bd58d65eb644`。本次查询的[远端主分支](https://github.com/parkth1026/pstack-orca/tree/9b7431786aa1c747159beabd6094f781eff24639)仍为 `0.1.0`，首页只有两行。外部用户直接克隆主分支，拿不到下文的新版体验。

## 1. 先按任务选择

| 想做什么 | 官方 pstack | 我们的独立模式 | 我们在 Orca 中 |
|---|---|---|---|
| 第一次使用 | Cursor 或官方 Claude 插件。推荐先配置模型，也有默认值 | Codex、Claude Code、Antigravity CLI 安装后直接开始 | 先确认私有模型配置，再委派产出任务 |
| 解释代码、查原因 | 按调查流程只读取证 | 同样可以只读调查 | 可在主会话调查，单纯查找无需启动 Orca 执行器 |
| 修复缺陷 | 先复现，逐步排除假设，委派修复，在同一环境复验 | 父会话先看到预期失败，子智能体修改，父会话看差异并重测 | 保留详细流程，按配置派发，可换宿主 |
| 开发新功能 | 先设计、拆分任务。多个合理方案触发 Arena | 先证明行为缺失，再同宿主实现。原版整套设计检查不再逐项强制 | 能派多个候选、找异厂商裁判，再合并和复测 |
| 只读审查 | `interrogate` 默认多名评审，分别提供可复现证据 | 本地只读，列出位置、证据和影响。跳过多模型评审和改注释 | 可按角色表并行评审。只读靠任务约束和事后核对 |
| 夜间运行、云端并行 | Cursor 有循环和云端能力。官方 Claude 版已有部分限制 | 受当前宿主工具限制 | 可在本机并行、分工作树、收回执。没有随包提供 Cursor 云端环境 |
| 继续使用 Grok | 本机 Grok 加载原版 | 移植版不注册 Grok | 从 Orca 启动 Grok 也保留原版。Grok 不参与移植版派单 |

**使用建议**　日常排查、修复和小功能直接用所在宿主。需要不同厂商独立判断、多个实现同时竞争，或统一管理多个工作树时，选 Orca。需要 Cursor 的云端执行、自动唤醒和 Bugbot 集成时，优先用官方 Cursor 版。

## 2. 原版是哪一份

| 对照物 | 本次核对结果 | 如何理解 |
|---|---|---|
| [Lauren Tan 的官方 pstack](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack) | `0.15.51`，我们固定在 `a0ddd1a6` | 主对照。Cursor 直接使用此目录 |
| [官方 Claude Code 版](https://github.com/cursor/plugins/tree/67f6abcbeaa4b549c30f7fd7074424b3f747dcab/harness/pstack/claude-code) | 官方从同一份源码生成，含 60 个技能和 2 个角色 | 官方已经支持 Claude。比较 Claude 体验时以这个版本为准 |
| 本机 Grok 2.0.21 | 官方插件内 643 个文件的相对路径和内容全部匹配。636 个文本文件有换行差异，7 个文件原始字节相同 | 可以作为原版内容基准。工具行为还取决于 Grok |
| [Tauri-EPO 社区移植版](https://github.com/Tauri-EPO/pstack-orca/tree/db1b064eb9712b30543fcbaf69d47c7642434ea4) | 我们参考的 `0.3.1`，提交 `db1b064` | 提供了早期 Orca 插件框架，单独列在第 8 节 |
| [我们的工作区](../../../orca-plugin.json) | 插件 `0.2.0`，使用 pstack `0.15.51`。安装摘要和入口生成代码匹配 | 三个版本号各自独立，不能按数字大小判断新旧 |

本次同时查了[上游主分支快照](https://github.com/cursor/plugins/commit/67f6abcbeaa4b549c30f7fd7074424b3f747dcab)和[版本清单](https://github.com/cursor/plugins/blob/main/pstack/plugin.json)。主分支提交比我们固定的提交新。两处的 `pstack`、`harness/pstack`、`cursor-team-kit/skills/deslop` 三个 Git 目录摘要逐一相等。**这三部分没有上游内容差距。差异来自移植和宿主能力。**

### 保留了多少

| 对象 | 官方 | 我们 | 核对结果 |
|---|---:|---:|---|
| 顶层技能 | 60 | 61 | 保留 60 个，另带 `deslop`。原版也会调用它，来源是 cursor-team-kit |
| 工程原则 | 24 | 24 | 23 份文件完全相同，1 份仅增加宿主指引。主技能的原则索引完全一致 |
| Playbook (任务流程) | 22 | 22 | 9 份完全相同，13 份有改动。还有些相同文件会调用已改动的子流程 |
| Agent (智能体) 角色 | 2 | 2 | `poteto-agent` 负责受托任务，`comment-sicko` 负责注释审查。五端分别注册 |
| 模型分工 | 9 类 | 9 类 | 分类沿用。独立模式不读分工表，Orca 模式使用私有表 |

逐个比较 `SKILL.md`，**34 份字节相同，5 份只增加宿主指引，5 份只改名称或引用并可能增加宿主指引，16 份另改了操作规则或路径**。这是互斥统计。入口校验和宿主适配还会影响所有技能。不能把文件相同率当成功能通过率。[完整清单与口径](inventory.md)

## 3. 从安装到第一次交付

### 安装入口和第一条命令

| 环境 | 获取方式 | 用户在项目里输入 | 入口背后的区别 |
|---|---|---|---|
| 官方 Cursor | `/add-plugin pstack` | `/poteto-mode` | 可在 Cursor 中设为 Custom Mode (自定义模式)，后续轮次继续使用 |
| 官方 Claude | `/plugin marketplace add cursor/plugins` 后执行 `/plugin install pstack@cursor-plugins` | `/pstack:poteto-mode` | 官方市场包。用 Claude 插件管理器更新 |
| 本机 Grok | 保留现有官方安装 | 在技能列表选择官方 `poteto-mode` | 本次核对来源，没有重新安装或向 Grok 模型发任务 |
| 我们的 Codex | `node scripts/place.mjs install --agent codex` | `$poteto-mode` | 在 `$CODEX_HOME/skills` 和 `agents` 注册，角色用 TOML |
| 我们的 Claude | `node scripts/place.mjs install --agent claude` | `/pstack-orca:poteto-mode` | 新开 `claude` 即可。命令和角色都有 `pstack-orca:` 前缀 |
| 我们的 Antigravity CLI | 先用 `agy agents` 初始化，再安装 `--agent antigravity` | `/poteto-mode` | 技能在 `~/.gemini/antigravity-cli/skills`，角色在 `~/.gemini/config/agents` |
| 我们的 oh-my-pi 和 ZCode | 分别安装 `--agent omp`、`--agent zcode` | 用宿主的 `poteto-help`、`poteto-mode` 入口 | 分别注册在 `~/.omp/agent`、`~/.zcode`。独立启动时仍需 Orca 模型目录 |

安装命令在本仓库根目录执行。先登录并初始化目标宿主，准备 Node.js。首次使用可以将主命令换成 `poteto-help`。每个新任务显式写主命令最稳妥。官方入口见[官方安装说明](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/README.md)。我们的入口见[安装器](../../../skill-placement.mjs)和[角色生成器](../../../agent-placement.mjs)。

### 为什么只有 Claude 保留插件形式

这里有两种插件。**Claude 插件**让 Claude 发现带前缀的命令和角色。**Orca 插件**在 Orca 中提供安装、状态栏和卸载。运行独立 Claude 不需要安装 Orca 插件。真正负责跨宿主派发的是 Orca 的编排服务和命令行。

1. 早期对照中，放进 Claude 用户技能目录或常规用户插件缓存会让 Grok 也看到移植版。一次[缓存对照](../2026-12-13-five-host-isolation/grok-filter.md)中，Grok 多发现了 61 个技能和 2 个角色。
2. 只传 `--plugin-dir` 可隔离，但忘记参数时 Claude 返回 0 个命令和 0 个角色。把插件目录环境变量写进 Claude 设置，又会覆盖 Orca 注入的插件。
3. 当前安装器在 `~/.claude/settings.json` 的 `extraKnownMarketplaces` 和 `enabledPlugins` 中登记私有本地目录。Claude 直接读取该目录，保留原进程变量。没有执行常规的 `claude plugin install`，也没有给 Grok 加过滤项。
4. 另外四端实测可通过各自的技能和角色目录完成发现。它们使用独立目录，避开 `~/.agents/skills` 和 `~/.claude/skills` 等共享来源。

[当前启动和隔离实验](../2026-12-14-claude-startup/README.md)覆盖了首次启动、新会话、保留旧启动参数、卸载和重装。[Claude 设置代码](../../../claude-settings.mjs)还会检查同名缓存、来源冲突和显式禁用。若真实账户的 `CLAUDE_CONFIG_DIR` 指向非默认目录，当前安装器会停止安装。

### 发现技能和理解用户意图

原版 60 个技能中有 59 个声明仅手动触发。`setup-pstack` 是例外。我们的安装入口还为 `poteto-mode`、`interrogate`、`poteto-help` 去掉手动限制，并把其余手动技能名放进帮助入口。加上 `deslop`，每端共有 5 个入口没有手动限制。Codex 还为另外 56 个入口写了禁止隐式调用的策略。实际是否自动选中由宿主决定。

0.2.0 将 `tdd`、`teach`、`unslop` 分别改名为 `pstack-tdd`、`pstack-teach`、`pstack-unslop`。[0.3.1 已恢复官方原名](../../../README.md#031-技能名称变更)。当前 Claude 入口为 `/pstack-orca:tdd` 等。

## 4. 同一句需求会怎样执行

以“修复重试造成的重复通知，保留每个用户和事件的首条通知”为例。

| 阶段 | 原版 Cursor 的流程要求 | 独立模式 | Orca 模式 |
|---|---|---|---|
| 选流程 | 匹配 `bug-fix`，按步骤开任务清单 | 先核对宿主、版本、技能和角色来源 | 同样核对来源，派发前再核对模型路线 |
| 复现 | 主会话复现，定位根因，用运行证据排除错误假设 | 父会话先跑失败测试，确认失败原因符合预期 | 沿用详细调查流程，调用本地项目工具或 Orca 终端 |
| 修改 | 委派给配置的修复角色 | 只能派给同宿主 `poteto-agent`。必要委派失败时停止 | 产出交给 Orca worker (执行器)，可由另一个宿主完成 |
| 验收 | 同一使用场景复验，优先让失败测试先进入提交历史 | 父会话审查差异，重跑原命令和相关检查 | 收到完成回执后检查实际产物，需要时读取执行记录 |
| 交付 | 流程包含组织提交和进入 Pull Request (合并请求) 步骤 | 默认本地交付，发布需用户提出 | 依任务授权和实际工具执行，未实测自动合并全流程 |

**值得重视的差距**　[修复](../../../tree/skills/poteto-mode/playbooks/bug-fix.md)和[新功能](../../../tree/skills/poteto-mode/playbooks/feature.md)开头让独立模式用一段短流程替换后面的详细步骤。原版的根因分析、设计拆分、多个方案竞争、分步提交等要求因此不再全部由这两份流程逐项保证。主技能仍保留设计和验证原则。对没有现成失败测试的界面问题，独立流程也没有像原版那样详细说明如何补充运行证据。以上是规则差距，不能据此断定每次执行都会漏步骤。

### 实际结果和等待时间

[同题对照](../2026-12-13-pstack-orca-user-journey.md)使用 Claude Code 2.1.346、Sonnet 5.5、相同推理档位和三个独立项目。三份实现都只改了一行，去掉了去重键中的重试次数。独立复测均从 `同一用户同一事件 2 条、总计 4 条` 变为 `同一用户同一事件 1 条、总计 3 条`。

| 2026-12-13 的单次样本 | 实际修改者 | 修复耗时 | 新会话复查 |
|---|---|---:|---|
| 官方 Claude 版 | 主会话 | 14.8 秒 | 把成功结果误报为失败 |
| Tauri-EPO `0.3.1` | 主会话 | 17.4 秒 | 识别通过 |
| 我们的旧包 `28269dea2103` | 子智能体，父会话复核 | 47.4 秒 | 识别通过 |

三版文字都要求委派。实际只有当时的移植版留下了子智能体编辑记录。时间包括启动和模型等待。**每版仅一次，无法推导当前版更慢、更快或质量更好。** [原始事件摘要](../2026-12-13-journey-live/evidence.json)保留了版本和耗时。

当前包 `bd58d65eb644` 的 [Claude 实测](../2026-12-14-claude-startup/README.md)使用 Haiku 5.5 低档。三轮记录 19 个父会话。最终 7 次依次完成帮助、配置说明、调查、修复、新功能、故意引入回归后的审查、恢复后复查。两次写任务均有子智能体编辑和父会话复测。新增功能返回 `[true,false,true,true]`。删掉用户标识后总数降至 2，审查准确定位第 2 行。

我们也遇到过模型把实际值 3、预期值 3 误判为失败。最后一轮还多启动了一个子智能体。它只读取了指令，没有修改文件。**主会话仍需检查输出、断言、退出码和差异。** 多一份回执能帮助定位问题，不能保证模型判断正确。

## 5. 模型和多智能体

### 同一个宿主有两种行为

[模式选择](../../../runtime/execution.mjs)根据进程的 Orca 会话或终端标记判断。普通终端即使能找到 `orca` 命令，三端仍走独立模式。带标记时，五端都进入 `orca`。OMP 和 ZCode 在外部进入 `catalog`，需要 Orca 模型目录，产出委派仍受本地宿主能力限制。

| 决策 | 官方 Cursor | 官方 Claude | 我们的独立模式 | 我们的 Orca 或目录模式 |
|---|---|---|---|---|
| 没有配置 | 可用内置默认值，推荐先配置 | 从原版默认值映射到 Claude | 直接用当前会话 | 允许查看帮助。缺少有效配置时停止模型委派 |
| 模型文件 | `~/.cursor/rules/pstack-models.mdc` | `~/.claude/rules/pstack-models.md` | 不靠私有表，不在初始化时写表 | `~/.parkth1026-pstack-orca/config/pstack-models.md` |
| 首次选择 | 默认大档，主要工作 Opus 5.5 的 `xhigh-fast` | 映射为 Claude 支持的模型和档位，去掉 `fast` | 模型和推理档位跟随父会话 | 推荐中档。查已装宿主和模型，先预览再确认 |
| 自动选择 | `auto` 和 `inherit-parent` 表示当前对话模型 | 省略模型参数，非 Claude 模型也按适配规则处理 | 委派时省略模型和档位 | 两个别名都解析为当前宿主在目录中唯一的默认模型，可能与对话模型不同 |
| 模型不可用 | 按原版规则尝试同系列或默认值，并说明 | 受 Claude 的模型列表限制 | 不切换到另一宿主 | 未配置、目录拒绝、版本或配置变化均停止，需重新核对 |
| 重新设置 | 写入整份规则，处理历史默认值，提供两项可选验证技能 | 写入 Claude 规则目录 | `setup-pstack` 解释如何在宿主切换模型 | 已有效时返回 `unchanged`。换档保留已有选择，写前复查、写后读回 |

来源为[官方模型规则](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/setup-pstack/SKILL.md)、[官方 Claude 适配表](https://github.com/cursor/plugins/blob/main/pstack/docs/harness/claude-code.md)、[我们的配置引导](../../../adapter/setup-pstack.md)和[运行时代码](../../../runtime/models.mjs)。

两边都有 9 类分工。前五类是功能与重构、缺陷修复、性能、持续指标优化、判断与写作。其余四类是 Arena 候选、Arena 裁判池、Swarm (并行任务) 和 Interrogate (对抗审查)。这 9 类决定如何选模型，与安装时的两个角色定义分开计算。

**本机配置里有一个容易误读的地方。** 这次只读复核返回 `small`、9 类分工、12 个配置席位、3 种实际路线。主要工作和 Swarm 使用 `gpt-6-luna high`，另两条是 `claude-haiku-5-5 low` 和 `gemini-4-hydrogen low`。程序接受这份表并返回 `unchanged`。推荐小档对主要工作的目标是 `medium`，并行工作是 `low`。自定义配置可以保留更高档位。预算标签不能当作实际用量限制，12 个席位也不代表每次发出 12 次请求。

### 三种并行方式分别看

| 能力 | 原版设计 | 独立模式 | Orca 模式 |
|---|---|---|---|
| Swarm | 拆分、竞速或混合。Cursor 默认使用云端执行 | 用已验证的同宿主角色。缺少必要的云端或多模型条件时停止 | 用多个执行器并行，汇总结果。写任务可用独立 Git worktree (工作树) |
| Arena | 默认 3 名候选。优先由非父模型厂商裁判。模型被拒时原版允许尝试替代或说明跳过裁判 | 在分发候选之前停止 | 推荐 2 个候选席位，至少 2 席。先确认有异厂商裁判，实际只选 1 名。缺裁判就停止 |
| Interrogate | 默认多名审查者独立验证，主会话复验每个发现。没有胜出者 | 普通审查只在本地进行。明确要求多厂商时告知不可用 | 使用独立评审配置。审查执行器没有系统级只读保证，应核对文件状态 |

原版的跨厂商设计依赖宿主能调用对应模型。官方 Claude 遇到非 Claude 型号时可沿用会话模型，因此原版列了三席，也不等于在 Claude 中实际使用了三个独立模型。[官方 Arena](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/arena/SKILL.md) · [移植版 Arena](../../../tree/skills/arena/SKILL.md) · [审查](../../../tree/skills/interrogate/SKILL.md) · [并行](../../../tree/skills/swarm/SKILL.md)

Orca 模式把输出型任务交给后台执行器。主会话按完成通知继续，可以检查任务记录、实际启动参数和工作树。上一次[三厂商 Arena 实测](../2026-12-13-five-host-isolation/arena-e2e.md)中，Codex 和 Claude 分别实现检查器，Antigravity 使用 Gemini 评审，合成结果通过 98 个用例。那一轮还发现了主会话写错的验收条件。它证明这个组合曾跑通，当前包没有重跑这次竞赛。

## 6. 工作记录、验证和自动化

| 场景 | 原版行为 | 移植版行为及代价 |
|---|---|---|
| 调用另一个技能 | 官方 Claude 按本地文件读取，原版角色缺路径时有搜索规则 | 每次进入技能或角色先运行 `runtime/check.mjs`。核对安装登记、摘要、项目同名文件和宿主。多一次命令，也多一个权限失败点 |
| 回看会话 | 原版可以搜索工作区的历史记录，官方 Claude 映射到其项目记录 | `recall`、`reflect`、`automate-me`、`eval` 和接续流程只接受可确认同工作区、宿主和版本的记录。没有材料时，相关历史步骤无法完成 |
| 项目技能 | Cursor 的 `.cursor/skills`，Claude 适配到 `.claude/skills` | 放在 `.pstack-orca/skills`，按路径读取。现有宿主目录里的项目技能不会自动搬过来 |
| 决策记录和暂停 | 默认 `decisions.tsv` 或 `.audit`。暂停记录可放在临时目录 | 每次在 `.pstack-orca/runs/<宿主>/<版本>/<运行号>/` 新建记录。便于追溯，跨版本恢复受限 |
| 验证界面或命令行 | 原版引用 cursor-team-kit 的 `control-ui`、`control-cli` | 独立模式用项目验证工具、浏览器或本地命令。Orca 可用自身终端、浏览器和桌面工具。只有 `deslop` 随包附送 |
| 自动化 | Cursor 源码含 Benny 的 Slack 问题分诊和复现模板。官方 Claude 包也省略了它们 | 不带 Benny。`make-bot-ui` 只作参考，允许本地模拟，不启动外部机器人 |
| 云端与提交 | Cursor 可用云端智能体、Bugbot 和内建提交工具 | Orca 用本地工作树隔离修改，不能提供独立云端机器。可处理已有评审留言，仓库操作依赖可用工具及授权 |
| 多轮等待 | Cursor 提供 `/loop` | 有宿主循环工具时使用它，否则需继续会话。能收工作完成通知，不能据此承诺整夜自动运行 |
| 清理工作树 | 原版脚本会检查 Cursor 聊天使用情况 | 我们取消历史扫描，使用情况未知时保留。Orca 创建的工作树通过 Orca 管理 |

具体规则见[宿主隔离与替换](../../../adapter/isolation.mjs)、[入口检查](../../../runtime/check.mjs)、[Orca](../../../adapter/orca.md)、[Codex](../../../adapter/codex.md)、[Claude](../../../adapter/claude.md)和[Antigravity](../../../adapter/antigravity.md)。

这些规则分两层。检查程序能拒绝登记不符、文件被改或来源冲突。模型是否按顺序调用工具、评审是否只读、是否真用了异厂商裁判，还需查回执。若宿主先选中另一个项目技能，本版入口可能根本没有执行。当前隔离范围是插件发现、配置和路由。同一账户仍可访问其他目录。

## 7. 更新、卸载与 Grok 共存

官方 Claude 版通过市场更新。我们的版本把主体放在 `~/.parkth1026-pstack-orca/releases/<摘要>`，用 `.hosts.json` 登记各端入口。Orca 插件激活时只检查，显式安装才更新。换版前先看 `--dry-run`。

1. **只选一端也可能更新五端。** `--agent claude` 用于新增 Claude 或处理它的启动设置。已登记的宿主共用一个版本。上次真实升级中 Claude 变更 126 个文件，另四端各 124 个，共 622 个。本次重复预演五端均为 0。只更新其他端不会把旧版 Claude 自动改成普通启动。
2. **冲突时保留个人文件。** 手改文件、未知来源、同名缓存或锁定文件都可能中止操作。Windows 短时占用会重试。持续占用仍可能阻止回滚。旧版迁移脚本只处理已明确核对过的完整旧安装。见[升级记录](../2026-12-14-p0/README.md)和[迁移说明](../../../README.md#从本仓旧版本迁移)。
3. **按端卸载，历史版本和私有模型配置保留。** 卸载 Claude 时只撤销本安装器拥有的登记和对应索引。撤下某一端后，配置仍可能引用它。反过来，先配置单端再装第二端，也不会自动给裁判池补上另一家厂商。[此前两种顺序都做过对照](../2026-12-13-pstack-orca-user-journey.md)。
4. **安装有效不代表任务已执行。** `status` 和 `doctor` 检查文件和版本。宿主加载、模型可用、任务派发、结果正确是四个独立问题。

### 本机 Grok 核对

| 检查项 | 当前用户环境 | 临时用户目录，沿用官方插件 |
|---|---:|---:|
| 官方技能 / 角色 | 60 / 2 | 60 / 2 |
| 移植版或未知同源入口 | 0 | 0 |
| 与官方同名的独立技能 | 3 | 0 |
| 用户的官方模型规则已加载 | 是 | 否，临时目录未复制规则 |

当前严格检查返回 **1**。三处同名来自 `~/.agents/skills` 下的独立 `tdd`、`teach`、`unslop`。本次 `inspect` 列出官方的 `pstack:tdd`、`pstack:teach`、`pstack:unslop` 和对应的 `user:` 入口。未发现移植版插件、技能或角色。此前升级前后官方目录、登记表、配置和模型规则的摘要一致。结论只覆盖已测版本的发现和文件变化，未证明所有模型调用都会选对同名技能。[隔离检查](../../../scripts/check-grok-isolation.mjs) · [升级前后记录](../2026-12-14-claude-startup/README.md)

## 8. 与 Tauri-EPO 参考版单独比较

| 项目 | [Tauri-EPO 0.3.1](https://github.com/Tauri-EPO/pstack-orca/blob/db1b064eb9712b30543fcbaf69d47c7642434ea4/README.md) | 我们的 0.2.0 |
|---|---|---|
| 技能来源 | 同一版官方 60 个、`deslop`、Matt Pocock 的 5 个，共 66 个 | 官方 60 个加 `deslop`，共 61 个。没有捆绑 `grilling`、`diagnosing-bugs`、`writing-for-agents`、`research`、`wizard` |
| 安装目标 | Claude、Codex、Antigravity、Cursor、Grok | 保留前三个，另加 OMP、ZCode。主动排除 Cursor、Grok |
| 发现位置 | Claude 用 `.claude/skills`，Codex 用 `.agents/skills`，还会向 Grok 写入口 | Claude 私有目录，其余四端用各自目录。避免向共享目录发布 |
| 角色 | 包内有 2 份角色说明。历史 Claude 对照没发现对应注册角色 | 五端分别注册两个角色。检查角色用 `role:comment-sicko` 等，不能按同名技能查找 |
| 委派 | 从外部可执行安装命令。交付型委派按 Orca 工作流处理 | 三端原生委派。Orca 模式保留跨宿主派发和回执 |
| 更新 | 启动插件时可自动刷新旧入口。各端共享主副本 | 只显式更新。保留共享版本，增加预演、并发检查和回滚 |
| 共同点 | 帮助入口列手动技能、放开 3 个入口、Orca 后台执行器、按宿主注册和体检 | 这些设计来自社区参考版。我们的主要增量是独立执行、宿主隔离和版本核验 |

因此，共享升级、后台回执和 Orca 执行器只读约束也见于社区参考版。官方单宿主安装没有我们这条五端联动升级路径。官方 Claude 同样受 Cursor 专有功能限制。[来源声明](../../../NOTICE.md) · [参考版安装代码](https://github.com/Tauri-EPO/pstack-orca/blob/db1b064eb9712b30543fcbaf69d47c7642434ea4/skill-placement.mjs)

## 9. 最值得收敛的差异

| 优先级 | 用户会遇到什么 | 建议和可验证的完成条件 |
|---|---|---|
| P0 | 从远端安装拿到旧代码，帮助链接也可能指向旧内容 | 确认发布范围后，从对外版本全新安装。外部项目可直接运行帮助、修复、审查，安装摘要与发布记录一致 |
| P0 | 同一条 `poteto-mode` 在独立和 Orca 模式下执行的检查不同 | 保留原版的根因分析、设计拆分和同场景验收，只替换受宿主约束的步骤。用无现成测试的界面缺陷和多方案功能各做一次对照 |
| P1 | 看见 61/61 就以为可以跨厂商评审。新增或撤下宿主后，旧配置可能缺人或失效 | 在新任务开始前显示当前模式、可用路线和裁判资格。卸载前列出受影响的角色。分别测试单端加第二端、双端撤一端 |
| P1 | 预算名与实际档位不一致 | 同时显示预算、逐角色实际档位和手动覆盖项。用本机 `small` 加 `high` 配置验证 |
| P1 | 教程仍叫用户使用 Cursor 的自定义模式或循环 | 按宿主生成示例。核对[旧的自定义模式提示](../../../tree/docs/guide/02-poteto-mode.md)和[自主运行流程](../../../tree/skills/poteto-mode/playbooks/autonomous-run.md)，移除在该宿主不能执行的承诺 |
| P1 | 对照样本不足，无法判断额外检查值不值得 | 用同版本 Claude、同模型和权限，分别在官方版和当前版重复运行调查、修复、多方案功能、只读审查。记录首次成功率、耗时、调用量、越界修改和误报 |

建议保留私有登记、Grok 隔离、显式升级和父会话复测。**优先缩小两种执行模式在工程步骤上的差距。** 继续增加技能数量无法解决上表前两项。

## 10. 证据范围与复核

| 证据 | 确认了什么 | 没有确认什么 |
|---|---|---|
| 本轮重新检查 | 目录和文件差异、五端安装有效、当前模型配置、Grok 来源。80 项回归测试全通过 | 没有发起新模型任务、修改个人安装或发布 |
| 本轮两组进程环境 | 五端各核对帮助、主技能、设置、两个角色。移除 Orca 标记和保留标记各一次，共 50 次通过。两种环境都拒绝 Grok 和 Cursor 入口 | 调用的是入口校验程序，未逐一启动 50 次宿主 |
| [当前包 Claude](../2026-12-14-claude-startup/evidence.json) | 本轮重放 7 个发现阶段、最终 7 个会话的证据和 5 项样本结果 | 非交互命令行。未测试完整图形界面和任意版本兼容性 |
| [前一版三端独立实测](../2026-12-14-p0/evidence.json) | `602854cdd447` 的 28 个父会话，本轮重放 Codex 9、Claude 9、Antigravity 10 个记录并复测样本 | 旧版 Claude 需传启动参数。Codex 和 Antigravity 未在当前包重跑全流程 |
| [早期角色实测](../2026-12-13-five-host-isolation/native-roles.md)与[第五端补测](../2026-12-13-five-host-isolation/antigravity-roles.md) | 五端曾实际调用两种原生角色 | OMP、ZCode 没有同等级的完整写任务验收。22 套流程也未逐套跑完 |

以下命令从仓库根目录执行。前四项检查源文件和样本。后三项依赖本机安装。最后一项以零重名为通过标准。

```powershell
node scripts/build-tree.mjs .references/upstream --check
node --test test/*.test.mjs
node docs/research/2026-12-14-p0/verify.mjs
node docs/research/2026-12-14-claude-startup/verify.mjs
node scripts/doctor.mjs --home $HOME
node scripts/place.mjs install --agent claude --dry-run
node scripts/check-grok-isolation.mjs
```

[逐项附录](inventory.md)列出全部技能、任务流程、两个角色、上游快照摘要和省略文件。历史数据只证明对应版本和样本上的结果。
