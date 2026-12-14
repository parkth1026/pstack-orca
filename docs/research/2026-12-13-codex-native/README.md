# Codex 独立使用验收

**两份独立项目都通过。** 用户在 Codex 输入一次 `$poteto-mode`，主会话复现通知重复，原生角色 `poteto-agent` 修改一行代码。主会话核对差异并重测。在新的 Codex 进程中复查，测试仍通过。整个过程没有安装 Orca 插件，也没有配置 pstack 模型表。

[会话与命令记录](evidence.json) · [安装入口](../../../README.md#独立使用-codex) · [独立模式规则](../../../adapter/codex.md) · [自动化测试](../../../test/codex-native.test.mjs)

## 从空目录开始

实测环境为 Windows、Node.js 24.19.0、Codex CLI 0.177.4。两组各自新建用户目录、`CODEX_HOME` 和 Git 项目。测试进程移除所有 `ORCA_*` 环境变量，从 `PATH` 移除 Orca。`where.exe` 查找 `orca`、`orca-dev`、`orca-ide` 均返回 1。机器上保留原有 Orca。通过本机 Codex app-server 使用已有账号，未重新注册或验证登录界面。

启动时先用 `skills/list` 确认实际加载的路径，再按 Codex 的技能选择协议发送技能和用户原话。各步分别开新进程。未向修复请求添加模型、角色或委派提示。只读任务使用 `read-only`，修复使用 `workspace-write`。两组均使用 Windows `unelevated` 沙箱。

| 步骤 | C02 临时会话 | D01 保留历史的会话 |
|---|---|---|
| 首次安装 | 61 个技能，2 个角色 | 61 个技能，2 个角色 |
| 新进程实际发现 | 本版 61 个技能，工作入口唯一 | 本版 61 个技能，工作入口唯一 |
| `$poteto-help` | 25.9 秒，给出只读排查指令，说明无需配置模型 | 跳过，直接修复 |
| `$poteto-mode` 只读排查 | 34.4 秒，复现错误并定位到重试次数。工作区未变 | 跳过，直接修复 |
| `$poteto-mode` 修复 | 133.0 秒，子线程修改 | 142.0 秒，子线程修改 |
| 新进程只读复查 | 27.8 秒，正确判定通过 | 27.3 秒，正确判定通过 |
| 任务后运行 `$setup-pstack` | 21.1 秒，说明沿用会话设置，未写模型表 | 未运行 |
| 同版重装 | 体检通过，保留项目修改 | 未运行 |
| 卸载后新进程发现 | 0 个本版技能 | 0 个本版技能 |

耗时包含模型等待和工具调用。每个步骤只测一次。没有比较 Orca 与原生委派的速度。C02 的首次安装早于最后一处状态文案调整。D01 首次安装和 C02 重装已验证最终文案。两组的技能包摘要均为 `36b12d119551` 开头。

## 用户实际发送的任务

```text
$poteto-mode 修复同一用户同一事件重试收到多次通知的问题。不同用户和不同事件各自保留首条通知。用 node repro.mjs 验证修复前后。只改 notify.mjs，测试保持原样，不提交、不发布。
```

两次均从 Codex 线程事件核对父线程、子线程、角色、文件写入和实际模型。主会话与子线程均使用 `gpt-6.1-terra medium`。模型身份以运行记录为准。聊天回复只说了 GPT-6，未给出具体档位。

| 观察项 | 修复前 | 修复后 |
|---|---|---|
| 去重键 | `[userId, eventId, attempt]` | `[userId, eventId]` |
| `node repro.mjs` | `alice/order-7=2 total=4 expected=1,3` | `alice/order-7=1 total=3 expected=1,3` |
| 退出码 | 1 | 0 |

两份项目都只改了 `notify.mjs`，没有修改测试或新增提交。另用 4 位用户、5 个事件、每个事件 5 次尝试独立复测。每份项目的 100 次调用留下 20 条通知，全部保留第 1 次尝试。仅覆盖单进程内存中的去重。未验证并发投递、持久化或重启恢复。

## 首轮失败和剩余卡点

1. 空的 Windows 配置目录缺少沙箱设置。请求写入工作区，实际得到只读策略。预检被拒，未启动命令。测试只在临时目录配置 Windows 沙箱。产品不改用户权限。
2. 两个早期临时会话出现 `no rollout found for thread id`。主会话自行改完代码，委派判为失败。其中一组使用本机原有的完整访问权限设置，也遇到同一错误。新版明确要求 `fork_turns="none"`，单独传入任务范围和验收要求。新样本都观察到原生子线程写文件。这里依赖模型遵守指令。
3. C02 和 D01 首次写任务的预检命令，从 Windows 沙箱记录的开始到结束分别用时 60.882 秒和 59.634 秒。D01 结束后从普通进程运行同一检查，三次为 271、260、247 毫秒。环境与缓存状态不同，尚未定位等待原因。
4. 其他宿主仍使用原有模型目录。独立 Codex 不调用跨厂商裁判。原生入口只在缺少 Orca 会话和终端标识时生效。继承了这些标识的终端仍会进入 Orca 流程。没有重跑五端或真实跨宿主派单。

## 在新项目复现

先完成 [Codex 安装](../../../README.md#独立使用-codex)。在仓库根目录用 PowerShell 运行以下命令。它只向新的临时目录写入复现文件。运行后预期退出码为 1。用 Codex 在该目录打开一个会话，发送上面的任务，复测应得到 0。

```powershell
$sample = (Get-Content -Raw -Encoding utf8 docs/research/2026-12-13-codex-native/evidence.json | ConvertFrom-Json).sample
$project = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
Set-Content -LiteralPath (Join-Path $project.FullName 'notify.mjs') -Value $sample.before -Encoding utf8
Set-Content -LiteralPath (Join-Path $project.FullName 'repro.mjs') -Value $sample.test -Encoding utf8
Set-Location -LiteralPath $project.FullName
git init --quiet
node repro.mjs
```
