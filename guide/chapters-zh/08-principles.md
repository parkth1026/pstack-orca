# 用原则名引导方向

pstack 自带 24 条原则，每条都是一个独立的技能。`/poteto-mode` 在每个多步任务开始时读取它们的索引，应用被任务触发的那些，并在回复里逐一写明应用了哪条原则，以及它改变了哪个决定。

原则不是用来调用的，而是用名字来引导方向。每个名字都指向一条 Agent 已经读过的完整规则，所以一个短语就能纠正工作的方向，而且比一整段说明更准确。

## 实际怎么用

假设 Agent 正要在三个现有的适配器上再加一个新的：

```text
用 subtract before you add（先减后加）。先删掉过时的适配器，再设计剩下的部分。
```

假设它因为构建通过就宣布成功：

```text
应用 prove it works（证明它有效）。运行真实的导入流程，把写入的记录给我看。
```

假设两个并行的尝试正要写入同一个分支：

```text
separate before serializing shared state（先拆分共享状态，再考虑串行）。给每个尝试单独的 worktree，不要加锁。
```

每个短语都管用，因为它背后的规则足够具体。Agent 仍然要在回复里说明，规则改变了哪个决定。引用了原则却说不出对应的决定，说明 Agent 只是报了名字，并没有应用规则。

## 24 条原则速览

核心类原则决定要构建多少，以及什么时候该重新考虑设计：

- [Laziness Protocol](../../skills/principle-laziness-protocol/SKILL.md)（懒惰准则）优先选择删除，以及能解决问题的最小改动。
- [Foundational Thinking](../../skills/principle-foundational-thinking/SKILL.md)（基础优先）先选定核心数据结构，再写逻辑。
- [Redesign from First Principles](../../skills/principle-redesign-from-first-principles/SKILL.md)（从第一性原理重新设计）整合新需求时，当它从第一天起就在那里。
- [Attack the Premise](../../skills/principle-attack-the-premise/SKILL.md)（质疑前提）在两次或更多次修复失败后，写下它们共有的前提并直接检验，然后才做下一次修复。
- [Subtract Before You Add](../../skills/principle-subtract-before-you-add/SKILL.md)（先减后加）先去掉没用的负担，再在上面构建。
- [Minimize Reader Load](../../skills/principle-minimize-reader-load/SKILL.md)（减轻读者负担）合并多余的层次，减少读者必须记在脑子里的隐藏状态。
- [Outcome-Oriented Execution](../../skills/principle-outcome-oriented-execution/SKILL.md)（面向结果执行）让重写收敛到目标设计，而不是保留用完即弃的兼容状态。
- [Experience First](../../skills/principle-experience-first/SKILL.md)（体验优先）在用户得到的结果和实现的便利之间，选择前者。
- [Exhaust the Design Space](../../skills/principle-exhaust-the-design-space/SKILL.md)（穷尽设计空间）没有先例时，做出两到三个互相竞争的原型。
- [Build the Lever](../../skills/principle-build-the-lever/SKILL.md)（先造工具）编写能完成或证明这项工作的脚本，让评审者可以重新运行。如果 Agent 总在手工重复同一件事，就让它把自己想要的工具或技能写出来。如果脚本每次都能以同样的方式完成某一步，就用脚本，把 Agent 留给需要判断的事。

架构类原则决定状态、校验和兼容逻辑放在哪里：

- [Model the Domain](../../skills/principle-model-the-domain/SKILL.md)（为领域建模）把重复的规则编码到一个结构里，而不是散落在各处的条件判断中。
- [Boundary Discipline](../../skills/principle-boundary-discipline/SKILL.md)（边界纪律）在边界处校验，信任内部类型。
- [Type System Discipline](../../skills/principle-type-system-discipline/SKILL.md)（类型系统纪律）让非法状态无法表示。
- [Make Operations Idempotent](../../skills/principle-make-operations-idempotent/SKILL.md)（让操作幂等）让重试收敛到同一个最终状态。
- [Migrate Callers Then Delete Legacy APIs](../../skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md)（迁移调用方，再删除旧 API）在同一轮里完成迁移和删除。
- [Separate Before Serializing Shared State](../../skills/principle-separate-before-serializing-shared-state/SKILL.md)（先拆分共享状态，再考虑串行）先消除共享，再考虑增加协调。

验证类原则界定什么才算证据：

- [Prove It Works](../../skills/principle-prove-it-works/SKILL.md)（证明它有效）验证真实产物，而不是替代品。
- [Fix Root Causes](../../skills/principle-fix-root-causes/SKILL.md)（修复根本原因）先复现并追查到原因，再改代码。
- [Sequence Work into Verifiable Units](../../skills/principle-sequence-verifiable-units/SKILL.md)（把工作排成可验证的单元）每个小单元都以一次检查收尾，然后才开始下一个。
- [Test Behavior, Not Implementation](../../skills/principle-test-behavior-not-implementation/SKILL.md)（测试行为，不测实现）断言代码的使用者能观察到的东西，这样行为坏了测试就会失败，内部改动则不影响测试。
- [Explain the Number](../../skills/principle-explain-the-number/SKILL.md)（解释数字）在任何人相信或报告一个测量值之前，说明是什么限制了它，并排除它测到的是别的东西。[`/benchmark-checklist`](../../skills/benchmark-checklist/SKILL.md) 把它变成七个问题，由你用真实运行的结果来回答。

委派类原则让并行工作井然有序：

- [Guard the Context Window](../../skills/principle-guard-the-context-window/SKILL.md)（守护上下文窗口）把大量阅读交给子代理，主对话只保留结论。
- [Never Block on the Human](../../skills/principle-never-block-on-the-human/SKILL.md)（不要停下来等人）对可以回头的工作直接推进，然后呈现结果。

还有一条元原则：

- [Encode Lessons in Structure](../../skills/principle-encode-lessons-in-structure/SKILL.md)（把教训编码进结构）把你重复过两次的建议变成 lint、检查或脚本。[`/correct`](../../skills/correct/SKILL.md) 把它应用到整个仓库，见 [改成你自己的风格](./09-make-it-yours.md#fix-the-environment-with-correct)。

不用背这份清单。现在先浏览一遍，等你发现 Agent 做了某件这里的名字本可以避免的事，再回来查。这些词汇就是这样记住的。

下一章：[改成你自己的风格](./09-make-it-yours.md)。
