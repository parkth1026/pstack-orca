# 五个宿主的安装后发现测试

2026-12-13 · Windows · [迁移 #5](https://github.com/parkth1026/pstack-orca/issues/5#issuecomment-7662463474) · [配置 #7](https://github.com/parkth1026/pstack-orca/issues/7#issuecomment-7662468394) · [上游 #6](https://github.com/parkth1026/pstack-orca/issues/6#issuecomment-7662469472)

## 本机切换与回读

[原生角色实机验收](native-roles.md)补充了四个宿主的直接调用、角色身份、样本结果和首次失败记录。下文的发现测试只核对入口。后续的 [Antigravity 补测](antigravity-roles.md)记录了第五端新增的两个角色。

[Issue #5 切换回执](https://github.com/parkth1026/pstack-orca/issues/5#issuecomment-7662583253)

本机已完成切换。Grok 的 60 个官方技能和 2 个官方角色仍在，移植版入口为 0。重名由 60 个降至 3 个，均来自独立技能。原版模型规则与旧模型文件未改。

1. 本机迁移前按旧提交重建了安装结果。确认 122 个入口、8 个角色及其清单一致后，将它们移到 `~/.parkth1026-pstack-legacy-9b74317/`。旧包保留在 `~/.pstack-orca`。迁移回执为备份目录内的 `receipt.json`。
2. 本地开发插件 `local.parkth1026-pstack-orca` 获准以 `trusted-worker` 运行。Orca 报告 `running`。通过实际插件的 status 处理函数读回五端各 61 个。开发目录以后发生代码变更时，Orca 可自动重新加载。
3. 在 Orca 本地 Windows 的 Claude 参数中追加一项 `--plugin-dir`，指向私有插件目录。关闭设置后再打开，核对原参数不变，私有目录只出现一次。旧终端不会自动获得新参数。
4. [本机探针](live-check.mjs)使用真实用户目录和空项目。[加载回读](live-check.json)对五个宿主各发现 61 个。Codex 没有额外的同名启用项。Claude 使用已保存的私有目录值单独初始化。OMP 使用原生加载器和 `render-system --print`。ZCode 角色由本机构建的加载函数解析。另在本仓核验了 10 个技能入口和 8 个角色的运行时检查。
5. 切换前后对照 654 项记录，包含官方插件文件、登记、两份模型文件、Grok 与 Claude 配置状态以及 6 个独立技能目录联接和技能文件。没有差异。Grok 严格零重名检查仍返回 1。它仍看见独立的 tdd、teach 和 unslop。没有更改 Grok 忽略规则。
6. 切换时私有模型配置为空。随后已按用户确认的中预算写入 9 个角色，并完成[三模型 Arena 实机验收](arena-e2e.md)。旧版模型文件保留原样。

## 临时安装对照

[安装后实测](deployment.json) 中，五个宿主均发现 61 个技能。Grok 保留官方 pstack 的 60 个技能和 2 个角色。它没有导入私有插件，也没有报告同名冲突。

| 宿主 | 原样安装回读 | 独立核对 |
|---|---|---|
| Claude Code | 用 `--plugin-dir` 加载 61 个技能和 2 个角色 | 61 个描述标记全部命中。移除参数和环境变量后，私有技能与角色均为 0 |
| Codex | 61 条原生路径，2 个角色 | 另列出临时目录外的 61 条旧路径。临时禁用后旧路径启用数为 0。原生路径前后均为 61，两个角色标记均命中 |
| Antigravity CLI | 61 个命令名 | 61 个描述标记全部命中。未安装自定义角色 |
| OMP | 加载器按原生路径发现 61 个技能，其中 56 个隐藏 | 2 个角色均未自动加载技能 |
| ZCode | 61 个来源为 `user/zcode` 的技能 | 加载器读出两个角色，诊断列表为空 |

**OMP 默认命令退出失败。** `omp render-system` 输出 5 个可见技能，随后报告 `event loop drained`，退出码为 1。空用户目录和空项目对照也出现同样错误。`omp render-system --print` 输出相同的 5 个技能，退出码为 0。探针分别记录三组退出码。探针本身退出码为 0 只代表采集完成。

[Claude 13 组启动对照](deployment-claude.json) 均保留普通用户技能。Grok 每组均有 60 个官方技能、0 个冲突和 0 个移植技能。仅授予目录权限无法加载插件。`--add-dir` 对照只发现 60 个无前缀命令，缺少 `typescript-best-practices`。[Orca SDK 结果](deployment-sdk.json) 显示新建与恢复参数均保留插件目录。空会话初始化读出 61 个私有技能、两个角色和内置插件技能。

## 模型、迁移与回滚

本轮版本为 `11832efb9ce2`。四份数据均记录了完整版本摘要。模型测试在临时用户目录写入不同预算，使用真实 Orca 已安装宿主与模型清单。没有调用推理服务。

- [模型实测](deployment-models.json)中，Codex 默认目标解析为 gpt-6.3-astra。显式 Codex、OMP 和 ZCode 本地入口转向 Codex 的配置也通过了清单核验。Grok、Cursor 和未登记的 ZCode 目标均被拒绝。变更任一侧模型文件后，另一侧摘要不变。卸载后配置仍在，旧脚本拒绝执行。
- [迁移测试](../../../test/migration.test.mjs)重建了 `9b74317` 的旧版五宿主安装。它验证了修改过的旧文件会阻止切换，独立技能和两侧配置保持原样，切换后可以恢复旧入口。切换前只读预检通过 122 个旧技能入口和 8 个角色的逐文件比对。切换后的实际结果见上文。
- [旧发布者复查](deployment-catalog.json)显示 `parking-agents-manual` 的 `da6cf93` 已退役旧 pstack。导出快照和当前工作区的 8 组预演都不接管这 61 个名称。
- [入口校验](../../../runtime/check.mjs)检查登记、版本摘要、入口文件和当前目录至项目根的同名项。由宿主执行入口指令。若宿主在此之前已经选中项目技能，移植版无权拦截该次调用。检查脚本也不能独立认证调用进程的身份。

## 仍会发生的冲突

- 独立安装 `tdd`、`teach` 和 `unslop` 后，Grok 报告 3 个冲突。临时忽略这些路径后降到 0，恢复后回到 3。
- 在临时 Claude 用户市场安装私有插件后，Grok 导入 61 个技能，产生 57 个冲突。临时禁用 Grok 的同名插件后，冲突降到 0。Claude 仍读到 61 个技能。
- 添加项目级同名 `poteto-mode` 后，Antigravity 仍列出 61 个名称，但只有 60 个带私有标记。Codex 同时启用项目路径和用户路径。ZCode 列出 3 个来源。OMP 首先命中用户路径，删除临时用户入口后命中项目路径。

## 证据范围

[五宿主探针](probe.mjs) 先创建空项目和临时用户目录。它为 Antigravity 创建空的 `.gemini/config/.migrated`，模拟已迁移的 CLI。探针调用仓库的 `install({ home })`，然后检查五个实际安装目录和 Claude 插件清单。它还检查安装器是否在共享的 `.agents/skills` 或 `.claude/skills` 创建目录。

1. `deployed` 记录安装文件数。探针按 `tree/skills` 的目录名逐个查找 `SKILL.md`。`release` 记录本次安装器返回的版本目录。
2. `privateOnly` 记录 Grok 在加入三个独立技能前的发现结果。官方插件和对应登记信息来自本机。Cursor 规则与两个探测技能是临时样本。
3. `withIndependent`、`excluded`、`restored` 分别记录加入、忽略、恢复三个独立技能后的结果。探针只在临时用户目录创建链接和写入忽略规则。
4. `codex`、`claude`、`agy`、`zcode`、`ompDefault`、`ompPrint`、`ompLoader` 和 `zcodeLoader` 均读取原样安装的文件。Codex 按完整文件路径计数。若它列出临时目录外带安装标记的旧技能，探针只在临时配置禁用这些路径，并分别记录禁用前后的计数。Claude 按插件命名空间计数。Antigravity 按命令名计数。ZCode 按 `user/zcode` 来源计数。OMP 分开统计系统提示中可见的技能和加载器发现的文件。
5. `marked` 是第二次启动的来源验证。探针给临时安装的 Claude 和 Antigravity 技能描述、Codex 角色描述加唯一标记，再检查宿主是否读回标记。后续环境变量、项目同名和市场对照沿用这批标记。
6. [Claude 启动对照](claude-probe.mjs) 和 [Orca SDK 对照](claude-sdk.mjs) 各自从临时目录重新安装，保留原始描述。仅 `--add-dir` 及对应的目录权限对照使用额外的 `.claude` 副本。SDK 脚本捕获新建和恢复参数，只为新建空会话执行初始化。

## 复测

按[环境说明](README.md#5-如何复查)设置 `PROBE_OMP_SRC` 和 `PROBE_ZCODE_BUILD`。在仓库根运行以下命令。

```powershell
$d = 'docs/research/2026-12-13-five-host-isolation'
node "$d/probe.mjs" --claude-marketplace --shadow
node "$d/claude-probe.mjs"
node "$d/claude-sdk.mjs"
node "$d/deployment-models.mjs"
# 只在真实安装完成后执行，使用真实宿主和空项目
node "$d/live-check.mjs"
```

未设置两个可选变量时，脚本跳过对应源码加载测试。[首轮](observed.json)、[手工布局复测](verified.json)、[Claude 历史记录](claude-observed.txt) 和 [SDK 历史记录](sdk-observed.json) 保留原始结果。历史记录中的插件名、技能名和安装路径可能与本次不同。

上述探针不发送模型任务。真实委派见 [Arena 实机验收](arena-e2e.md)。Orca 界面新建与恢复、旧模型配置自动导入和桌面版 Antigravity 均未测试。
