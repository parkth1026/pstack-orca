# Arena 实机验收

2026-12-13 · Windows · pstack 0.15.51 · Codex 主会话 · Orca 本地运行 `run_1cd9d3d76e4b`

**通过**。Codex 和 Claude 并行交付两份检查器。Antigravity CLI 的 Gemini 独立评审。主会话修正验收条件，合并结果。原始记录和重新采集的记录各通过相同的 98 个用例。

## 证据

| 任务 | Orca 派发编号 | 实际启动参数 | 回执 |
|---|---|---|---|
| 候选 A | `ctx_5b89b912d90b` | codex · gpt-6.3-astra · medium | succeeded |
| 候选 B | `ctx_cfb3943aaf3e` | claude · claude-sonnet-5-5 · medium | succeeded |
| 交叉评审 | `ctx_c24f2db2c9a5` | antigravity · gemini-4-neon · high | succeeded |

1. 读取已安装的私有 `arena` 技能。用 `runtime/check.mjs` 检查宿主入口。每次委派前用 `runtime/models.mjs route` 检查当前配置摘要、版本与模型目录。
2. 用 `worker-show --full` 比对三份派发的 `requested` 和 `effective`。两组参数逐项相符。用 `worker-read --source auto` 取得三份执行记录，来源均为 `transcript`。模型记录以 Orca 实际启动参数为准，未查询供应商后台。
3. 新配置覆盖 9 个角色、5 个不同的模型与推理强度组合。全部组合通过路由检查。实跑了表中的 3 个组合。Astra high 和 Sonnet high 只做了路由检查。
4. Codex、Claude、Antigravity CLI、OMP 和 ZCode 各发现 61 个技能。五端均通过发起到 Codex 的路由检查。未让 OMP 和 ZCode 执行模型任务。

## 首次失败与修正

首轮两份实现都对原始记录报 `zcode`。我写的条件要求 `zcodeLoader.native` 等于 61。[采集程序](live-check.mjs)将技能数写入 `zcode`，将角色和诊断写入 `zcodeLoader`。[原始记录](live-check.json)没有该字段。两个候选和独立评审都指出了这个问题。首轮失败日志保留在本机。

| 原条件下的评分，每项满分 2 | 覆盖 | 异常输入 | 输出与顺序 | 维护性 | 合计 |
|---|---:|---:|---:|---:|---:|
| A | 2 | 2 | 2 | 1 | 7 |
| B | 2 | 2 | 2 | 2 | 8 |

主会话与 Gemini 都选择 B。两份实现的行为一致。A 依赖前一项判断来保护后续属性读取，删除一项检查可能引入空值异常。B 将容器校验与检查表分开。保留 B 的结构，采用评审建议，把缺失对象统一转为空对象。没有引入第二套判断分支。

修正后要求 `zcode === 61`，角色恰好包含 `comment-sicko` 和 `poteto-agent` 各一次，诊断列表为空。没有修改原始数据。修订后的 98 个用例覆盖错误类型、缺字段、重复角色、额外角色、顺序、输入不变性及多处同时失败。新旧采集结果在 JSON 解析后完全相同。

## 隔离边界

- 本次配置前后对比 654 项受保护记录，无差异。原版规则、旧版模型文件和 6 个独立技能联接均未变。
- Grok 和 Cursor 作为调用方或目标的 4 种组合均被拒绝。未配置的自动选择、额外推理强度和 ZCode 目标也被拒绝。
- Grok 实际发现 60 个官方技能、2 个官方角色，移植版入口为 0。严格零重名检查仍返回 1。独立来源的 `tdd`、`teach`、`unslop` 仍然可见。
- 本次只验证一轮 Arena。从已安装的技能入口执行，未测试在界面键入命令、恢复会话、完整 Poteto Mode 或升级流程。

## 本机复测

在仓库根目录执行。产物和去除会话正文的 `receipt.json` 留在本机运行目录。下面的命令只重放测试，不再调用模型。

```powershell
$d = '.pstack-orca/runs/codex/11832efb9ce242b852925226e917dd41dc7dc8db72291c995858a6537d67f8ab/arena-3998cde1'
node "$d/verify.mjs" final
node "$d/verify.mjs" final "$d/fresh.json"
```
