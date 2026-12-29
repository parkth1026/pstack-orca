# 改成你自己的风格

poteto-mode 是一个人的风格。它底下的 playbook、路由和模型角色，换成你的风格同样好用。这一页讲怎样生成个人模式、记录一次会话的教训、修正仓库让 Agent 不再重复犯错、精简面向 Agent 的文字、编写一个聚焦的技能，以及在信任一次技能改动之前先测试它。

起步要比你想的更小。第一天不需要很多技能，甚至不需要这整个插件。用平常的话写提示词，观察 Agent 在哪里失败，同一种失败出现两次时，再加一个技能或一项检查。

## 用 `/automate-me` 生成你自己的模式

```text
/automate-me
```

你不用描述自己的风格，因为 [`/automate-me`](../../skills/automate-me/SKILL.md) 会从你的历史记录里读出来。它会在当前工作区的近期对话记录里，挖掘你反复表现出的偏好，包括回复方式、委派、验证、代码、文案和流程，然后问你哪些模式真的属于你。它通过 Cursor 内置的 `create-skill` 流程起草 `.cursor/skills/<your-name>-mode/SKILL.md`，用 [`/unslop`](../../skills/unslop/SKILL.md) 处理草稿，再从 worktree 开一个 PR，让你像评审其他改动一样评审它。

习惯变了，就再运行一次：

```text
/automate-me 用上次修改之后的所有内容更新我的模式技能
```

更新模式只挖掘技能上次修改之后的历史。你没有违背过的规则会保留，有了新证据的规则会修订，只有出现新模式时才会增加小节。

## 用 `/reflect` 记录一次会话的教训

刚做完一个让你有所收获的任务，就运行：

```text
/reflect 这次花的时间太长了。把我们学到的记下来，下次运行就不会重蹈覆辙。
```

[`/reflect`](../../skills/reflect/SKILL.md) 会读运行记录，只保留能改变未来 Agent 工作方式的教训，并把提议分成 `Accepted`、`Rejected` 和 `Backlog` 三类。在你批准之前，不会改动任何技能。只有会改变未来某个决定的提议，才值得批准。一次反常的会话只是个例，不是规则。

## 用 `/correct` 修正环境

如果你一次又一次地纠正 Agent 的同一个错误，修复就应该放进仓库，而不是放进你的下一条提示词。按约束力给各种办法排序：

1. 用架构或更好的数据结构，让错误不可能发生。
2. 用类型拦住它，或者用 lint、CI 检查拦住它，并在报错里写明怎么修。
3. 用测试抓住它。
4. 写成文档或 Agent 规则。Agent 跳过规则时，不会有任何东西失败，所以这个办法排在最后。

人工评审不在这份清单里。评审者不得不在每个 PR 上抓同一个错误，正是这里要解决的问题。这件事由 [`/correct`](../../skills/correct/SKILL.md) 来做：

```text
/correct agent 总是直接调用数据库客户端，而不是经过 repository 层
```

它会读近期的提交、回滚、评审意见，以及解释绕行办法的注释，然后把错误归类。同类错误出现两次才算一类。它从最频繁的类别开始修，每类一个提交，采用行得通的最高层级，并证明每项新检查在过去真实发生过的错误上会失败。它还在 Agent 说明文件里维护一张表，把每条规则和执行它的手段对应起来，这样，没有任何手段执行的规则，就会以同一错误再次出现的形式暴露出来。回复会列出每个类别的证据、选定的层级，以及更高的层级为什么行不通。

不带参数运行时，它会自己从历史里找出这些类别。`/reflect` 和 `/correct` 各有分工。`/reflect` 根据一次会话改进技能。`/correct` 修改仓库，让某一类错误无法再出现。如果修复方式是建立新的边界，就搭配 `/architect` 使用。[同时并行多个项目](./07-overnight.md#run-many-projects-in-parallel) 里有一条提示词，可以在整个仓库范围内同时做这两件事。

## 用 `/no-prose` 精简面向 Agent 的文字

```text
/no-prose
```

[`/no-prose`](../../skills/no-prose/SKILL.md) 会审计范围内面向 Agent 的非结构化 markdown（`AGENTS.md`、`CLAUDE.md`、`.cursor/rules/**`、`.cursor/skills/**` 和架构文档），把可以机械执行的声明编码成代码、类型、lint 或测试，并删除代码或现有检查已经在执行的声明。如果还有文字留下来，它会按照 [Eval playbook](../../skills/poteto-mode/playbooks/eval.md) 做一次三组对照的盲法消融实验，凡是达不到预先登记的保留标准的文字，一律删除。

`/correct` 和 `/no-prose` 各有分工。`/correct` 从 Agent 反复犯的错误出发，把修复编码下来。`/no-prose` 自上而下审计现有的文档、规则和技能，删除通不过盲法消融实验的文字。

## 编写一个聚焦的技能

如果你已经知道想记录哪个工作流程：

```text
/poteto-mode 写一个技能，用于在这个仓库里验证数据库迁移
```

编写技能会匹配到 [Authoring or modifying a skill playbook](../../skills/poteto-mode/playbooks/authoring-a-skill.md)。它走 Cursor 内置的 `create-skill`，校验 frontmatter 和链接，再通过 Opening a PR playbook 交付结果。面向 Agent 的文字，标准比面向人的更高，因为一句没用的话，会变成未来某个 Agent 照着执行的指令。让 playbook 来把住这个标准，不要随手写一份 `SKILL.md`。

有两种特殊情况，各有自己的生成器。必须操作你的应用并证明行为的技能，是验证技能，请改用 [`/create-verification-skill`](../../skills/create-verification-skill/SKILL.md) 和 [`/maintain-verification-skill`](../../skills/maintain-verification-skill/SKILL.md)。用模型检查器、证明或其他验证器检查代码某条性质的技能，是形式化验证技能，请用 [`/create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md) 和 [`/maintain-formal-verification-skill`](../../skills/maintain-formal-verification-skill/SKILL.md)。这两种都在 [验证并交付](./06-verify-and-ship.md#prove-a-property-with-a-formal-verification-skill) 一章里有说明。

## 用 `/technical-writing` 让文档达到标准

你交付的文字不只有技能。对于文档、RFC、readme、PR 描述和提交信息：

```text
/technical-writing 评审 readme 的改动
```

[`/technical-writing`](../../skills/technical-writing/SKILL.md) 采用一套分层的标准。它的目标，是让疲惫的工程师读第一遍就能看懂。它先确定文档的类型（教程、操作指南、参考手册或原理说明），再逐句处理：谁做什么，一句话只说一件事，没有任何地方可以有两种读法。你可以用它评审你自己或 Agent 刚写的内容，也可以在要文档时一开始就点名它。

## 盲测技能改动

改动一个技能，会影响之后的每次会话，所以要把它当作一次实验来测试，它本来就是实验。采用别人的技能也一样。先确认它让 Agent 在你的工作上做得更好，再决定留不留。

```text
/poteto-mode 对这个技能改动运行 eval playbook。两个变体用同一个任务，候选保持盲测。
```

如果某个技能总是做不到位，而你知道它应该怎么做，就在一个任务里完成修改和测试：

```text
/poteto-mode 更新评审技能，让它能标出缺失的迁移，并对这个改动做 eval。
```

一开始就要求做评测，能让改动经得起检验。根据一次糟糕的会话写出来的修复，往往会过度拟合那次会话；改得多了，技能就会偏离方向。评测能在发布之前发现这种偏离。

[Eval playbook](../../skills/poteto-mode/playbooks/eval.md) 围绕一种失效模式来设计，也就是观察者效应。知道自己正在被评测的 Agent，表现会不一样。所以，候选 Agent 拿到的是看起来很自然的任务，目录也清理过，绝不会看到“eval”或“candidate”这样的词，也绝不会知道彼此的存在。由一个裁判在中性标签下给所有输出打分；至于有没有沿着引用链读下去，则根据每个候选实际读过哪些文件来评，而不是看它自己怎么说。

在接受结论之前，亲自读完每一份输出。如果你不同意裁判，先怀疑评分标准，再怀疑自己的判断。

## 用 `/make-bot-ui` 做一个机器人界面

有一个特定场景的技能，是给 Grok Bot 用户用的。[`/make-bot-ui`](../../skills/make-bot-ui/SKILL.md) 会做一个小页面，上面的按钮通过 webhook 例程唤醒机器人。例如，你可以滑动浏览评审队列，每滑一次就让机器人处理那一项。webhook 的发送方密钥保存在你机器上的服务器里，所以永远不会进入浏览器或对话。这个技能还讲了怎样在 Tailscale 上开放这个页面。

**常见错误：** 不要因为技能表现不对，就在任务中途去改它。单独开一个 PR 修它，让任务继续推进。如果技能改动和功能开发混在一起发布，评审时看不见它，也没有办法评估它。

下一章：[配方与常见错误](./10-recipes-and-pitfalls.md)。
