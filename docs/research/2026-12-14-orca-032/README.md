# pstack-orca 0.3.2 跨宿主验收

2026 年 12 月 14 日，在 Windows 的 Orca 1.4.310 内，Codex 从已安装的 0.3.2 启动了新任务。Codex 和 Claude Code 并行交付了两份实现。Antigravity 随后运行了同一组测试，两份实现均通过 8 项检查。主会话独立复测，结果一致。

## 实际执行

运行编号为 `run_7f0e54796739`。主会话调用 `setup codex` 返回 `unchanged`，保留 9 类角色、12 个候选项。派发前按角色读取并核对目标、模型、推理档位、版本和配置摘要。每位执行者都在自己的宿主上执行了入口校验。四份入口输出均为 `orca` 模式，版本标识均为 `43c524cc7975b41d2c46ef8e7d5ff27a8c0a9f5b45c69c5b173812181357edb1`。

| 任务 | 宿主 | 模型和推理档位 | 派发编号 |
|---|---|---|---|
| [实现一](one/summary.mjs) | Codex | `gpt-6-luna high` | `ctx_37d12f8c712d` |
| [实现二](two/summary.mjs) | Claude Code | `claude-haiku-5-5 low` | `ctx_26fd459eb0d9` |
| 独立评审 | Antigravity | `gemini-4-hydrogen low` | `ctx_e14bb74dae11` |
| 只读注释审查 | Codex | `gpt-6-luna high` | `ctx_38070cb29a29` |

[验收记录](evidence.json)摘自 Orca 的派发回执和各执行者的命令输出。Codex 与 Claude 的模型字段来自 Orca 的 `admitted` 记录。Antigravity 只给出了配置模型，其执行记录可确认宿主、测试命令、输出和退出码。开始时间按 Orca 的 UTC 记录统一格式。

## 评审与合并

[任务](request.md)要求按席位可用性区分可用角色、受阻角色和需要备用评委的角色。评审检查并行席位与评委池的不同规则、无效席位处理、顺序与输入保护、可维护性。评委给两份实现各 4 分，满分 4 分。

评委和主会话均选实现二作为基础。它先过滤无效席位，再按去重后的失败数量计算可用性。主会话采用实现一的角色遍历方式，省去了逐席位创建临时数组的操作。[合并后的样例](final/summary.mjs)也通过 8 项检查。三份代码只用于验收，插件运行时不加载它们。

## 离线复测

在仓库根目录运行以下命令。

```powershell
node docs/research/2026-12-14-orca-032/verify.mjs
```

预期输出如下。

```text
one 8/8 passed
two 8/8 passed
final 8/8 passed
```

该命令只验证留存的代码。重新验证真实派发需要在 Orca 中新建任务。
