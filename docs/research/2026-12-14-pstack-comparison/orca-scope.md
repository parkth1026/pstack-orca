# pstack-orca 首版范围与验收

2026-12-14 · [版本对比](README.md) · [技能与流程逐项清单](inventory.md)

**首版只交付 Orca 插件。用户在 Orca 中使用原版 pstack 的工程流程。Orca 负责选择执行宿主、派发任务、隔离工作树和收回结果。** 本文保留范围确定时的 `0.2.0` 基线和拟定方案。**本机已升级到 0.3.0**，见[三项验收结果与完整复测记录](../2026-12-14-orca-acceptance/README.md)。本次没有远端发布。

> **0.3.1 本机复核**　60 个技能名称与上游一致。下文关于三个技能别名的说明只适用于旧版。五个宿主的三个原名入口共 15 项校验通过。Codex、Claude Code 和 Antigravity CLI 启动后分别列出 61 个技能入口，三个原名各出现一次，旧前缀入口为 0。Grok 加载 60 个官方技能、2 个官方角色和官方规则，重名从 3 降至 0。重复安装预演变更 0 个文件。全部 86 项测试通过。此次只验证技能发现和入口，跨宿主派发记录仍对应 0.3.0。

## 1. 用户要走通的路径

1. 在 Orca 中安装插件，预览并启用需要的宿主。保留用户已有内容。Grok 和 Cursor 继续使用官方版本。
2. 在项目里调用 `poteto-help` 或 `poteto-mode`。沿用原版的角色、预算和项目约定。可用的设置直接复用，只为缺失或冲突的执行选项提供配置提示。
3. 主会话依原版流程调查、设计、拆分和验收。需要交付代码、方案或评审时，通过 Orca 派给已验证的执行器。角色、实际模型、输入范围和结果可追溯。
4. 更新、卸载和重装后，核对入口来源、用户配置和 Grok 的官方插件。只清理本插件拥有的项目。

**暂缓** 各 CLI 独立运行的功能扩展、独立 Claude Code 调用 Codex、各 CLI 两两互调、自建后台任务系统。既有独立入口保留兼容性，不再为它们另写一套工程流程。外部命令行仍可作为安装和诊断工具。范围收窄没有授权删除用户安装、修改 Grok 或重置已有选择。

## 2. 为什么这样收敛

| 核对项 | 证据与结论 |
|---|---|
| 官方基准 | [pstack 0.15.51](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack) 含 60 个技能、24 项工程原则、22 套任务流程和两个角色。原则包含在 60 个技能内。|
| 社区参考 | [Tauri-EPO 0.3.1](https://github.com/Tauri-EPO/pstack-orca/tree/db1b064eb9712b30543fcbaf69d47c7642434ea4) 的 22 份流程与原版逐字节相同。60 份技能主文件中，37 份完全相同，22 份只加 Orca 指引，`poteto-help` 还调整了一个链接。它在[适配器](https://github.com/Tauri-EPO/pstack-orca/blob/db1b064eb9712b30543fcbaf69d47c7642434ea4/adapter/orca.md#models)中解释工具、模型和配置的差异。|
| 当前工作区 | 13 份流程文件存在差异，16 份技能主文件修改了规则或路径。差异包括路径与模型名，不能据此认定 13 套流程均缺失。`bug-fix` 和 `feature` 中替换详细步骤的短流程只对独立模式生效。|
| 独立执行 | [Claude 实测](../2026-12-14-claude-startup/README.md)记录了父子会话的修改与复测。清除 Orca 标记后，`route claude inherit-parent` 返回 0，`route claude codex gpt-6-luna high` 返回 1。限制来自[当前运行时](../../../runtime/models.mjs)和[独立 Claude 规则](../../../adapter/claude.md)。[OpenAI 的独立插件](https://github.com/openai/codex-plugin-cc)可以另行接入 Codex，本期不引入。|
| Orca 跨宿主派发 | 在实际 Orca 工作区用 Claude 作为源参数，同一条 Codex 路由返回 0。该测试只查了目录和配置。[此前的三厂商实验](../2026-12-13-five-host-isolation/arena-e2e.md)由 Codex 主持，Codex 和 Claude 生成候选，Antigravity 上的 Gemini 评审。尚缺新版由 Claude 主持、Codex 实际交付的回执。|
| Grok 共存 | [共享目录实验](../2026-12-13-grok-pstack-isolation.md)复现了 57 个移植版同名技能。[私有目录方案](../2026-12-14-claude-startup/README.md)使移植版入口归零。保留现有隔离。三项独立技能重名单列。|

## 3. 配置共享的边界

**目标是已有选择只配置一次。** 下表是建议实现。官方文件由官方管理。多个 Orca 宿主复用一份 Orca 设置。原版规则和 Orca 设置之间没有双向同步。

| 内容 | 共享方式 |
|---|---|
| 工作流 | 以固定的上游提交为准，原样保留 22 份流程。将工具名、三个技能别名、会话来源和模型映射放在 Orca 适配层。只读检查上游差异。|
| 用户预算、角色和模型 | 兼容原版 9 类分工。按字段优先使用用户已明确保存的 Orca 选择，再只读复用兼容的官方选择，缺项参考上游默认值。显示每个有效值的来源。旧表无法区分推荐值与手选值时，保留旧值并展示差异。|
| 官方来源 | [Cursor 规则](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/setup-pstack/SKILL.md)在 `~/.cursor/rules/pstack-models.mdc`。[官方 Claude 规则](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/docs/harness/claude-code.md#models)在 `~/.claude/rules/pstack-models.md`。出现不同选择时显示来源，只确认一次要沿用哪份。只解析允许的配置字段，不执行文件里的任意指令。|
| Orca 专有信息 | 保存宿主、模型标识、推理档位与裁判选择等必要差异。以当前工作区模型目录为准。不能把换宿主或默认模型说成继承父会话模型。|
| 项目约定 | 复用当前仓库明确指定的验证命令和可信项目技能。同名来源存在歧义时显示实际路径。避免向 Grok 扫描的共享目录再写一份入口。|

**本机反例**　官方 Cursor 文件和旧 `~/.pstack-orca/pstack-models.md` 的 9 行角色配置相同，全部为 `inherit-parent`。当前程序预览原版文件报 `Invalid or duplicate role`。去掉文件头或直接预览旧表，均报 `Invalid judge`。当前私有表则已有明确的跨宿主选择。这三份文件在试验前后逐字节相同。

不能通过链接同一份文件解决以上问题。Tauri-EPO 也把设置写到自己的 `~/.pstack-orca/pstack-models.md`。原版 `setup-pstack` 明确排除继承别名担任跨厂商裁判。遇到这一类配置，只应提示补齐受影响的角色。普通调查和可执行的修复不应被裁判缺失阻断。只有实际使用异厂商裁判的任务才能标记为已完成跨厂商评审。

## 4. 收敛判断与最小验证

**可以较快收敛为 Orca 插件候选版。** 已有安装器、宿主入口、Orca 派发工具和历史交付样本可以复用。首版不必再做各宿主之间的独立调用矩阵。当前证据还不足以承诺全部流程在每个宿主都能完成。

在临时目录复制当前 `tree/`，只把 22 份流程替换为上游原文件。使用现有安装器写入五个临时宿主目录。结果如下。

| 检查 | 结果 |
|---|---|
| 安装后与官方逐文件比较 | 22/22 份流程字节一致 |
| 临时安装文件 | 五端各 61 个技能、2 个角色，均为有效登记 |
| 设置 Orca 会话标记后的主入口检查 | 5/5 均选中 `orca.md` |
| 重复安装预览、卸载 | 预览变化为 0，卸载后所有登记已撤销。模拟的官方规则和共享目录未变 |

当时的实验验证了安装器可以装载这些文件。它没有修改正式 `tree/`，也没有证明生产生成器已经保留原文、启动真实宿主或执行全部流程。原版 `bug-fix`、`investigation` 仍引用 `tdd`、`unslop`。`eval`、`session-pickup` 和 `worktree-cleanup` 仍引用 Cursor 历史或路径。生产适配需核对别名解析、记录来源和工作树清理权限。原有防误写措施继续有效。

### 本期只验收三项（实施前基线）

| 项目 | 通过条件 | 当前状态 |
|---|---|---|
| 1. 原版流程与 Orca 适配 | 由[生成器](../../../scripts/build-tree.mjs)产出新包，复核 60 个技能和 22 套流程。用适配器处理工具和路径差异。任何必要的正文例外均能列明原因和测试。新用户从 Orca 安装后可直接找到帮助、配置、启动和卸载入口 | 临时包结构验证通过。生产生成规则、首页与安装提示待调整 |
| 2. 配置复用 | 分别用空配置、官方配置、已有 Orca 配置和两者冲突的样本验收。重复执行不改文件。沿用可用选择，报告无法映射或不满足裁判条件的角色。官方文件保持原样 | 已复现不兼容，尚未实现兼容读取 |
| 3. Orca 真实交付 | 同一候选版中，Claude 主持一次缺陷修复并由 Codex 实际写入，Claude 复测。再由 Codex 主持一次多方案任务，两个候选、异厂商裁判和主会话均有执行记录。对照安装前后的 Grok 来源、配置和插件摘要，检查重复安装与卸载 | 有历史竞赛和当前路由证据，新包的完整用户旅程待跑 |

建议把 Claude、Codex 和 Antigravity 作为首轮实测组合。OMP、ZCode 保留现有入口，单列已验证能力。ZCode 当前只能作为 Orca 发起端。持续唤醒、Cursor 云端机器、Bugbot 等专属服务不能直接计为已支持。另需区分本机工作区与远端，核对时远端 `main` 仍为 `9b74317`，不含本机新版。

## 5. 复核方法

在仓库根目录运行以下命令。需要 `.references/upstream` 和 `.references/Tauri-EPO-pstack-orca` 分别检出第 2 节固定的提交。第二条命令使用[临时安装脚本](verify-orca-scope.mjs)。脚本已改为直接核对生产包。它不会在比较前覆盖流程文件，也不读取个人模型表或发起模型请求。最后一条使用本机 Grok 进行只读发现检查。

```powershell
node scripts/build-tree.mjs .references/upstream --check
node docs/research/2026-12-14-pstack-comparison/verify-orca-scope.mjs
node scripts/check-grok-isolation.mjs
```

本次实际 Grok 仍发现官方 60 个技能和 2 个角色，移植或未知来源为 0。严格检查仍返回 1，已有 `tdd`、`teach` 和 `unslop` 三个独立来源重名。清空临时用户目录后的对照为零重名。清理这些个人技能不在本期范围内。
