# ADR-0001　在 Orca 中按 Agent CLI 派工，按工作流传递角色指令

2026-12-22 采纳。适用于 Orca 内的委派。独立运行时仍遵循各宿主的适配规则。

**官方 pstack 在 Cursor 内为任务选择模型。pstack-orca 在 Orca 内为任务选择 Agent CLI（代理命令行工具）。** 用户已在 Orca 的 **Settings > Agents** 为各 CLI 配置默认模型和推理强度。日常派工沿用这些设置。其余工作流以官方 pstack 为准。

## 与官方 pstack 的差异

对照基线为 [tree/VERSION](../../tree/VERSION) 记录的 pstack 0.15.51。上游的 [Subagents 规则](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/SKILL.md#L84-L88) 和 [poteto-agent 定义](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/agents/poteto-agent.md) 解释了角色与模型的关联。

| 决策 | 官方 pstack 在 Cursor 中 | pstack-orca 在 Orca 中的目标 |
| --- | --- | --- |
| 谁执行任务 | 在 Cursor 的 `Task` 中指定子代理类型和模型 | 由工作流和用户分工确定 CLI。Orca 用 `--agent` 启动 Worker（工作代理） |
| 谁选模型和推理强度 | 工作流、角色默认值及 `pstack-models.mdc` 决定 | Orca 使用所选 CLI 的默认值。日常派工省略 `--model` 和 `--effort`，无需重复配置或提供父模型编号 |
| 谁提供角色指令 | Cursor 根据 `subagent_type` 加载角色 | pstack-orca 根据工作流生成任务书。角色名只决定指令和职责。角色文件中的 `model` 不参与选模 |
| 如何处理父模型继承 | `inherit-parent` 和 `auto` 省略模型，改用 `generalPurpose`，避开 `poteto-agent` 自带的默认模型 | 选择与主会话相同的 CLI 时，也沿用该 CLI 的默认值。保留工作流指定的角色。当前会话临时选择的模型可以与 CLI 默认值不同 |

例如，Codex 主会话把功能开发交给 Claude Code。目标启动参数中有 `--agent claude`。Claude Code 使用自己在 Orca 中的默认设置，收到 `poteto-agent` 的指令。把执行端换成 Codex，开发职责保持不变。把任务换成注释清理，角色变为 `comment-sicko`，无需更换 CLI。

只有用户明确指定模型或推理强度时，才按授权覆盖对应字段。插件不得改写 Orca 的默认设置。工作流要求核实模型厂商时，仍须核实。两个不同的 CLI 可能使用同一厂商的模型。

## 保留上游的工作流

收到 `$poteto-mode` 的主会话执行 Playbook（工作流手册），负责计划、派工、审查和复验。工作代理只完成分配的任务。需要委派的步骤若无法启动，主会话说明原因并停止该步骤，禁止自行代做。

| 工作流 | Orca 任务书中的角色 | 工作代理的职责 |
| --- | --- | --- |
| 功能开发、重构、缺陷调查与修复、性能优化、迭代优化、文案和普通辅助任务的直接委派 | `poteto-agent` | 先核验入口，读取适配说明和角色正文，再完整读取 `poteto-mode`，包括 Principles（原则）索引。使用某条原则时再读该条全文 |
| 评审、验证、Swarm、Interrogate、Arena | `generalPurpose` | 完成公共入口校验后，只执行各自的任务书。保留原工作流的分工、隔离、裁判独立性和复验要求 |
| `no-comments` | `comment-sicko` | 任务书直接包含一次角色正文。只处理指定范围的注释。只读审查跳过此步骤 |

Orca 通过任务书交付角色指令。仅凭启动成功、模型名称或工作代理自报，无法证明它读取了指令、执行了职责或启动了原生自定义角色。分别核对任务书、读取记录和实际产物。证据不足时标记为未验证。

## 实现状态

极简 v1 架构重构（commit `88d4d5c`）移除旧版独立控制面脚本与本地模型表，改为纯 Markdown 适配与配置驱动派工。`Issue #21` 在此基础上进一步演进为五项稀疏覆盖：

- [安装与配置同步](../../scripts/install.mjs) 将纯 Markdown 技能树与原生角色直接写入已选一等宿主（`claude`、`codex`、`antigravity`），将轻量路由配置保存在 `~/.config/pstack-orca/config.json`，将安装元数据与文件哈希清单保存在 `~/.config/pstack-orca/install-state.json`（格式见[参考手册](../reference.zh-CN.md#配置文件)）。
- [路由校验与跨厂商裁判解析](../../scripts/routing.mjs) 校验五项稀疏覆盖（`code`、`judgment`、`swarm`、`reviewers`、`judge`），对旧版三字段配置执行 fail-closed（失败关闭）自动转换，并对有序 `judge` 列表执行模型感知的跨厂商校验。
- [Orca 适配说明](../../adapter/orca.md) 定义统一任务书模板、五项职责派工映射、默认省略 `--model` / `--effort`、模型/CLI 不可用单次无 `--retry-of` 回退及回执核对约定。

## 2026-12-24 修订（Issue #21）：五项稀疏覆盖与可选模型/Effort

跟踪 [Issue #21](https://github.com/parkth1026/pstack-orca/issues/21)。在保持"默认无需配置、直接沿用 Orca **Settings > Agents**"的前提下，修订 2026-12-22 "仅配三字段 CLI"的限制：

- **五项稀疏覆盖与单角色主备顺延**：`config.json` 的 `routing` 改为稀疏对象（默认 `{}`），仅记录用户主动覆盖的职责，支持按项恢复默认。五个键分别为 `code`、`judgment`、`swarm`（单对象或有序主备数组 `Seat | Seat[]`，`effort` 依赖 `model`，启动或首轮未改文件前的模型/配额失败按序顺延备用，见 [Issue #22](https://github.com/parkth1026/pstack-orca/issues/22)）与 `reviewers`、`judge`（有序非空数组 `[{ agent, model?, effort? }]`）。
- **跨 CLI 职责拆分原因**：原三字段将所有执行职责合在单个 `worker` 中，导致写代码、判断/文案与验证/机械清理无法独立指定 CLI 或 effort；同时单模型列表无法在同一 CLI 上并行不同模型审查，单值 `judge` 在同厂商主会话下容易失效。拆分为 `code`、`judgment`、`swarm`（即便上游 `code` 与 `judgment` 默认模型相同，拆分仍支持跨 CLI 搭配）、多席位 `reviewers` 与有序列表 `judge` 后，既保留默认零配置体验，又能完整表达原版与跨 CLI 组合。
- **保留 v1 架构，不恢复 v0 运行期路由引擎**：v1 删除 `models.mjs` 与 7 步控制面脚本的理由仍然成立。本次仍不重建 9 角色动态预算引擎或运行期调度器，不改写 Orca 设置，所有派工、跨厂商裁判校验与失败回退（`worker-stop` / `worker-release` 后发起全新 `worker-start`，禁用 `--retry-of`）全部由 `adapter/orca.md`（<= 120 行）和 `scripts/routing.mjs` 承载。
- **兼容性与容错**：旧三字段配置与旧 CLI 参数在读取时按严格规则（fail-closed）自动转换；手工改坏的 `routing` 降级为 `{}` 运行并上报 `routingError`，在 `sync` / `remove` 时原样保留损坏内容直至用户重新保存。

## 同步上游时如何验收

1. 对照固定版本的工作流、角色正文和原则。保留触发条件、步骤、权限边界与验收标准。新增行为差异须记录原因和验证方法。平台缺少能力时明确说明限制，见 [Orca 适配说明](../../adapter/orca.md)。
2. 检查日常派工的实际启动参数。父模型编号未知时也能选定 CLI。确认没有传入 `--model` 和 `--effort`，且 Orca 的设置保持不变。另测用户明确指定的覆盖项。
3. 固定工作流并更换 CLI，核对角色职责不变。固定 CLI 并更换工作流，核对角色指令和产物随任务变化。对照 [Orca 适配说明](../../adapter/orca.md) 与[参考手册](../reference.zh-CN.md#配置文件)核验派工记录，区分默认配置、实际模型和角色执行证据。
