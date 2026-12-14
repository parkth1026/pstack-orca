# Poteto Mode 本机端到端验收

2026-12-13 · Windows · Codex · pstack 0.15.51 · Orca `run_9abecbb8bfd1`

本轮验证一条 Bug fix（缺陷修复）流程。任务是让安装器在参数错误时也遵守 `--json`。主会话直接执行已安装的技能，使用 Orca 的真实模型委派。生产安装器未修改。

## 范围

- 核对本仓 Codex 实时技能列表。`poteto-mode` 只有一个已启用的入口，位于 `~/.codex/skills`。版本摘要为 `11832efb9ce242b852925226e917dd41dc7dc8db72291c995858a6537d67f8ab`。
- 从当前工作区逐文件复制安装器和依赖，校验摘要，建立无远端的独立仓库。原仓 `scripts/place.mjs` 已有未提交改动，直接使用工作区版本。
- 主会话选择 Bug fix 流程。实际从 Codex 技能入口和手册执行，未在 Orca 界面键入斜杠命令。外部 PR、上线、恢复会话和其他流程未测试。

## 实测

| 验收项 | 首次 | 复测 |
|---|---|---|
| 相同的 Orca 终端命令行矩阵 | 3/9 通过 | 9/9 通过 |
| 聚焦参数错误的回归测试 | 1/3 通过 | 3/3 通过 |
| 单独绑定临时用户配置后的独立输入 | 继承个人 Codex 根目录，结果弃用 | 14/14 通过 |
| 带修复副本的完整 Node 测试 | 42/43 通过，迁移测试找不到历史基线 | 43/43 通过，0 跳过 |

以上各组有交集。它们不能相加计算总数。所有错误用例仍以 1 退出。合法查询、普通文本错误和运行时拒绝在修复前后的输出逐字相同。

例如，执行 `node scripts/place.mjs status --home ../empty --agent grok --json`。修复前标准输出为空，错误和用法写入标准错误。修复后标准错误为空，标准输出为

```json
{"error":"Unknown agent: grok. Choose from: claude, codex, antigravity, omp, zcode"}
```

## 原因和选择

1. 参数解析调用 `fail()` 后直接退出。原来的 JSON 异常处理只覆盖命令执行阶段。选择在验证前识别精确的 `--json` 标记，并统一错误输出。保留所有宿主限制。
2. 在副本中先提交失败测试 `00c2503`，再提交修复 `3e54e72`。从两次提交重新导出并运行，回归测试文件字节一致，结果仍为两项失败和零项失败。
3. 独立验证首次修改 `HOME` 和 `USERPROFILE` 后继承了个人 `CODEX_HOME`。只读查询看到 61 个技能。绑定临时 `CODEX_HOME` 后为 0。主矩阵使用独立的 `--home`，其合法查询记录的路径和计数都证明使用了空目录。
4. 全量副本首次运行时，Git 在父仓子目录下解析历史路径，未找到历史安装器。将副本初始化为独立仓库，从本地父仓读取固定的 `9b74317` 后重新运行。核验了 203 个对应文件和新增测试，未修改迁移测试。
5. 本次使用 `Fix Root Causes` 定位首次偏离的参数分支，用 `Test Behavior, Not Implementation` 检查退出码和两个输出流，用 `Sequence Work into Verifiable Units` 分开提交测试与修复。按 `Prove It Works` 复测原始输入并从提交重放。

## 本机复查

运行文件保留在本机，未提交到项目。以下命令只查看和重放，不应用补丁。

```powershell
$d = '.pstack-orca/runs/codex/11832efb9ce242b852925226e917dd41dc7dc8db72291c995858a6537d67f8ab/run_9abecbb8bfd1'
node "$d/replay.mjs"
node "$d/independent.mjs"
git apply --check "$d/place-json.patch"
```

`comparison.json` 记录原始输入和修复后的对照结果。`before.json`、`after.json` 保存各次命令的输出流。初次读回的 JSON 截断，终端退出回执和子进程重定向日志保留。原始全量失败见 `full.log`，复测见 `full-with-history.log`。

## 派发核查

| 工作 | 派发编号 | 实际启动模型及推理强度 | Orca 结果 |
|---|---|---|---|
| 独立定位 | `ctx_03bf9f4bf7ff` | gpt-6.3-astra high | succeeded |
| 回归用例 | `ctx_97f24ab65a92` | gpt-6.3-astra high | succeeded |
| 修复实现 | `ctx_033e07374738` | gpt-6.3-astra high | succeeded |
| 注释审查 | `ctx_9a8c51a2cbb7` | gpt-6.3-astra high | succeeded |
| 独立复验 | `ctx_33d441680fe9` | gpt-6.3-astra medium | succeeded |
| 跨厂商审计 | `ctx_480a90456a1c` | gemini-4-neon high | succeeded |

六次派发均核对了注册版本、私有模型配置摘要、工作区、请求模型、实际启动参数和任务完成状态。注释审查只针对新增行，未发现应删除的注释或检查抑制指令。没有改动或恢复原注释。审计使用当前运行的可见记录和本地产物。

## 独立审计与补查

Gemini 4 Neon 对本轮记录提出了五项意见。下表列出审计之后的处理。审计代理没有再次审查补查结果。

| 问题 | 处理和剩余边界 |
|---|---|
| 代理记录只返回部分内容 | 前五个代理的可见首个工具调用都读取了 `worker.md`，也可见读取 `poteto-mode/SKILL.md` 的命令。部分模型摘要和输出被截断，审计代理的回读还缺开头。不能据此证明每条指令都被完整阅读和执行。 |
| 首次记录终端回读时截断了 JSON | 保留无效的 `read-before.json` 和 `read-after.json`。另开真实 Orca 终端，用 `console-replay.mjs` 导出两个提交，退出前完整读取。见 `console-captured.json`、`console-exit.json` 和 `replayed-streams.json`。 |
| 缺少部分技能的独立检查凭据与安装、卸载拒绝场景 | 重做 9 个入口检查，按 deslop 复查补丁。新增 6 个安装与卸载的无效参数场景。全部使用临时目录和 `--dry-run`，未实际安装或卸载。补查不能证明首次提交前的全部动作和顺序。 |
| 继承个人的 Codex 目录 | `profile.json` 实测显式临时目录、继承环境、绑定临时目录三种结果分别为 0、61、0。聚焦回归用例使用副本内的测试目录作为显式 home。最终重放另用全新临时目录并绑定 `CODEX_HOME`。 |
| 部分判定只记录结论 | 补存 `settlements.json`、`apply-check.log`、`file-checks.json` 和两次受保护文件清单。204 个套件文件摘要与预期匹配。对照记录的 654 项路径、摘要与联接均未变。独立复查 14 项的原始流在 `independent.json`。 |

## 最终重放

相同命令在同一个 Orca 终端先后运行两次提交。程序同时保留两次的完整标准输出、标准错误和退出码。下列命令汇总只显示第一行标准错误。

```text
RED 00c2503
status --agent grok --json {"exit":1,"stdout":"","stderr":"Unknown agent: grok. Choose from: claude, codex, antigravity, omp, zcode"}
RESULT 3/15
GREEN 3e54e72
status --agent grok --json {"exit":1,"stdout":"{\"error\":\"Unknown agent: grok. Choose from: claude, codex, antigravity, omp, zcode\"}","stderr":""}
RESULT 15/15
POTETO_REPLAY_OK
```

`git apply --check` 在当前父仓工作区通过。补丁只包含 `scripts/place.mjs` 和 `test/place-json.test.mjs`。父仓原有的未提交改动是这个补丁的基线。不要假定补丁可以直接应用到其他版本。

Grok 官方插件仍有 60 个技能和 2 个角色。移植版入口为 0。独立技能 `tdd`、`teach`、`unslop` 仍重名，因此严格零重名检查返回 1。没有修改 Grok、Cursor 或两份旧模型文件。
