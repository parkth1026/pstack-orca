# 五个宿主如何与 Grok 原版 pstack 隔离

2026-12-14 更新。本文记录旧方案。Claude Code 当前通过私有本地目录加载，启动时无需传参。见[普通启动与 Grok 隔离复测](../2026-12-14-claude-startup/README.md)。

[前四端原生角色验收](native-roles.md)和 [Antigravity 补测](antigravity-roles.md)分别记录了五个宿主的角色调用。

2026-12-13 · Windows · [上次冲突实测](../2026-12-13-grok-pstack-isolation.md) · [路线图 #3](https://github.com/parkth1026/pstack-orca/issues/3) · [接入 #5](https://github.com/parkth1026/pstack-orca/issues/5#issuecomment-7660105954) · [配置 #7](https://github.com/parkth1026/pstack-orca/issues/7#issuecomment-7660108853) · [升级 #6](https://github.com/parkth1026/pstack-orca/issues/6#issuecomment-7660110530) · [带来源核对的复测](verified.json) · [第一轮](observed.json) · [复现实验](probe.mjs)

**当前实现使用一份私有运行包和五个宿主入口。** Codex、Antigravity CLI、OMP 和 ZCode 可以从各自的目录加载。Claude Code 只在启动会话时传入私有插件。用户正常打开 Grok 时保留官方插件、角色和模型规则。即使 Orca 启动的是 Grok，也按 Grok 处理。

**最新进展**　[安装后复测](deployment.md)直接使用本仓安装器。临时环境的 Grok 保留了 60 个官方技能、两个官方角色和原版模型规则，移植版入口为 0。新配置读写、模型目录校验和旧版迁移回滚已在临时目录通过。本机已完成切换。Grok 的 60 个官方技能和 2 个官方角色仍在，移植版入口为 0。重名由 60 个降至 3 个，均来自独立技能。原版模型规则与旧模型文件未改。未向模型发任务。

**实施决定**　保留同一个 Windows 登录账户。移植版不再向共享目录发布技能或角色。用宿主启动参数和原生目录控制发现，用固定路径控制配置，用允许列表控制委派。若要求两个进程在操作系统层互相无权访问文件，必须使用独立账户和访问权限，或独立虚拟机。

| 需要保护的操作 | 应当发生的行为 |
|---|---|
| 在 Grok 中启动 pstack，包括从 Orca 启动 Grok | 仅用官方插件和官方角色，模型规则仍是 `~/.cursor/rules/pstack-models.mdc` |
| 在五个宿主中启动移植版 | 使用同一私有版本及本方配置。Claude 命令与角色加插件前缀，其他宿主保留各自入口 |
| 在同一个项目内切换宿主 | 每次重新检查此次会话实际选中的来源。遇到同名歧义或文件缺失，停用受影响的移植入口，不改用户的同名文件 |
| 在移植版中读写预算、触发 Arena 或恢复任务 | 只认本方配置。不得自动搜索旧目录、调用 Grok 或携带对侧历史。只能恢复到相容的宿主和版本 |
| 单独更新或卸载一端 | 对侧的配置摘要、角色、命令和实际来源不变。移植版退出时保留用户模型配置 |

## 1. 五个宿主怎么接

下表路径以宿主实际配置根为准。这里使用 Windows 默认布局。测试把当前仓库生成的技能入口指向同一份临时运行包。角色也用本仓生成物。

| 宿主与版本 | 建议入口 | 实测和限制 |
|---|---|---|
| Codex CLI 0.177.3 | `$CODEX_HOME/skills` 和 `$CODEX_HOME/agents/*.toml` | app-server 的 skills/list 返回 61 个本地入口。debug prompt-input 中出现两个角色，未出现 Cursor 测试规则。Windows 仍能读到用户真实的 .agents 目录，必须处理旧入口。 |
| Claude Code 2.1.346 | 在默认发现目录外建立插件，启动时传 `--plugin-dir <目录>` | 只发初始化控制请求。返回 61 个带插件名前缀的命令和两个角色。会话结束后 Grok 导入 0 个。用户级市场安装会让 Grok 导入全部 61 个。 |
| Antigravity CLI 1.5.30 | `~/.gemini/antigravity-cli/skills` | ACP (Agent Client Protocol，智能体客户端协议) 的 session/new 返回 available_commands_update，命中 61 个带测试来源标记的命令。首次测试未注册角色。现在由 `~/.gemini/config/agents` 注册。已迁移环境可用，首次启动可能迁移目录，详见下文。 |
| oh-my-pi 19.5.1 | `~/.omp/agent/skills` 和 `~/.omp/agent/agents/*.md` | 实际加载器读入 61 个技能，其中 56 个隐藏。render-system 显示 5 个。加载器读到两个角色。新版本已移除按名自动加载，尚未实跑子任务。 |
| ZCode 0.18.0，构建 a4b44451 | `~/.zcode/skills` 和 `~/.zcode/agents/*.md` | skills list 在 user/zcode 下列出 61 个。构建目录的 loadZCodeAgentProfiles 从临时副本解析两个角色，诊断列表为空。Orca 1.4.308 未登记 ZCode，不能据此承诺原生派单或选模。 |

五个宿主都能发现移植版。各宿主默认目录会影响同一宿主在 Orca 外的会话。如果还要求单独启动的 Codex 等也完全不见移植版，需要另做会话级注入验证。

**反向对照也通过。** 在临时 `~/.grok/skills` 和 `~/.cursor/skills` 各放一个带唯一名称的测试技能。Grok 发现两者。五宿主的受测接口均未返回这两个名称或以 `pstack:` 开头的官方条目。Codex 单独核对了技能路径，启用项中来自官方插件目录的有 0 个。见 [reverse 字段](verified.json)。这组对照只测技能发现。共享项目规则和主动读取文件另行处理。

## 2. 哪些机制会破坏隔离

### Claude 的安装方式决定 Grok 能否发现插件

在临时用户目录中使用同一份名为 isoprobe 的插件。两组均排除了三个独立技能的外部路径。Grok 为 2.0.15，官方 pstack 0.15.51，提交 bcb1b6a。移植版的上游提交为 a0ddd1a。

| 实验 | Claude 命令 / 角色 | Grok 导入移植技能 | 官方重名 | Grok 相关角色 | 原版规则 |
|---|---:|---:|---:|---:|---|
| 会话参数 --plugin-dir | 61 / 2 | 0 | 0 | 2 | 有 |
| 将相同插件装到临时 Claude 用户市场 | 61 / 2 | 61 | 57 | 4 | 有 |

第二组的 Grok 来源指向 `~/.claude/plugins/cache/isolab/isoprobe/0.1.0/skills/...`。插件已经使用独立名称，仍然出现冲突。Grok 本机指南 `~/.grok/docs/user-guide/09-plugins.md` 也说明它会读取 Claude 插件目录。后续禁止把移植版放进用户或项目的 .claude/plugins、.claude/skills、.claude/agents、.agents/skills 及其他 Grok 会扫描的位置。

**正式入口选 Orca 的 Settings → Agents → Claude Code → Arguments。** 给 Claude 单独追加一次 `--plugin-dir "<私有插件绝对路径>"`。该路径应指向含 `.claude-plugin/plugin.json` 的私有根。独立终端启动的 Claude 需显式带同一参数才能使用。移植版调用示例为 `/pstack-orca:poteto-mode`。不要在用户市场安装，也不要在用户设置中覆盖插件搜索路径。

[Orca 启动链路](orca-launch.md)确认了 Chat 和终端的参数传递。[集成复测](claude-sdk.mjs)使用本机发行包的解析函数、Claude Agent SDK 0.3.330 和真实 Claude 进程。新进程初始化返回 61 个命令及两个带前缀角色。调试日志显示 Orca 内置可视化技能仍加载。[结果](sdk-observed.json)中的恢复只检查参数生成。旧休眠终端使用保存的启动参数，接管已启动终端时也不能追加参数。必须另开新进程并核对来源，不能假定旧会话自动迁移。

Orca Chat 不允许两次用户级 `--plugin-dir`。若原有参数已占用，保持原值。只在可保留并验证原有目录时，改用 Claude 专用进程变量 [CLAUDE_CODE_PLUGIN_DIRS](claude-entry.md)。Claude 用户设置会覆盖进程变量。同一参数无法安全合并时，停用此次移植入口。[Grok 按插件名禁用](grok-filter.md)也经验证，但依赖修改 Grok 配置，仅作为已采用 Claude 用户市场的兼容方案。

### Windows 的 Codex 会看见真实共享目录

**迁移前对照。** 即使同时设置临时 HOME、USERPROFILE 和 CODEX_HOME，skills/list 仍列出了真实用户目录的 61 个旧入口和 61 个临时原生入口。两个 poteto-mode 都出现在列表中。不能用目录优先级推断最终调用来源。

实验只在临时 CODEX_HOME/config.toml 中给旧版 marker (归属标记) 对应的完整 SKILL.md 路径设置 `[[skills.config]]` 和 `enabled = false`。复查旧入口启用数 61 → 0，原生入口仍为 61。这只对 Codex 生效。正式迁移应核对旧入口来源，逐项备份后移除确认属于旧版的入口。不要按名称批量删除。旧标记与 Tauri-EPO 版本相同，单凭标记不足以认领目录。

### Antigravity 首次启动会迁移目录

在空白用户目录先放入 61 个入口，再启动 AGY 1.5.30。回读发现 antigravity-cli/skills 已变成指向 config/skills 的符号链接，61 个实际目录全部移到后者。在有 .gemini/config/.migrated 和一个已有测试技能的对照环境中，分别给两个目录放 61 个入口，分两次独立启动。两次均发现 61 个移植技能和已有技能，CLI 目录实验中没有发生迁移。本机真实环境已有迁移标记。这里只验证 CLI，未测试桌面 App。

安装前先识别迁移状态，安装后回读真实路径和所有权。同一物理目录只写一次。未经迁移的环境先让宿主完成初始化，再部署 CLI 入口。卸载时不得递归删除链接目标或其他用户技能。该文件系统对照是单独实验，复现脚本只检查命令发现。

### 三个独立技能仍需单独处理

本机的 tdd、teach、unslop 分别在 .agents/skills 与 .claude/skills 下各有一份 junction (目录联接)。临时实验分别为同一个独立技能创建两处联接。Grok 默认启动时的结果如下。

| 加载条件 | 官方技能 | 重名 | 相关角色 | 原版规则 |
|---|---:|---:|---:|---|
| 仅五个私有入口 | 60 | 0 | 2 | 有 |
| 再加三个独立技能 | 60 | 3 | 2 | 有 |
| 在临时 Grok 中按路径忽略六个联接 | 60 | 0 | 2 | 有 |
| 撤销忽略 | 60 | 3 | 2 | 有 |

只要求 pstack-orca 不干扰 Grok 时，插件可以完全不改 Grok 配置。若还要求原版零重名，建议由用户单独选择是否在 Grok 过滤这 6 条路径。过滤后 Grok 不再自动发现这些外部版本，其他宿主仍能用。应保留既有 ignore 项，避免按名称禁用官方同名技能。以下仅为配置示例，未写入真实环境。

```toml
[skills]
ignore = [
  "~/.agents/skills/tdd", "~/.agents/skills/teach", "~/.agents/skills/unslop",
  "~/.claude/skills/tdd", "~/.claude/skills/teach", "~/.claude/skills/unslop"
]
```

### 不能只数技能名

[独立复核](audit.md)后，把项目同名反例并入 [复现脚本](probe.mjs) 的 `--shadow` 选项。观察值见 [projectCollision](verified.json)。

| 在项目里放同名 poteto-mode | 实测 | 处理 |
|---|---|---|
| Antigravity CLI | 仍显示 61 个名字，其中 60 个来自私有目录，1 个来自项目 | 校验来源标记，不能按命令总数放行 |
| Codex | 同时启用项目和私有两个来源 | 检查完整路径、角色名及内容摘要 |
| ZCode | 同时列出用户、项目原生和项目共享三个来源 | 列表不能证明最终选择。无法确定时阻止按名调用 |
| OMP | 私有入口完整时选私有，移除一个后改选项目 | 不能依赖按名自动加载。角色先读经校验的绝对路径 |

共享项目中的 `AGENTS.md`、规则、钩子和会话记录仍可能影响双方。不得把移植版的默认提示、模型路径或自动启动命令写到共享项目入口。需要干净的原版对照时，使用同一提交的独立工作目录，核对项目自己的技能和规则。

## 3. 模型配置与跨宿主委派

发现层独立只能防止误选入口。同一 Windows 账户下的进程仍可能主动打开另一侧文件。若要求操作系统强制禁止互读互写，应为测试环境分配独立账户或虚拟机，另配访问控制。重定向 HOME 不能提供这种保证。

1. **按实际宿主选择来源。** 在 Orca 中选择 Grok 仍使用官方插件。移植版默认不把 Grok 选为 worker (执行子任务的智能体) 或 Arena 参赛者。确认跨端测试时单独启动原版，传递任务和结果，不传移植版上下文。不得把某一侧的会话记录直接恢复到另一侧。
2. **原版沿用官方配置。** 保留 `~/.cursor/rules/pstack-models.mdc`。移植版将配置放在私有包外层的 `config/pstack-models.md`，五宿主共享移植版角色映射。执行时只解析本方路径。文件缺失时进入本方初始设置，完成前阻止依赖模型映射的派单。不要搜索另一端的配置作为后备。
3. **消除两套相互矛盾的指令。** 当前 tree/skills/setup-pstack/SKILL.md 仍直接要求写 Cursor 规则，adapter/orca.md 要求改写目标。应由编译器处理 setup-pstack、poteto-mode、arena、swarm、帮助和角色提示中的可执行读写指令。建议由安装包提供限定目标的读写命令，禁止传入任意目标，写入前检查链接、路径和版本，原子替换。保留上游快照，禁止手改 tree。
4. **限制内部路由。** 技能之间按私有包中经校验的相对路径解析。Claude 角色使用插件限定名，其他宿主使用本宿主注册名。在 Orca 里产出文件或评审结果的委派按 worker 规则执行。明确传入宿主、版本、角色、配置来源和技能绝对路径。不能从全局同名技能继续执行。
5. **不要在共用项目里制造第二条入口。** 项目级 .agents、.claude、.cursor、.grok 和共享 AGENTS.md 都可能影响多个宿主。受信任的项目根、子目录和项目自带规则需要单独检查。

### 从源文件到实际写入

**本机文件核对**　`~/.cursor/rules/pstack-models.mdc` 与旧版 `~/.pstack-orca/pstack-models.md` 同时存在。两者都是普通文件，内容摘要不同。按文本搜索未见对方的配置路径。这个结果排除了两者当前共用同一份内容的猜测。仍可能因选错技能或角色而读到另一份文件。当前证据无法证明过去某次任务实际读错或写错。

建议私有根沿用本仓的 `~/.parkth1026-pstack-orca`。将 `releases/<版本与摘要>/`、长期配置 `config/pstack-models.md` 和按宿主记录的入口清单分开。原有 `~/.pstack-orca/pstack-models.md` 保留。迁移脚本不导入此文件。核对角色、模型和已有用户修改后导入本方配置。原版规则不可作为导入默认值。版本目录不得覆盖配置。

[改造前扫描](model-observed.json)发现 4 个技能共 7 行涉及原版模型文件。另有角色回退搜索 Cursor、默认向 Grok 派单等问题。[编译规则](../../../adapter/isolation.mjs)和[适配表](../../../adapter/orca.md)已替换相应指令。涉及跨宿主读取的上游行发生变更时，生成器会停止并提示复核。

[首轮模拟](model-probe.mjs)通过 9 个拒绝用例。后续直接测试了 [实际运行脚本](../../../runtime/models.mjs)。[复测记录](deployment-models.json)包含不同预算的双向文件摘要对照、四次实际 Orca 模型清单校验以及三次拒绝。真实委派尚未执行。

派单取本方允许宿主、执行端已安装宿主和模型支持范围的交集。主任务、评审、Arena、重试、自动选择与继承父角色都走同一检查。先解析实际目标，再判断是否允许。本机 `orca agent installed --json` 与五宿主的交集为 Claude、Codex、Antigravity 和 OMP。`orca agent models --agent zcode --json` 返回 `capability_unsupported`。ZCode 可作为本地入口。执行端需要委派时显式选受支持的宿主，没有可用目标则停止。禁止改走 Grok。

## 4. 切换顺序和剩余验收

[初次安装预演](catalog-observed.json)发现 `parking-agents-manual` 提交 `45631ca` 会接管 60 个旧入口。该仓后续在提交 `da6cf93` 移除了 pstack。[再次预演](deployment-catalog.json)使用干净导出快照和当前工作区，分别组合 agents、claude 和 default、all。8 组均保留 61 个入口。回退到旧提交时必须重新检查。

1. 保存 Grok 的官方插件版本、技能、角色、规则路径及摘要。单列第三方重名。记录旧技能、角色、模型文件及启动参数的真实路径、归属和用户修改。冻结已认领的旧发布者。
2. 确认其他安装器在实际部署版本和干净检出中都不再发布 pstack。先验证新版本和回滚备份，再移除可证明归属的旧共享入口。无法认领的目录保留并阻止相应切换。
3. 分宿主启用新入口。分别从空项目、共享项目、子目录新建会话。比对角色完整名、来源、摘要与实际模型。保留旧会话仍在使用的版本。旧会话只能在重新核验后恢复使用。
4. 演练双向更新和卸载。卸载时只撤销本次登记的文件或参数，保留用户修改。中断时按清单恢复上次版本。上游或宿主升级后重新生成预期清单，禁止把当前的 60、61 永久写成通过条件。

| 验收 | 当前结果 | 判据 |
|---|---|---|
| 五宿主加载、Grok 同时发现 | PASS，临时目录 | 五宿主各 61 个，Grok 官方 60 个，移植入口 0 个，官方角色 2 个，规则可见 |
| 真实用户环境 | 移植版隔离 PASS，严格零重名 FAIL | [本机加载回读](live-check.json)显示五端各 61 个。Grok 保留 60 个官方技能、2 个角色。3 个独立技能仍重名 |
| 模型配置双向隔离 | 运行时脚本 PASS，真实任务 NOT_RUN | 给两端不同预算。分别执行 setup-pstack，比较两侧文件哈希和写入日志。只允许本侧变化 |
| 子任务与模型选择 | NOT_RUN | 两边分别运行 poteto-mode，记录实际技能文件、子角色定义、模型与预算。覆盖新建、恢复和同时执行 |
| Orca 调用与其他配置 | Claude 新进程初始化 PASS，实际会话 NOT_RUN | 五宿主保留正常登录、项目规则、MCP 和其他技能。重点验证 Claude 会话参数传递 |
| 升级、卸载、回滚 | 临时安装 PASS，双向实机 NOT_RUN | 分别升级或卸载一端，对端文件哈希、角色和命令保持不变。复跑共享目录扫描 |

**现有安装器已改用私有布局。** [旧版迁移](../../../scripts/migrate-legacy.mjs)默认只核对。一般安装命令遇到共享入口会停止。[安装说明](../../../README.md)列出命令与回滚条件。WSL、远程执行端和 Antigravity 桌面版未验证。

## 5. 如何复查

在当前仓库根目录运行。Windows、Node.js、五个 CLI 和本机已安装的 Grok 官方插件是前提。脚本依赖当前工作区生成器和安装器，使用临时目录，结束后清理。它读取真实 Grok 插件登记与上游文件，构造测试配置，不复制账户凭据。Codex 仍可能列出真实用户的技能路径。输出只保留计数、测试标记和角色名。命令启动真实 CLI，不发送用户任务。Claude 市场反例只在临时配置中安装本地测试包。

```powershell
$env:PROBE_OMP_SRC = "$HOME/.bun/install/global/node_modules/@oh-my-pi/pi-coding-agent/src"
# 取本机 zcode.cmd 内 apps/zcode-cli 之前的构建根目录
$env:PROBE_ZCODE_BUILD = '<本机 ZCode 构建根目录>'
$d = 'docs/research/2026-12-13-five-host-isolation'
node "$d/probe.mjs" --claude-marketplace --shadow
node "$d/claude-probe.mjs"
node "$d/claude-sdk.mjs"
node "$d/filter-probe.mjs"
node "$d/model-probe.mjs"
node "$d/deployment-models.mjs"
node "$d/catalog-probe.mjs"
```

不设两个可选变量时会跳过 OMP 源码加载和 ZCode 角色解析。去掉 --claude-marketplace 可以跳过反例。Codex 二进制不在默认 npm 路径时使用 PROBE_CODEX_EXE 指向实际 codex.exe。当前结果见 [deployment.json](deployment.json) 和 [Claude 对照](deployment-claude.json)。手工布局结果见 [verified.json](verified.json)。主探针退出码 0 仅表示探测完成。Claude SDK 脚本绑定已核验的 Orca 发行包摘要，版本不符会停止。安装预演要求同级目录存在 parking-agents-manual，并通过 git archive 读取其 HEAD。

- Codex 通过 app-server skills/list 和 debug prompt-input 验证。[官方技能说明](https://developers.openai.com/codex/skills/)与[子角色文档](https://developers.openai.com/codex/subagents/)供版本复核。私有技能目录以本机版本回读为准。
- Claude 使用 stream-json 初始化控制请求，核对 commands 和 agents。参考[插件文档](https://code.claude.com/docs/en/plugins/overview)和本机 grok 指南第 8、9 章。
- Antigravity 通过 ACP 命令更新事件核对技能。参考[官方 CLI 技能目录](https://antigravity.google/docs/skills/)。
- OMP 通过本机包 src/extensibility/skills.ts 的 loadSkills 与 src/task/discovery.ts 的 discoverAgents 读取。另见[上游技能文档](https://github.com/can1357/oh-my-pi/blob/main/docs/skills.md)。
- ZCode 通过 skills list 和构建产物 loadZCodeAgentProfiles 验证。源码位置为 apps/zcode-cli/packages/adapters/src/skills/roots.ts 第 109–119 行和 bootstrap/src/subagents.ts 第 49–66 行。
