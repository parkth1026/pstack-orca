# Orca 如何只给 Claude Code 加载私有插件

2026-12-13 · 本机 Windows · Orca 1.4.308 · Claude Agent SDK 0.3.330 · [总报告](README.md)

**推荐在 Orca 的 Settings → Agents → Claude Code → Arguments 追加一项 `--plugin-dir "D:/p stack"`。** 示例路径代指私有插件根目录。保留现有参数。不要写进 Claude 用户设置或系统环境变量。无需换 HOME、换命令或手工新开终端。该设置覆盖本机 Orca 为 Claude 创建的新进程，范围跨项目。普通终端中手敲的 `claude` 不经过这个参数生成器。

**存在例外。** 旧的休眠终端按原记录恢复。正在运行的进程和接管的终端不会重新解析启动参数。若要求这些会话也立刻生效，单改 Arguments 不足以保证。若已有用户 `--plugin-dir`，先停止追加，核对原插件。Orca Chat 拒绝用户重复项。不能替换用户插件、自动写入全局市场或清空原有启动配置。

**后续复测**　[Claude SDK 实验](claude-sdk.mjs)用实际内置插件和临时私有插件启动了全新的 Claude 进程。[初始化结果](sdk-observed.json)返回 61 个私有命令、两个带前缀角色。内置技能也加载成功。恢复仅核对参数，未恢复用户会话。下表保留首轮参数实验与静态分析的范围。

## 证据和边界

| 路径 | 结论 | 证据 |
|---|---|---|
| 新建 Chat | PASS，参数构造 | Orca 解析带空格路径，SDK 最终同时给出 `--plugin-dir=D:/visuals` 和两个参数 `--plugin-dir`、`D:/p stack`。测试使用模拟内置目录。 |
| Chat 恢复并重新启动 Claude | PASS，参数构造 | 同一组参数另加 `--resume=<测试 UUID>`。后端在启动时读取当前 Arguments。未启动真实会话。 |
| 新建 CLI | PASS，命令构造 | PowerShell 命令为 `claude '--plugin-dir' 'D:/p stack'`。保存的 launchConfig 同时含 agentCommand 和 agentArgs。 |
| CLI 恢复 | 有条件，静态检查 | 普通恢复可读当前参数。显式 agentArgs 有优先权。savedRestoreRecipe 取旧命令、参数和环境。若无可用记录，默认空参数和空环境，可能保留 Claude 的权限参数。 |
| worker-start 新建 Claude | 静态检查 | 按执行主机的设置走 Chat 或 CLI。使用现有 `--terminal` 时没有启动参数注入机会。远端和 WSL 未验证。 |
| 对其他宿主的影响 | PASS，合成设置 | 只设置 claude 后，grok、codex、antigravity、omp、zcode 均未得到该参数或测试变量。父进程环境、项目规则和旧安装另查。 |
| 已登录的 UI 操作、真实恢复、worker 执行及卸载 | NOT_RUN | 未操作真实会话或配置，未向模型发任务。不能据此断言用户环境已完成隔离。 |

## 内置插件为何可以保留

1. **Chat** 在内联可视化启用、资源就绪且 CLI 支持时，通过 SDK 的 plugins 传入 Orca 自带目录。发行包中有 `resources/native-chat-visuals/.claude-plugin`。用户的单个参数走 extraArgs。两者生成独立的命令行选项。[Claude CLI 参考](https://code.claude.com/docs/en/cli-reference)说明可以重复传入插件目录。Orca 的用户参数解析器另有约束，两个用户选项或一个选项带两个值都会报 `multipleValues`。Orca 管理的关联技能目录另走 `--add-dir`。
2. **CLI** 在 Windows 本地启用状态钩子、Claude 子代理导航、Claude 可用且插件与配置目录就绪时，Orca 在进程变量 `CLAUDE_CODE_PLUGIN_DIRS` 中按分号保留其他目录，移除已标记的旧内置项，再附加当前内置项。路径为 `<userData>/claude-agent-view/<插件内容 SHA256 前 20 位>/<插件名>`。内容变化会改变路径。Orca 默认打开这两项和 Chat 内联可视化。不能假定每个运行实例都启用它们。
3. **Environment** 可为 Claude 单独设置变量。后端会合并宿主、账户等环境，Chat 还可按能力检测删除不支持的变量。该配置可能替换继承的同名值。不要手填 Orca 动态目录。若 Claude 自身设置已覆盖同名变量，需要单独核查内置导航。优先使用 Arguments，保留现有环境。
4. **迁移和卸载** 都要检查已保存的终端记录。旧记录可能漏掉新参数，也可能继续引用已卸载目录。保存原配置信息，先验证全新会话，再分别验证休眠恢复和新建 worker。不要直接改写旧会话。若用户已配置其他插件、主机策略拒绝加载或启动路径异常，应报告该路径未通过。

## 本机定位

在 PowerShell 用本机会话指定的 Orca 可执行文件运行以下只读命令。若没有设置该变量，Windows 用 `orca`。

```powershell
& "$env:ORCA_CLI_COMMAND" skills get orca-cli
& "$env:ORCA_CLI_COMMAND" agent launch --help
& "$env:ORCA_CLI_COMMAND" orchestration worker-start --help
$res = "$env:LOCALAPPDATA/Programs/orca/resources"
Get-FileHash "$res/app.asar"
```

两个命令都不公开单次传递自定义插件参数的选项。前者有 `--surface`，后者跟随用户设置。`--environment` 选择执行服务器。版本匹配指南的 Starting agents 说明新标签页和 agent launch 共用启动流程。

本次 `app.asar` SHA256 为 `F3777B3E065AFA00D7B54446C21423C0683D3355A0927C83DDA50D959223CE2A`。下列行号和函数名只适用于该构建。

- `app.asar.unpacked/out/renderer/assets/AgentsPane-DV1FU3Sk.js` 搜索 `onSaveArgs`、`saveEnvironment`、`environment-set`。在 `out/shared/agent-launch/choices/tui-agent-launch-defaults.js` 第 111–176 行核对保存与按 agent 解析。默认开关见 `out/shared/settings/default-global-settings.js` 第 146、263–264 行。
- `app.asar/out/main/chunks/packed-backend-DZ7KjjrS.js` 第 636 行为终端配置。第 4151、4331、6485 行连接 structuredAgentLaunchEnv、resolveLaunchArgs 与 Claude。第 4331 行检查 j7、savedRestoreRecipe、_Tn、M7。第 4355 行另有按当前配置恢复的分支。第 6789 行的 VAa 将 worker 分送到 FAa → createTerminal 或 IAa → jEt，第 642 行创建结构化会话。
- 同目录 `packed-backend-startup-DCXDczM5.js` 第 857、1031、1035、1037、1120、1170 行核对资源目录、Gxr、Kxr、SDK 启动、环境变量检测和 lRr 的 resume/sessionId 分支。第 2789、2791 行查看 S5a、T5a、D5a、O5a、e7a。默认 CLI 插件由 Orca 动态生成。

## 离线复查

以下 Node.js 脚本在临时目录执行。它只针对上述发行包。先验证哈希，再提取参数函数。SDK 的自定义启动回调捕获参数后抛错。测试指定不存在的可执行文件，不调用 Claude。测试只在临时进程设置 HOME 和 USERPROFILE，部署无需修改两者。

```js
// probe.mjs
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
const root = path.join(process.env.LOCALAPPDATA, 'Programs/orca/resources')
process.env.HOME = process.env.USERPROFILE = process.env.CLAUDE_CONFIG_DIR = process.cwd()
const buf = fs.readFileSync(path.join(root,'app.asar'))
if (createHash('sha256').update(buf).digest('hex') !==
    'f3777b3e065afa00d7b54446c21423c0683d3355a0927c83dda50d959223ce2a') throw Error('build changed')
const header = JSON.parse(buf.subarray(16,16+buf.readUInt32LE(12)).toString())
const file = header.files.out.files.main.files.chunks.files['packed-backend-startup-DCXDczM5.js']
const pos = 8 + buf.readUInt32LE(4) + Number(file.offset)
const code = buf.subarray(pos,pos+file.size).toString()
const parse = Function('o', code.slice(code.indexOf('var Uxr=new Set('),
  code.indexOf('function qxr(e)')) + ';return Kxr')({
    $r: class extends Error { constructor(...values){ super(values.join('/')) } }
  })
const load = createRequire(path.join(root,'app.asar.unpacked/out/main/chunks/probe.cjs'))
const cli = load('./node-cli-startup-C08TPrlz.js')
const defaults = load('./node-daemon-zod-isolated-6hRfU_lI.js')
const terminal = load('./node-daemon-startup-Xl0eaXA6.js')
const cfg = {agentPermissionDefault:'own',agentDefaultArgs:{claude:'--plugin-dir "D:/p stack"'},
  agentDefaultEnv:{claude:{CLAUDE_CODE_PLUGIN_DIRS:'D:/env'}}}
for(const agent of ['claude','grok','codex','antigravity','omp','zcode']){
  console.log(agent,cli.xi(agent,cfg),defaults.nt(agent,cfg,'win32'))
}
const v = {agent:'claude',cmdOverrides:{},platform:'win32',shell:'powershell',
  agentArgs:defaults.rt('claude',cfg,undefined,'powershell'),agentEnv:{},isRemote:false}
const out = terminal.hs(v)
console.log(out,terminal.Cs({...v,...out.resumeLaunch}))
const args = cli.xi('claude',cfg)
const opt = parse({configuredArgs:args,visuals:{pluginDir:'D:/visuals',scratchDirectory:'D:/temp'}})
try { parse({configuredArgs:[...args,...args]}) } catch(e){ console.log(e.message) }
const {query} = await import(pathToFileURL(path.join(root,'node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs')))
for (const resume of [undefined,'00000000-0000-4000-8000-000000000001']){
  const stop = Error('CAPTURED')
  try {
    const q = query({prompt:'',options:{...opt,resume,pathToClaudeCodeExecutable:'Z:/never-run.exe',
      env:defaults.nt('claude',cfg,'win32'),
      spawnClaudeCodeProcess({args,env}){console.log(args,env.CLAUDE_CODE_PLUGIN_DIRS);throw stop}
    }})
    await q.next()
    throw Error('capture missing')
  } catch(e){ if(e!==stop) throw e }
}
```
