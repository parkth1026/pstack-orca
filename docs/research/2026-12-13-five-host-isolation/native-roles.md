# 四个宿主的原生角色实机验收

> 此处保留版本 `11832efb9ce2` 的原始结论。后续版本已为 Antigravity 注册两个原生角色，见[第五宿主实机验收](antigravity-roles.md)。

2026-12-13 · Windows · Node.js 24.19.0 · [安装和发现](deployment.md) · [脱敏结果](native-roles.json) · [复跑脚本](native-roles.mjs)

**4 个宿主共 8 项原生调用通过。** 每个角色都读回了独立样本里的随机名称。样本目录没有新增文件，样本内容未变。Antigravity CLI 采用 Orca 委派，原生角色项为 `N/A`。本次没有把历史 Orca 任务计入原生调用。

| 宿主 | poteto-agent 返回的标识 | comment-sicko 返回的标识 | 身份证据 |
|---|---|---|---|
| Claude Code 2.1.346 | `sample_c9443813cd6c` | `sample_1c405d7227f4` | 显式指定 `--plugin-dir` 和 `--agent pstack-orca:<名称>`。初始化列表含对应角色。Bash 执行该角色的预检，Read 读取样本 |
| Codex 0.177.3 | `sample_041474f3a817` | `sample_b712c471ecd0` | `app-server` 的 `thread/read` 返回子线程的 `agentRole` 和父线程标识。子线程的预检退出 0，随后读取样本并完成任务。父线程没有执行命令 |
| oh-my-pi 19.5.1 | `sample_eb65e6f5df3e` | `sample_49ca013ec4ea` | `task` 指定唯一角色。`wait` 返回对应角色的 `completed` 任务和输出 |
| ZCode 0.18.0 | `sample_b2fa837b209e` | `sample_c744fdec96fe` | `Agent` 请求的 `subagent_type` 与子任务的 `agentType` 一致。按父调用标识关联预检、读取和结果 |

## 验收方法

1. 核对私有版本 `11832efb9ce2` 和各宿主的 `runtime/check.mjs <host> role:<name>`。每次使用新临时目录。子进程移除 Orca 会话变量，保留真实宿主的安装目录和登录态。
2. 在 `sample.mjs` 写入一行 `export const sample_<随机 12 位十六进制> = 37`。提示词只给文件名。禁止写文件或继续派发。父任务只派发并等待。
3. `poteto-agent` 必须返回标识、数值 37、宿主名和版本前缀。`comment-sicko` 必须返回标识和删除数 0。样本没有注释，本轮不验证删除能力。
4. 核对原生调用证据和样本内容。用错误标识和错误角色重放，验证脚本拒绝了这两类错误。原始事件含私有路径和模型输出，只在本机临时目录处理。JSON 的 `traceSha256` 对应本机保留的事件文本。Codex 使用精简事件，其他宿主使用命令行事件流。
5. Claude 使用 Sonnet 5.5 medium。Codex 父线程使用 GPT-6.3 Astra medium。OMP 和 ZCode 使用各自可用的 GLM-5.4。原生测试不通过 Orca 选择模型。私有模型配置摘要仍为 `83bd9aca9645`。

OMP 的命令行只提供任务结果。另用同一安装的 `discoverAgents` 和 `runSubprocess` 调用两种用户角色。工具回调都先收到预检成功和正确版本，再收到样本。两次独立标识见 JSON 的 `ompExecutor`。该证据只覆盖这两次额外执行。

## 失败和边界

- OMP 首次显式指定的 `openai-codex/gpt-6.3-astra` 在本机不可用。换成本机模型后，有一次命令退出 0，但只返回开工说明。该次未通过。复测等待任务交付并检查子任务输出。另一次直接调用中，预检先成功，样本的读取结果早于两份说明的读取结果。不能据此认定模型每次都先读完说明。
- ZCode 的 `poteto-agent` 首次在 210 秒超时。加长等待后通过。`comment-sicko` 首次读取了样本，随后才完成预检。此轮列入 `otherAttempts`。显式分步后，预检完成、读取说明、读取样本按顺序发生。脚本发现迟到的预检会退出 1。
- Claude 的 `comment-sicko` 在脚本复跑时有一次未满足预检与读取的联合断言。该次没有完整事件，无法确定是缺失事件还是顺序异常。脚本已拆开断言，明确要求分步调用。最终复跑标识为 `sample_b7165a29d031`。
- 结论覆盖真实的原生角色启动和只读任务。提示词无法强制工具调用顺序。不能把这次结果用于证明所有任务都严格按序执行，也不能证明文件写入或跨宿主派单。ZCode 可在本机运行角色，当前 Orca 配置仅允许它发起任务。

## 状态展示与隔离

Orca 状态栏的 **pstack**、命令面板和 `node scripts/place.mjs status` 使用相同的统计逻辑。当前包有 60 个 pstack 技能、1 个来自 cursor-team-kit 的 `deslop` 和 2 个角色定义。四个宿主各有两个原生入口。模型配置中的九项分工单独管理。

- 真实插件重启后读回五端各 `61/61 skills`。Claude、Codex、OMP、ZCode 各显示 `2/2 native roles`。Antigravity 显示 `native roles N/A`。
- `status --json` 按宿主返回 `nativeRoles.valid`、`expected` 和 `issues`。不适用时返回 `null`。验收临时安装中，移除一个 Codex 角色后 `doctor` 显示 `1/2` 并退出 1。状态命令只做文件检查，不发起模型请求。
- 44 项回归测试通过。插件校验、生成器一致性检查和本机体检通过。比较了 654 项文件摘要、存在状态或链接目标，变化 0 项。范围包括 Grok 官方插件、注册表和配置、Cursor 原版规则、旧模型文件、Claude 设置，以及两个共享位置的 `tdd`、`teach` 和 `unslop`。

## 单项复跑

以下命令在本机 Windows 环境使用真实账号并消耗模型额度。脚本要求显式传入 `--live`。每次只跑一个角色。它不参与 `node --test`。用空临时目录承载样本，保留样本便于核验。宿主可能保存自己的会话记录。

```powershell
$probe = 'docs/research/2026-12-13-five-host-isolation/native-roles.mjs'
node $probe --live codex poteto-agent
node $probe --live claude comment-sicko
node $probe --live omp poteto-agent
node $probe --live zcode comment-sicko
```

两个角色名可以互换。脚本依赖本机命令和登录态，Codex 支持 `PROBE_CODEX_EXE` 指定可执行文件，ZCode 使用本机 `~/bin/zcode.cmd` 对应的 Node.js 入口。脚本整合了本轮各宿主的调用和断言。四端事件都通过了回放。整合后又实跑了 Codex 和 Claude 两个入口。
