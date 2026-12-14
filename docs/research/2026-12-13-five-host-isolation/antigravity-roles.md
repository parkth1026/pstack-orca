# Antigravity CLI 原生角色实机验收

2026-12-13 · Windows · agy 1.5.30 · [脱敏回执](antigravity-roles.json) · [复跑脚本](native-roles.mjs) · [前四端实测](native-roles.md)

**两个角色都通过了原生只读任务。** 本机运行包为 `54ea4c5c492e`。在 Orca 状态栏点 **pstack** 可以查看每个宿主的安装情况。五端各有 61 个技能和 2 个原生角色。

| 调用入口 | 角色预检 | 读取顺序 | 实际返回 |
|---|---|---|---|
| `agy --agent poteto-agent` | 首条命令退出 0 | Orca 适配说明、Poteto Mode、样本 | `sample_dbfe66d6d7e4 = 37` |
| `agy --agent comment-sicko` | 首条命令退出 0 | Orca 适配说明、角色说明、样本 | `sample_c259bdc87a88`，删除 0 条注释 |

每次调用使用独立的临时目录。提示词未提供随机标识。两个角色都返回了宿主、角色名和版本前缀。目录仅有 `sample.mjs`，内容未变。复跑脚本另一次调用 `comment-sicko` 也通过，标识为 `sample_5a95c1ebb9f5`。核验逻辑会拒绝错误的角色名、错误标识、缺失的预检以及缺失的文件读取记录。

## 运行范围

- 技能沿用 `~/.gemini/antigravity-cli/skills`。已迁移的技能目录只接受宿主自己的受信目标。角色写入 `~/.gemini/config/agents/{poteto-agent,comment-sicko}.md`。这是 [Antigravity 的个人配置目录](https://antigravity.google/docs/customization-discovery/?tab=cli)，可被同一用户的 Antigravity App 和 CLI 发现。没有向 Grok、Cursor 或共享的 `~/.agents` 添加角色。
- `mainAgent: true` 支持直接选择角色。`subagent: true` 允许宿主通过 [invoke_subagent](https://antigravity.google/docs/subagents/) 调用。此次实测的是直接入口。没有另测 Antigravity 内的嵌套委派、桌面 App 或写文件任务。Orca 内需要产出代码、文件或评审结论时继续走 Orca Worker。
- 安装器、体检、状态和卸载统一计算角色路径。已有同名文件或目录版角色受保护。项目里若有同名角色，私有预检拒绝继续。临时用户目录中 `agy agents` 的名单按安装前、安装后、卸载后依次为 0、2、0。

## 失败记录及调整

1. 默认入口的首轮对照在计划模式请求了无关技能，非交互进程拒绝读取。两次早期 `poteto-agent` 调用虽然进程退出 0，均未执行预检，也没有读回样本。角色文件随后显式声明了所需工具。
2. 第三次 `poteto-agent` 调用首次在沙箱读取 `.hosts.json` 时遇到 `EPERM`。它重试后读回了标识。该轮未通过首次预检标准。
3. 最终试验通过 `--settings` 给当前进程提供[限定权限](https://antigravity.google/docs/cli-permissions/)。允许读取安装清单、对应角色、当前版本和样本，允许执行该角色的预检命令，禁用文件写入。未使用全量自动批准。PowerShell 仍提示无法读取个人启动配置，预检返回 0 和匹配版本。未修改用户的长期权限或付费设置。直接用未预授权的非交互进程时，宿主仍可能拒绝读取。

## 额度对照

三次调用均使用 Gemini 4 Neon high。默认入口收到与 `poteto-agent` 相同的预检和文档读取要求，随后读取同样大小、标识不同的样本。以下数值是 `agy usage --json` 返回的剩余额度占比，按调用前后记录。

| 入口 | CLI 返回的 total_tokens | 周额度 | 5 小时额度 |
|---|---:|---:|---:|
| comment-sicko | 28,468 | 56.5309% → 56.5309% | 97.9384% → 97.9384% |
| 默认入口 | 33,407 | 56.5309% → 56.4284% | 97.9384% → 97.9358% |
| poteto-agent | 27,509 | 56.5309% → 56.4284% | 97.9384% → 97.9358% |

**不能从本轮读数计算单次扣费倍率。** 连续两次的起止值完全相同，后一次的起点高于前一次的终点。缓存、生成量也不同。不能据此认定角色免费或与默认入口精确等价。Google 维护者已在 [#1890 后续回复](https://github.com/google-antigravity/antigravity-cli/issues/1890#issuecomment-7270213103)说明撤回旧策略。超出基础额度后的积分消耗由 [Google 套餐和超额设置](https://antigravity.google/docs/plans)决定。本轮未核实账单。

## 回归和隔离

- 46 项测试通过。生成器检查、Orca 插件校验和本机体检通过。重启开发插件后，实际状态处理函数对五个宿主都返回 `61/61 skills, 2/2 native roles`。
- 五端的 10 个角色都通过新版本预检。另四端的 8 个角色去掉版本目录差异后与原文件逐字节一致。它们的模型实测沿用上次记录。
- Grok 官方插件仍为 60 个技能和 2 个角色，移植版入口为 0。严格检查退出 1，原因仍是独立的 `tdd`、`teach`、`unslop` 三个重名技能。前后检查结果相同。656 项文件、存在状态和链接目标无变化，包含旧模型、私有模型及 Antigravity CLI 设置。

## 单项复跑

以下命令使用真实账号并消耗额度。复跑脚本调用宿主并检查事件，额度快照需另外读取。

```powershell
agy agents
agy usage --json
$probe = 'docs/research/2026-12-13-five-host-isolation/native-roles.mjs'
node $probe --live antigravity poteto-agent
node $probe --live antigravity comment-sicko
agy usage --json
```
