# 逐项附录 · pstack 0.15.51 与 pstack-orca 0.2.0

[返回主报告](README.md) · 2026-12-14 · [固定的上游源码](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack) · [本版生成目录](../../../tree)

> 以下分类保留 0.2.0 的差异。0.3.1 已恢复 `tdd`、`teach` 和 `unslop` 原名。本版链接指向当前生成目录。见[升级说明](../../../README.md#031-技能名称变更)。

## A. 按原名查找技能

每行比较一份 `skills/<名称>/SKILL.md`。三处改名先配对文件路径，再比较内容。主文件相同不代表整个目录、安装入口或执行过程相同。所有技能还受当前宿主规则约束。表中说明给出用途或主要变化，未逐项实跑全部技能。

| 分类 | 数量 | 判定方法 |
|---|---:|---|
| 相同 | 34 | 两份主文件字节完全一致 |
| 指引 | 5 | 只增加宿主适配指引，去掉后与原版一致 |
| 名称 | 5 | 只变更 3 个名称或其引用，可同时包含宿主指引 |
| 规则 | 16 | 除上述处理外还改了行为、路径或配置说明 |
| 合计 | 60 | 原版有对应文件的每项只计一次。共 23 项含新增宿主指引 |

### A1. 工作流与工具技能

| 原名 | 分类 | 用途或用户能感知的变化 | 逐项源码 |
|---|---|---|---|
| `architect` | 指引 | 先定类型、接口和模块边界。具体工具由当前宿主提供 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/architect/SKILL.md) · [本版](../../../tree/skills/architect/SKILL.md) |
| `arena` | 规则 | 独立模式先停止。目录模式先检查异厂商裁判资格，禁止静默换模型 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/arena/SKILL.md) · [本版](../../../tree/skills/arena/SKILL.md) |
| `automate-me` | 规则 | 从明确提供的记录提取个人习惯，只写本项目技能 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/automate-me/SKILL.md) · [本版](../../../tree/skills/automate-me/SKILL.md) |
| `benchmark-checklist` | 相同 | 复核测量条件、干扰因素和数字解释 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/benchmark-checklist/SKILL.md) · [本版](../../../tree/skills/benchmark-checklist/SKILL.md) |
| `blast-radius` | 名称 | 分析改动影响范围，改用带前缀的技能引用 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/blast-radius/SKILL.md) · [本版](../../../tree/skills/blast-radius/SKILL.md) |
| `bro` | 相同 | 用简明语言重述上条消息 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/bro/SKILL.md) · [本版](../../../tree/skills/bro/SKILL.md) |
| `correct` | 相同 | 找出反复发生的错误，优先通过结构消除 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/correct/SKILL.md) · [本版](../../../tree/skills/correct/SKILL.md) |
| `create-formal-verification-skill` | 规则 | 创建形式验证技能，输出位置改为项目私有目录 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/create-formal-verification-skill/SKILL.md) · [本版](../../../tree/skills/create-formal-verification-skill/SKILL.md) |
| `create-verification-skill` | 规则 | 创建能操作真实产品的验证技能，使用私有项目路径 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/create-verification-skill/SKILL.md) · [本版](../../../tree/skills/create-verification-skill/SKILL.md) |
| `figure-it-out` | 指引 | 为复杂目标设计步骤，派发和工具按宿主规则执行 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/figure-it-out/SKILL.md) · [本版](../../../tree/skills/figure-it-out/SKILL.md) |
| `how` | 指引 | 解释运行机制，使用当前宿主的任务和查询工具 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/how/SKILL.md) · [本版](../../../tree/skills/how/SKILL.md) |
| `in-your-own-words` | 相同 | 复述用户目标与问题 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/in-your-own-words/SKILL.md) · [本版](../../../tree/skills/in-your-own-words/SKILL.md) |
| `interrogate` | 规则 | 独立模式做本地只读审查。目录模式使用已核验的评审席位 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/interrogate/SKILL.md) · [本版](../../../tree/skills/interrogate/SKILL.md) |
| `ketchup` | 相同 | 简报当前会话的进展 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/ketchup/SKILL.md) · [本版](../../../tree/skills/ketchup/SKILL.md) |
| `ketchup-video` | 相同 | 制作进展视频。仍取决于本机工具 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/ketchup-video/SKILL.md) · [本版](../../../tree/skills/ketchup-video/SKILL.md) |
| `maintain-formal-verification-skill` | 规则 | 只在本项目私有目录找形式验证技能 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/maintain-formal-verification-skill/SKILL.md) · [本版](../../../tree/skills/maintain-formal-verification-skill/SKILL.md) |
| `maintain-verification-skill` | 规则 | 维护验证技能，更新项目技能路径 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/maintain-verification-skill/SKILL.md) · [本版](../../../tree/skills/maintain-verification-skill/SKILL.md) |
| `make-bot-ui` | 规则 | 原版会创建机器人回调。移植版只供参考，可用本地模拟 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/make-bot-ui/SKILL.md) · [本版](../../../tree/skills/make-bot-ui/SKILL.md) |
| `no-comments` | 指引 | 仍调用注释审查角色。主技能在只读审查时跳过此步骤 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/no-comments/SKILL.md) · [本版](../../../tree/skills/no-comments/SKILL.md) |
| `no-prose` | 规则 | 审查可写成代码的规则，缩小宿主配置目录的检查范围 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/no-prose/SKILL.md) · [本版](../../../tree/skills/no-prose/SKILL.md) |
| `poteto-help` | 规则 | 按实际模式给启动建议，安装入口增加手动技能索引 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-help/SKILL.md) · [本版](../../../tree/skills/poteto-help/SKILL.md) |
| `poteto-mode` | 规则 | 调整委派、模型选择、只读审查和独立模式优先规则 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/SKILL.md) · [本版](../../../tree/skills/poteto-mode/SKILL.md) |
| `recall` | 规则 | 禁止自行搜索各端历史库。依赖同工作区、同宿主和同版本的记录 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/recall/SKILL.md) · [本版](../../../tree/skills/recall/SKILL.md) |
| `reflect` | 规则 | 使用受限会话记录，获准后只改项目副本 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/reflect/SKILL.md) · [本版](../../../tree/skills/reflect/SKILL.md) |
| `reframe` | 相同 | 用领域术语重新界定问题 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/reframe/SKILL.md) · [本版](../../../tree/skills/reframe/SKILL.md) |
| `setup-pstack` | 规则 | 独立模式解释继承。目录模式预览、确认、复核和写入私有表 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/setup-pstack/SKILL.md) · [本版](../../../tree/skills/setup-pstack/SKILL.md) |
| `sharpen` | 相同 | 改进任务描述，不直接执行任务 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/sharpen/SKILL.md) · [本版](../../../tree/skills/sharpen/SKILL.md) |
| `show-me-your-work` | 规则 | 按宿主、版本、运行号分别保存决策表，限制历史来源 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/show-me-your-work/SKILL.md) · [本版](../../../tree/skills/show-me-your-work/SKILL.md) |
| `statechart` | 相同 | 保留 TLA+ 和 Lean 相关工具。运行文件 55 份相同，未打包测试目录 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/statechart/SKILL.md) · [本版](../../../tree/skills/statechart/SKILL.md) |
| `swarm` | 规则 | 本地角色或目录路由。缺少指定竞速模型或云端条件时停止 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/swarm/SKILL.md) · [本版](../../../tree/skills/swarm/SKILL.md) |
| `tdd` | 名称 | 测试先行。改为 pstack-tdd | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/tdd/SKILL.md) · [本版](../../../tree/skills/tdd/SKILL.md) |
| `teach` | 名称 | 组合运行机制和设计动机。改为 pstack-teach | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/teach/SKILL.md) · [本版](../../../tree/skills/teach/SKILL.md) |
| `technical-writing` | 名称 | 保留写作规范，改用带前缀的技能引用 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/technical-writing/SKILL.md) · [本版](../../../tree/skills/technical-writing/SKILL.md) |
| `typescript-best-practices` | 相同 | 保留 TypeScript 规范 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/typescript-best-practices/SKILL.md) · [本版](../../../tree/skills/typescript-best-practices/SKILL.md) |
| `unslop` | 名称 | 去除冗余表达。改为 pstack-unslop | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/unslop/SKILL.md) · [本版](../../../tree/skills/unslop/SKILL.md) |
| `why` | 相同 | 解释历史动机、回归原因和决策取舍 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/why/SKILL.md) · [本版](../../../tree/skills/why/SKILL.md) |

另有 [`deslop`](../../../tree/skills/deslop/SKILL.md)。它与[同一提交的 cursor-team-kit 文件](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/cursor-team-kit/skills/deslop/SKILL.md)逐字节相同。它用于提交前检查代码差异。`pstack-unslop` 用于文字表达，两者分工不同。

### A2. 工程原则

主技能 `## Principles` 到 `## Autonomy` 之间的索引与原版完全相同。下表核对 24 份独立原则说明。

| 原名 | 分类 | 主要用途 | 逐项源码 |
|---|---|---|---|
| `principle-attack-the-premise` | 相同 | 重复失败后先验证前提 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-attack-the-premise/SKILL.md) · [本版](../../../tree/skills/principle-attack-the-premise/SKILL.md) |
| `principle-boundary-discipline` | 相同 | 在系统边界做校验 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-boundary-discipline/SKILL.md) · [本版](../../../tree/skills/principle-boundary-discipline/SKILL.md) |
| `principle-build-the-lever` | 相同 | 交付可复用的操作或验证工具 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-build-the-lever/SKILL.md) · [本版](../../../tree/skills/principle-build-the-lever/SKILL.md) |
| `principle-encode-lessons-in-structure` | 相同 | 把重复经验固化为规则或检查 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-encode-lessons-in-structure/SKILL.md) · [本版](../../../tree/skills/principle-encode-lessons-in-structure/SKILL.md) |
| `principle-exhaust-the-design-space` | 相同 | 用多个原型比较设计选择 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-exhaust-the-design-space/SKILL.md) · [本版](../../../tree/skills/principle-exhaust-the-design-space/SKILL.md) |
| `principle-experience-first` | 相同 | 以实际使用体验决定取舍 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-experience-first/SKILL.md) · [本版](../../../tree/skills/principle-experience-first/SKILL.md) |
| `principle-explain-the-number` | 相同 | 说明测量值和影响因素 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-explain-the-number/SKILL.md) · [本版](../../../tree/skills/principle-explain-the-number/SKILL.md) |
| `principle-fix-root-causes` | 相同 | 找到第一个错误状态 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-fix-root-causes/SKILL.md) · [本版](../../../tree/skills/principle-fix-root-causes/SKILL.md) |
| `principle-foundational-thinking` | 相同 | 先确定数据、状态和并发关系 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-foundational-thinking/SKILL.md) · [本版](../../../tree/skills/principle-foundational-thinking/SKILL.md) |
| `principle-guard-the-context-window` | 相同 | 控制主会话的上下文占用 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-guard-the-context-window/SKILL.md) · [本版](../../../tree/skills/principle-guard-the-context-window/SKILL.md) |
| `principle-laziness-protocol` | 相同 | 优先选择能解决问题的最小改动 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-laziness-protocol/SKILL.md) · [本版](../../../tree/skills/principle-laziness-protocol/SKILL.md) |
| `principle-make-operations-idempotent` | 相同 | 重复执行仍收敛到相同结果 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-make-operations-idempotent/SKILL.md) · [本版](../../../tree/skills/principle-make-operations-idempotent/SKILL.md) |
| `principle-migrate-callers-then-delete-legacy-apis` | 相同 | 迁完调用方再删除旧接口 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md) · [本版](../../../tree/skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md) |
| `principle-minimize-reader-load` | 相同 | 降低阅读和追踪代码的负担 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-minimize-reader-load/SKILL.md) · [本版](../../../tree/skills/principle-minimize-reader-load/SKILL.md) |
| `principle-model-the-domain` | 相同 | 选择贴合业务的类型和数据结构 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-model-the-domain/SKILL.md) · [本版](../../../tree/skills/principle-model-the-domain/SKILL.md) |
| `principle-never-block-on-the-human` | 相同 | 可逆决策不消耗用户确认 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-never-block-on-the-human/SKILL.md) · [本版](../../../tree/skills/principle-never-block-on-the-human/SKILL.md) |
| `principle-outcome-oriented-execution` | 相同 | 以目标状态指导迁移和改写 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-outcome-oriented-execution/SKILL.md) · [本版](../../../tree/skills/principle-outcome-oriented-execution/SKILL.md) |
| `principle-prove-it-works` | 相同 | 在真实产物上验证 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-prove-it-works/SKILL.md) · [本版](../../../tree/skills/principle-prove-it-works/SKILL.md) |
| `principle-redesign-from-first-principles` | 相同 | 从基本约束重新设计 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-redesign-from-first-principles/SKILL.md) · [本版](../../../tree/skills/principle-redesign-from-first-principles/SKILL.md) |
| `principle-separate-before-serializing-shared-state` | 相同 | 优先消除共享写入 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-separate-before-serializing-shared-state/SKILL.md) · [本版](../../../tree/skills/principle-separate-before-serializing-shared-state/SKILL.md) |
| `principle-sequence-verifiable-units` | 相同 | 把工作拆成可独立验证的步骤 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-sequence-verifiable-units/SKILL.md) · [本版](../../../tree/skills/principle-sequence-verifiable-units/SKILL.md) |
| `principle-subtract-before-you-add` | 相同 | 先删除多余结构 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-subtract-before-you-add/SKILL.md) · [本版](../../../tree/skills/principle-subtract-before-you-add/SKILL.md) |
| `principle-test-behavior-not-implementation` | 相同 | 用可观察行为做断言 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-test-behavior-not-implementation/SKILL.md) · [本版](../../../tree/skills/principle-test-behavior-not-implementation/SKILL.md) |
| `principle-type-system-discipline` | 指引 | 用类型排除无效状态。只增加一行宿主指引 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/principle-type-system-discipline/SKILL.md) · [本版](../../../tree/skills/principle-type-system-discipline/SKILL.md) |

## B. 22 套任务流程

9 份字节相同，3 份只去掉固定默认模型，1 份只改技能引用，9 份涉及步骤或路径。流程相同仍可能因调用其他流程、工具和角色而改变结果。

| 文件名 | 对应任务 | 分类 | 变化与依赖 | 逐项源码 |
|---|---|---|---|---|
| `authoring-a-skill` | 编写技能 | 改写 | 项目私有目录直接起草，替代 Cursor 内建创建步骤 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/authoring-a-skill.md) · [本版](../../../tree/skills/poteto-mode/playbooks/authoring-a-skill.md) |
| `autonomous-run` | 自主运行 | 相同 | 仍引用 Cursor 的循环能力。实际能否持续唤醒取决于宿主 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/autonomous-run.md) · [本版](../../../tree/skills/poteto-mode/playbooks/autonomous-run.md) |
| `autopilot-full` | 多项任务直至合并 | 改写 | 专属工作树执行器替代云端负责人，记录位置改到项目运行目录 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/autopilot-full.md) · [本版](../../../tree/skills/poteto-mode/playbooks/autopilot-full.md) |
| `autopilot-stack` | 多项任务等待交付 | 相同 | 引用上项。保留验收后停止、不自动合并的规则 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/autopilot-stack.md) · [本版](../../../tree/skills/poteto-mode/playbooks/autopilot-stack.md) |
| `babysit` | 跟进合并请求 | 相同 | 仍需代码平台权限和持续等待能力 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/babysit.md) · [本版](../../../tree/skills/poteto-mode/playbooks/babysit.md) |
| `bug-fix` | 修复缺陷 | 改写 | 独立模式用失败复现、受托修改、父级复验替代后续详细步骤。更新测试技能名 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/bug-fix.md) · [本版](../../../tree/skills/poteto-mode/playbooks/bug-fix.md) |
| `eval` | 盲测技能 | 改写 | 核对实际执行记录时限制记录来源，不能直接扫本机会话库 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/eval.md) · [本版](../../../tree/skills/poteto-mode/playbooks/eval.md) |
| `feature` | 开发功能 | 改写 | 独立模式要求先失败后实现。目录模式保留多方案时的竞赛要求 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/feature.md) · [本版](../../../tree/skills/poteto-mode/playbooks/feature.md) |
| `hillclimb` | 持续改进指标 | 模型 | 去掉固定的 Opus 默认值，保留逐轮假设、测量和验证 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/hillclimb.md) · [本版](../../../tree/skills/poteto-mode/playbooks/hillclimb.md) |
| `investigation` | 只读调查 | 引用 | 改用 pstack-unslop，仍只给证据和建议 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/investigation.md) · [本版](../../../tree/skills/poteto-mode/playbooks/investigation.md) |
| `multi-phase-plan` | 多阶段规划 | 相同 | 保留阶段划分和计划要求 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/multi-phase-plan.md) · [本版](../../../tree/skills/poteto-mode/playbooks/multi-phase-plan.md) |
| `opening-a-pr` | 创建合并请求 | 相同 | 仍要整理提交和检查差异。能否发布受授权和工具限制 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/opening-a-pr.md) · [本版](../../../tree/skills/poteto-mode/playbooks/opening-a-pr.md) |
| `pause-safely` | 暂停并保存进度 | 改写 | 恢复说明由临时目录改到本次运行目录 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/pause-safely.md) · [本版](../../../tree/skills/poteto-mode/playbooks/pause-safely.md) |
| `perf-issue` | 性能问题 | 模型 | 去掉固定默认模型，保留测量和性能分析 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/perf-issue.md) · [本版](../../../tree/skills/poteto-mode/playbooks/perf-issue.md) |
| `prototype` | 原型比较 | 相同 | 保留用实验判断方案的要求 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/prototype.md) · [本版](../../../tree/skills/poteto-mode/playbooks/prototype.md) |
| `refactoring` | 重构 | 模型 | 去掉固定默认模型，保留行为不变的检查 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/refactoring.md) · [本版](../../../tree/skills/poteto-mode/playbooks/refactoring.md) |
| `runtime-forensics` | 运行时排查 | 相同 | 仍需具备目标场景的运行和采样能力 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/runtime-forensics.md) · [本版](../../../tree/skills/poteto-mode/playbooks/runtime-forensics.md) |
| `session-pickup` | 接续会话 | 改写 | 限制历史来源，恢复前核验版本、宿主和模型路线 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/session-pickup.md) · [本版](../../../tree/skills/poteto-mode/playbooks/session-pickup.md) |
| `shipping` | 验证与合并 | 改写 | 用独立工作树的执行器替代云端验证者，保留独立复验 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/shipping.md) · [本版](../../../tree/skills/poteto-mode/playbooks/shipping.md) |
| `trace-forensics` | 分析已有采样 | 相同 | 仍需真实采样材料 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/trace-forensics.md) · [本版](../../../tree/skills/poteto-mode/playbooks/trace-forensics.md) |
| `visual-parity` | 界面对齐 | 相同 | 仍要求用图像差异验证，需可用截图工具 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/visual-parity.md) · [本版](../../../tree/skills/poteto-mode/playbooks/visual-parity.md) |
| `worktree-cleanup` | 清理工作树 | 改写 | 去掉聊天扫描。状态未知时保留。Orca 工作树另走 Orca 工具 | [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/playbooks/worktree-cleanup.md) · [本版](../../../tree/skills/poteto-mode/playbooks/worktree-cleanup.md) |

## C. 角色和配套文件

| 文件 | 原版 | 本版 |
|---|---|---|
| [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/agents/poteto-agent.md) · [本版](../../../tree/agents/poteto-agent.md) `poteto-agent` | 固定默认模型，缺少路径时可搜索 Cursor 安装目录并选择版本 | 移除固定模型。只认核验过的版本路径，来源不明时停止 |
| [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/agents/comment-sicko.md) · [本版](../../../tree/agents/comment-sicko.md) `comment-sicko` | 注释审查和删除规则 | 角色源文件字节相同。注册时同样增加宿主和版本检查 |
| [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/worker.md) · [本版](../../../tree/skills/poteto-mode/worker.md) `worker.md` | 给受托任务统一下达工作规则 | 在原规则前加来源检查、父入口核对、独立模式禁止再派发和目录模式路由要求 |
| [原版](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack/skills/poteto-mode/scripts/worktree-audit.sh) · [本版](../../../tree/skills/poteto-mode/scripts/worktree-audit.sh) `worktree-audit.sh` | 读取 Cursor 历史判断最近使用时间 | 不扫描聊天库，使用状态未知时需复核 |

安装时，[角色生成器](../../../agent-placement.mjs)把角色分别转换成 Codex 的 TOML、Claude 的插件角色和其他宿主的 Markdown。Antigravity 声明了工具和主、子角色能力。ZCode 开启项目指令注入。OMP 按已核验路径读取。两份角色源文件不能直接代表用户目录的最终内容。

## D. 文件总账

以下仅比较官方 `pstack/` 与本仓 `tree/`。不含仓库外围的安装器、运行时、测试、用户机器上的入口，也不把 Git 元数据算进来。

| 文件集合 | 数量 | 组成 |
|---|---:|---|
| 上游总数 | 643 | 顶层技能目录 605 份，其他 38 份 |
| 保留且相同 | 122 | 按三处改名做路径映射后逐字节比较 |
| 保留但变更 | 55 | 26 份技能主文件、13 份流程、1 份角色、2 份帮助参考、`worker.md`、工作树脚本、10 份指南和根说明 |
| 省略 | 466 | 443 份 statechart 测试目录文件、12 份 Benny 自动化文件、6 张指南图片、1 个标志、2 份插件清单、官方 Claude 适配文档和 `.gitignore` |
| 新增 | 7 | 4 份适配文档、`deslop`、cursor-team-kit 许可证和 `VERSION` |
| 本版总数 | 184 | 122 + 55 + 7。含 `statechart` 主文件、说明和脚本 55 份，均与原版相同 |

官方 Claude 生成目录共 629 个文件。它也不含 Benny 和标志，但保留指南图片及 statechart 测试目录。该目录在 23 个技能主文件中加入官方 Claude 指引。见[官方生成说明](https://github.com/cursor/plugins/blob/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/harness/pstack/README.md)。

## E. 核对基准

本版运行包的 SHA-256 为 `bd58d65eb6441c7fef6bd1cb5b953d9da8a86348354000428684d66d64add1da`。它还包含运行时代码。安装入口生成器单独核对，不能把这串摘要当成整个工作区的 Git 提交。

| 路径 | 生成所用提交 `a0ddd1a6` 与远端快照 `67f6abcb` 的共同 Git 目录摘要 |
|---|---|
| `pstack` | `defc4895e1ba72b7192d051a9560ee9d0c6ad363` |
| `harness/pstack` | `83666c58684d1fb3524690dbd022969073e031e6` |
| `cursor-team-kit/skills/deslop` | `ac9ba043f9dd3b3a8850de6624ec5bc12e375599` |

可在仓库根目录执行下列只读命令。第一行要求本机有对应版本的上游检出，第二行用 GitHub CLI 查询本次对照的固定快照。最后一行检查工作区生成内容是否与本次编译规则一致。

```powershell
git -C .references/upstream rev-parse HEAD:pstack HEAD:harness/pstack HEAD:cursor-team-kit/skills/deslop
gh api 'repos/cursor/plugins/git/trees/67f6abcbeaa4b549c30f7fd7074424b3f747dcab?recursive=1' --jq '.tree[] | select(.path=="pstack" or .path=="harness/pstack" or .path=="cursor-team-kit/skills/deslop") | [.path,.sha]'
node scripts/build-tree.mjs .references/upstream --check
```

生成步骤见[生成器](../../../scripts/build-tree.mjs)和[宿主规则](../../../adapter/isolation.mjs)。对比本机 Grok 安装时，另以 `inspect --json` 返回的官方插件目录为根，比较全部相对路径和文件内容，仅将 CRLF 换行统一为 LF。该项与上表对照 `tree/` 的字节统计分开。
