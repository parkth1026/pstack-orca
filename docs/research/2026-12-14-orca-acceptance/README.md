# Orca 跨宿主实测

2026-12-14 · Windows · 本机插件 0.3.0 · pstack 0.15.51 · [使用说明](../../../README.md) · [范围决定](../2026-12-14-pstack-comparison/orca-scope.md)

**Codex 在 Orca 内成功派发给 Antigravity。它执行了测试，还发现两个候选都漏掉的排序错误。** 另一次测试由 Claude Code 派发给 Codex。Codex 改了文件，Claude Code 收到结果并复测。

## 1. 实际派发

| 主会话 | 执行宿主 | Orca 生效参数 | 派发编号 | 交付 |
| --- | --- | --- | --- | --- |
| Codex | Codex | `gpt-6-luna high` | `ctx_1c13ad7c8266` | [候选 A](sample/a.mjs) |
| Codex | Claude Code | `claude-haiku-5-5 low` | `ctx_3e1bcebbe596` | [候选 B](sample/b.mjs) |
| Codex | Antigravity | `gemini-4-hydrogen low` | `ctx_c783f36fcd18` | 运行两份候选，指出全局顺序错误，推荐 A |
| Claude Code | Codex | `gpt-6-luna high` | `ctx_1c94c2210bb4` | [修复重复计费](sample/ledger.mjs) |

两个真实 Orca 主会话都从当前工作区启动。它们通过绝对路径读取隔离安装中的入口，用本机模型表的副本发起真实任务。派发使用 `orca orchestration worker-start`。候选按文件分开，无需新建 Git 工作树。两个主会话都收到了 `worker_done`。任务材料是可公开的测试样本。

[执行记录](evidence.json)保存了两个 Run 的四条派发。[提取脚本](collect.mjs)从本轮私有归档中的 `worker-show --full`、`worker-read --source auto` 和主会话记录核对以下字段。

1. 核对发起会话的 ID、执行宿主、任务 ID、派发 ID 及返回消息。
2. 核对四次入口校验的 `mode=orca` 和相同的版本摘要 `79014cce8def8e15c2f14f6e9b42ad6a9c9e7000f1a4c4d55ea317388a41de27`。
3. 核对 `requested` 和 `effective` 的模型与推理档位。四份记录都来自执行记录 `transcript`。三份带有 Orca 的 `runtime.source=admitted`。Antigravity 缺少独立的 `runtime` 字段。它的实际执行命令、测试输出、退出码 0 和评审回信均可核对。未向模型供应商查询后台记录。
4. 重新运行已归档的实现。主会话聊天记录能看到工具状态和回复。以下重放结果由本轮另起进程测得。

## 2. 两份实现都通过了原测试，为什么还要评审

合同要求按 `(user, event)` 第一次出现的全局顺序输出。重试取最大 `attempt`，相同值以后一次为准。给出 `(p,x)、(q,y)、(p,z)`，期望顺序为 `x,y,z`。两份候选先按用户分组，再展开各组，实际顺序都是 `x,z,y`。

Antigravity 在[原有 8 例](sample/verify.mjs)全部通过后指出这个漏洞，还发现 B 允许非普通对象。主会话选择 A，保留分组索引和普通对象校验，新增按首次出现顺序保存的列表。B 的分组方案与 A 相同，未合入。另加[两个反例](checks.mjs)后，A 通过 9/10，B 通过 8/10，[合并版](sample/final.mjs)通过 10/10。

另一个任务要求同类别、同事务只计费一次。原逻辑累加所有记录，[复现命令](sample/repro.mjs)通过 3/6，退出码 1。Codex 按类别和事务编号去重，Claude Code 复测通过 6/6，退出码 0。该样本只处理合法输入。

## 3. 第一次使用与升级

1. 旧测试提示让主会话先读 worker 规则。它把 `orca` 当成执行宿主，入口校验拒绝。改为直接从主会话技能入口启动。早期适配器还会让 Codex 把 Orca 内置的 `orchestration` 当成 pstack 技能，派发在校验时停止。新版明确两种加载方式。新开的 Codex 主会话完成了第 1 节的三次派发。
2. 主会话首次从仓库根目录传入相对路径时，测试脚本再次拼接路径。进入样本目录后复测通过。[离线重放](verify.mjs)已固定样本目录。
3. 直接比较生产包和上游固定提交 `a0ddd1a6`。22 份流程逐字节一致。60 个主技能文件中，39 份原文一致或仅加入口指引。其余 21 份涉及模型、身份、路径、历史记录、安装、项目验证或别名。具体列表由[检查脚本](../2026-12-14-pstack-comparison/verify-orca-scope.mjs)打印。原版流程保留了 Cursor 专用说法，执行时以 [Orca 适配器](../../../adapter/orca.md)为准。未逐个实跑全部流程。
4. 空配置先预览。复制本机官方 Cursor 规则后，预算和 8 个角色可以按引用共享。原版裁判为 `inherit-parent`，需要改用显式候选。用隔离配置确认后，Codex、Claude 和 Antigravity 三端重复检查均返回 `unchanged`。在隔离目录中卸载重装，保留了共享配置。官方 Claude 规则和两份规则互相冲突的情况使用自动化样本测试。
5. 个人安装已有明确的 Orca 角色表，升级沿用原值。通过本机开发插件预演和更新已登记的五个宿主。更新前已备份 678 个受管文件和登记表，更新后逐个校验。五端各 61 个技能、2 个角色。重复预演变化为 0。使用真实任务的宿主限 Codex、Claude 和 Antigravity。OMP 和 ZCode 仅核对安装和入口。ZCode 仅可发起任务。
6. Grok 发现结果在升级前后逐字节一致。两次都有 60 个官方技能、2 个官方角色、0 个移植或未知来源。严格检查仍因用户原有的 `tdd`、`teach` 和 `unslop` 三个独立同名技能退出 1。临时用户对照为零重名。Grok 登记表、Cursor 官方规则、Claude 设置与 Orca 私有模型表的文件摘要均未变化。

## 4. 本机日常入口

用真实个人安装重新打开 Orca 的 Codex 聊天。只输入 `$poteto-help` 和评审需求，不给安装路径。它识别了 `codex` 宿主、`orca` 模式、原配置摘要 `09cbd35e425e` 和 Gemini 评审席位。随后输入 `$poteto-mode` 和复核要求。Codex 派给 Antigravity 的 `ctx_d720754a65de` 实际运行了本报告的验证脚本，退出码为 0。

首次复核有两个卡点。评审读取指定文件时漏掉一级运行目录，误报摘录不存在。Codex 还把 `comment-sicko` 当成模型设置标签，校验按预期拒绝。已在 `poteto-mode`、`poteto-help`、`no-comments` 的宿主入口明确要求写出完整绝对路径。角色用 `role:comment-sicko` 检查，模型按 `judgment and prose` 的配置校验。五端各更新 3 个入口，版本目录和模型表未变化。

重新在个人安装下开一个 Codex 会话。它在同一次 Run 中派出 Antigravity `ctx_e07eb54fe818` 和 Codex 注释审查 `ctx_420f2beb8b8c`。两者均返回成功。Antigravity 读到了完整的验收摘录和补充记录，再次执行重放命令，退出码 0。注释审查提示的五行位于原有入口生成和清理代码，超出本次角色指引改动，保留原样。

[本机派发](live.json)与[部署检查](deployment.json)分别记录任务执行和安装状态。加上隔离安装，本轮有三次 Codex 经 Orca 派给 Antigravity 并收回结果。首次真实主任务为独立评审，后两次使用同一个离线重放命令。该样本证明链路可工作，无法据此估算长期成功率。最终的 `10/10` 来自扩展用例的重放。原始竞赛使用 8 个用例。

## 5. 复核

在仓库根目录运行以下命令。第一条离线核对 7 份脱敏派发记录、安装检查和样本行为，不发起模型请求。第二条还需要固定版本的 `.references/upstream` 与 `.references/Tauri-EPO-pstack-orca`。入口修正前全量测试通过 83/83。补充角色与模型标签回归测试后，最终通过 84/84。

```powershell
node docs/research/2026-12-14-orca-acceptance/verify.mjs
node docs/research/2026-12-14-pstack-comparison/verify-orca-scope.mjs
node scripts/build-tree.mjs .references/upstream --check
node --test test/*.test.mjs
node scripts/place.mjs status
orca plugin validate . --json
```

在保留本次历史的同一台 Orca 上，可以用以下命令复查原始派发。私有记录未放入报告。离线重放无法证明后续模型服务可用性或长期稳定性。

```powershell
orca orchestration worker-show --dispatch ctx_c783f36fcd18 --full --json
orca orchestration worker-read --dispatch ctx_c783f36fcd18 --source auto --json
```
