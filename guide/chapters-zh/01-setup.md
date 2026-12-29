# 配置 pstack

在这一页，你会安装插件，选定 pstack 使用的模型，然后运行第一个任务。整个配置只有一条命令，外加一段简短的对话。

## 安装插件

在 Cursor 对话里运行：

```text
/add-plugin pstack
```

Cursor 会确认插件已经安装。

在 Claude Code 里，先运行 `/plugin marketplace add cursor/plugins`，再运行 `/plugin install pstack@cursor-plugins`。Claude Code 会给插件命令加前缀，所以本指南中的每条命令在那里都要带上 `pstack:` 前缀，例如 `/pstack:setup-pstack`，它会把模型规则写入 `~/.claude/rules/pstack-models.md`。其他差异见 [Claude Code 适配说明](../harness/claude-code.md)。

## 选择模型

运行：

```text
/setup-pstack
```

[`/setup-pstack`](../../skills/setup-pstack/SKILL.md) 会检测你有权使用的模型，询问推理预算，逐一展示各个角色（代码子代理、判断、评审小组），再问你想怎么配。回答这些问题即可。它会写入 `~/.cursor/rules/pstack-models.mdc`，这是一条很短的规则，每个 pstack 技能都会读取。

默认值与 `large` 预算相同。代码、文案和判断类工作用 Opus 5.5，推理强度为 `xhigh`；评审小组和 swarm worker 用 `high`。没有任何角色会高于 `xhigh`。在评审小组之外，只有两种情况会用 Fable 5.2：你为某个任务点名要用它，或者 Opus 5.5 对同一份任务说明跑了两次都没通过检查。`medium` 把每个角色降一档，`small` 降两档，两者花的 token 都更少。

你只需要覆盖自己在意的部分。规则里没有写到的角色，沿用技能自带的默认值。想恢复某个默认值，删掉该角色那一行即可。重新运行 `/setup-pstack` 时，凡是模型与默认值不同的角色都会保留。默认值变更之后，变更前写下的规则仍然锁定旧的默认值，直到你再次运行 `/setup-pstack`。那次运行会替换它认得出的旧默认值，告诉你换了哪些，并保留你的其他选择。如果它认不出某个锁定值，而你又想去掉它，请先删掉该角色那一行，或者删掉整个文件。

你可能想知道，用 Auto 会怎样。把角色设为 `inherit-parent` 或 `auto`，pstack 就会省略子代理的 `model` 字段，子代理于是继承父对话的模型。这两个值含义相同，都不是模型标识。对评审小组这类角色，值是一个列表，每一项运行一个子代理，所以列表长度就是小组人数。配置过程还会设定 `swarm workers`，也就是每个 `/swarm` worker 的默认模型，除非某次竞速为每条赛道单独指定了模型。

## 要不要接受验证技能的提议

配置的最后，`/setup-pstack` 会查找项目里有没有办法证明应用的行为，可以是 `verify-*` 技能，也可以是现成的测试驱动工具。如果两样都没有，它会问一次，要不要用 [`/create-verification-skill`](../../skills/create-verification-skill/SKILL.md) 生成一个。

选“是”，它会写入 `.cursor/skills/verify-<app>/`。这是一个项目内的技能，教 Agent 像用户那样操作你的应用。交付之前，它会先证明这个技能能用一次。选“否”，配置就继续往下走。你随时可以自己运行 `/create-verification-skill`。[验证并交付](./06-verify-and-ship.md#create-a-project-verification-skill) 一章有详细说明。

如果你刚开始用 pstack，请选“是”。能检查自己工作的 Agent，会一直做到检查通过。做不到这一点的 Agent，会把每个结果都交回来让你手工检查。整本指南里，验证技能的回报最大。

接下来，配置会再问一次，要不要用 [`/create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md) 生成形式化验证技能，除非项目里已经有了。测试只检查有人想到要写的情形。形式化验证技能则针对代码的一条关键性质，例如“同一个作业绝不会同时运行两次”，在声明的范围内检查每一种情形。如果代码里有并发、重试、状态机或解析器，出错代价高，测试又很少碰到会出错的那种情形，就选“是”。否则选“否”，以后情况变了再运行。详见 [验证并交付](./06-verify-and-ship.md#prove-a-property-with-a-formal-verification-skill)。

配置完成后，请新开一个对话。模型规则只对新会话生效。

## 控制开销

pstack 会在子代理和评审小组上多花 token，这是严谨的代价。想少花一些，可以这样做：

- 重新运行 `/setup-pstack`，选更小的推理预算或更便宜的模型。主对话用强模型，代码类角色用更便宜、更快的模型，是不错的搭配。
- 把角色设为 `auto` 或 `inherit-parent`，让它直接用对话本身的模型。
- 缩短评审小组的列表。每一项运行一个子代理。
- 把 `/poteto-mode` 留给需要严谨对待的工作。明显的小改动用不上它。

## 运行第一个任务

挑一件真实但不大的事，像跟同事交代那样把它说出来：

```text
/poteto-mode 给这个命令加一个 --json 参数。文本输出保持逐字节一致。两种输出都要验证。
```

留意待办列表。最前面的几项就是从匹配到的 playbook 复制过来的步骤，这条提示词匹配的是 Feature playbook。

接下来正常追问就行。如果想让 `/poteto-mode` 在整个对话里一直生效，在 `/` 菜单里选中它时，用 Option+Enter（Mac）或 Alt+Enter（Windows）代替 Enter。这样它就成为 [Custom Mode](https://cursor.com/docs/skills#using-a-skill-as-a-custom-mode)，每一轮都留在上下文里，直到你退出。Custom Mode 可以在 Agents Window 和 CLI 中使用。如果只按 Enter，技能只附加到那一条消息，随着对话推进，它的作用会逐渐减弱。

下一章：[用 `/poteto-mode` 分派工作](./02-poteto-mode.md)。
