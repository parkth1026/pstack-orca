# 构建改动并清理 diff

几套构建类 playbook 遵循同一条纪律：你说出观察到的现象，由 playbook 去索要证据。这一页先讲每种常见的构建任务该在提示词里写什么，再讲怎样养成清理习惯，让 diff 始终便于评审。

## 用你已知的信息写好每类构建提示词

缺陷提示词说明症状，并要求先复现：

```text
/poteto-mode 这个命令在重试之后会输出两条记录。先复现，再修复并验证。
```

功能提示词说明行为，以及哪些东西不能变：

```text
/poteto-mode 加一个 --json 参数。文本输出保持逐字节一致。两种形式都要验证。
```

重构提示词先固定行为，再移动结构：

```text
/poteto-mode 把解析逻辑移到一个模块里，行为零变化。先记录当前输出，改完后证明它没有变。
```

性能提示词说的是测量值，不是印象：

```text
/poteto-mode 在这个 fixture 上启动要 1.8s。做一次 trace，修掉实测出来的原因，给我看前后对比。
```

每条提示词都会转到对应的 playbook（[Bug fix](../../skills/poteto-mode/playbooks/bug-fix.md)、[Feature](../../skills/poteto-mode/playbooks/feature.md)、[Refactoring](../../skills/poteto-mode/playbooks/refactoring.md)、[Perf issue](../../skills/poteto-mode/playbooks/perf-issue.md)），你没有写出来的步骤由 playbook 补上：先复现再修复，先确定数据结构再实现，先固定行为再重构，先做性能剖析再优化。

如果要持续改进某一个数字，可以用 [Hillclimb playbook](../../skills/poteto-mode/playbooks/hillclimb.md)。给它指标、目标值和最少尝试次数，它就会在冻结的测量工具上循环，每次只验证一个假设。有效的改动保留，其余全部撤销。

这两套性能 playbook 都会用 [`/benchmark-checklist`](../../skills/benchmark-checklist/SKILL.md) 审查自己的数字。Perf issue 会审查基线和之后的每个数字，Hillclimb 则在冻结测量工具之前先审查它。什么时候该由你自己输入这条命令，见 [验证并交付](./06-verify-and-ship.md#vet-a-measured-number-with-benchmark-checklist)。

有时你想先弄清原因，再谈修复。对于正在发生的症状，例如泄漏、空闲时 CPU 空转或画面异常，[Runtime forensics playbook](../../skills/poteto-mode/playbooks/runtime-forensics.md) 会给运行中的进程加上观测手段。对于已经采集到的 profile，[Trace forensics playbook](../../skills/poteto-mode/playbooks/trace-forensics.md) 会读取文件，把热点帧对应到源码。两者给出的都是诊断，不是修复：

```text
/poteto-mode 这是那次慢启动的 cpuprofile。告诉我时间花在哪里，对应哪些源码行。先不要修。
```

## 用 `/tdd` 先写会失败的测试

如果缺陷有成本很低的本地测试路径，整条提示词可以只有几个字：

```text
/tdd 实现
```

有上下文时，这就够了。[`/tdd`](../../skills/tdd/SKILL.md) 会先写一个因预期原因而失败的最小测试，再写修复，然后重跑测试。如果测试需要搭建庞大的测试环境或依赖脆弱的 mock，技能会直接说明，并改用最接近的可执行检查。真实命令能提供更强的证据时，不要硬写测试。

## 按名字加载 TypeScript 规则

[`typescript-best-practices`](../../skills/typescript-best-practices/SKILL.md) 把类型系统方面的原则变成具体规则：可辨识联合、在边界处使用 `unknown`、穷尽处理所有变体、从 schema 派生类型。它不会自动加载，所以任务涉及 `.ts` 或 `.tsx` 文件时，请输入 `/typescript-best-practices`。

## 提交之前先清理

[Opening a PR playbook](../../skills/poteto-mode/playbooks/opening-a-pr.md) 在每次提交前对 diff 运行 `/deslop`，poteto-mode 则对 PR 描述和提交正文应用 [`/unslop`](../../skills/unslop/SKILL.md)。`/deslop` 随 `cursor-team-kit` 插件提供，不在 pstack 里。如果你没有它，就用平常的话要求同样的结果：去掉复述代码的注释、没有依据的防护判断、失效的兼容路径和无关的修改。

对于文案，`/unslop` 接受一个目标，以及你自己的附加规则：

```text
/unslop readme 的改动，不要用破折号
```

你会慢慢形成自己的简写。像 `unslop that, tighten it`（清理这段，再精简一些）这样的简短提示词，技能完全能读懂意图。

## 用 `/no-comments` 去掉注释

注释需要单独清理一遍，而且不能由写注释的那个 Agent 来做。作者会替自己的注释辩护，就像你会替你的辩护一样。所以在评审之前，把注释交给没看过的人：

```text
/no-comments 这个 diff
```

[`/no-comments`](../../skills/no-comments/SKILL.md) 会启动 [Comment Sicko](../../agents/comment-sicko.md)，这是一个只读的审查者，它允许保留的内容很少：许可证头、公开 API 的文档注释、解释代码无法说明之事的链接，以及由你无法改变的外部依赖造成的行为。其他一律删掉。你自己代码里令人意外的地方得不到这种豁免。这类注释会作为重构标记退回来，对于它接受的标记，`/no-comments` 会从根本原因上修复。如果注释声称某个约束，例如“不要删除”，技能会提议把它编码成类型、测试或 lint。无论哪种情况，注释都会被去掉。

这三者的分工值得分清。`/deslop` 清理代码里的冗余，`/unslop` 清理文案里的套话，`/no-comments` 把注释交给没有写过它们的审查者。

**常见错误：** 清理不是可有可无的润色。diff 里如果满是复述代码的注释和多余的防御代码，评审者会觉得它没有做完，而下一个缺陷就藏在这些多余的代码里。如果 diff 显得臃肿，提交之前就说 `deslop it`（清理一下），不要等评审指出来。

下一章：[验证并交付](./06-verify-and-ship.md)。
