# pstack 指南

不再对 Agent 事事插手，pstack 才能发挥得最好。你说清楚想要什么、怎样算做完，`/poteto-mode` 会挑选 playbook，在各个步骤需要时运行其他技能，并把证据拿给你看。这份指南用贴近实际的提示词，教你养成这个习惯。

你会学到：

1. [配置 pstack](./01-setup.md)。安装插件，选好模型。
2. [用 `/poteto-mode` 分派工作](./02-poteto-mode.md)。给它一个目标，看它挑选 playbook。
3. [理解代码](./03-understand.md)。先做一次只读调查，再用 `/how`、`/why`、`/teach` 和 `/recall`，然后才动手修改。
4. [设计改动](./04-design.md)。在代码把结构定死之前，先用 `/architect`、`/arena`、`/swarm`、`/interrogate`、原型和计划。
5. [构建并清理改动](./05-build-and-clean.md)。构建类 playbook、`/tdd`、`/unslop` 和 `/no-comments`。
6. [验证并交付](./06-verify-and-ship.md)。在真实应用上证明行为，对测试很少触及的部分做形式化验证，用 `/benchmark-checklist` 审查数字，然后开一个聚焦的 PR，一路推进到合并。
7. [让工作在你睡觉时继续](./07-overnight.md)。先有信任再开循环，写好过夜契约，留下可审计的决策日志，再用 Project 和自动化扩展到不止一个 Agent。
8. [用原则名引导方向](./08-principles.md)。24 个名字，可以在任务中途纠正 Agent 的方向。
9. [改成你自己的风格](./09-make-it-yours.md)。你自己的模式、用来根治重复错误的 `/correct`，以及怎样测试一次技能改动。
10. [配方与常见错误](./10-recipes-and-pitfalls.md)。可以照抄的提示词，以及可以避开的错误。

第一次请按顺序读。之后每一页都可以单独查阅。

卡住了，或者拿不准该用哪个技能时，输入 [`/poteto-help`](../../skills/poteto-help/SKILL.md) 加上你的问题：

```text
/poteto-help 我想评审这个分支，该用哪个技能？
```

它会回答问题，给你一条可以直接发送的提示词，并链接到答案所依据的技能或指南页面。它不会替你开工，因为一次 pstack 运行要花掉实实在在的 token，所以由你准备好之后自己发送。只有你输入它，它才会运行。

## 如果只记住一件事

用你自己的话，给 Agent 一个目标和一种检查方法：

```text
/poteto-mode 导出运行到一半时如果碰上重试，会写出重复的行。先复现，再修复并验证。
```

你不需要点名 playbook，也不需要罗列技能。“先复现”（repro first）加上一个可以检查的结果，就是 `/poteto-mode` 所需的全部路由信号。它会匹配到 Bug fix playbook，把步骤复制到待办列表，并在执行到每一步时调用合适的技能。

下一章：[配置 pstack](./01-setup.md)。
