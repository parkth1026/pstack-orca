# Orca 上游需求草稿 · 仅供本地讨论

**建议标题**　Allow approved plugins to contribute Claude Code plugin directories to Orca sessions

## 现状与复现

Orca 1.4.311，Windows，Claude Code 2.1.346。目标是仅在 Orca 内使用 Claude 插件，保留用户原有配置和其他插件。

1. 使用包含一个可识别命令的本地 Claude 插件目录。在没有用户级注册的干净配置中启动 Claude，记录基线。
2. 向 Claude 进程传入单个 `--plugin-dir`。新会话能发现该命令。移除参数后独立进程回到基线。
3. 在 Orca 插件测试工具里给 `agent.launch.before` 注册处理器。模拟的新终端事件允许改写 command。[终端派发代码](https://github.com/stablyai/orca/blob/v1.4.311/src/main/ipc/pty/spawn/spawn-agent-launch-plugin-hook.ts#L26-L48) 对恢复和续接直接返回。
4. 核对 [Claude 发现参数](https://github.com/stablyai/orca/blob/v1.4.311/src/main/claude/structured/launch/claude-discovery-options.ts#L17-L51)。结构化聊天读取保存的参数及内置插件。重复设置同名参数时解析器返回 multipleValues。尚未证明第三方终端钩子能覆盖原生聊天或工作代理。

## 建议接口

已用 1.4.311 的 claudeDiscoveryOptions 和 claudeDiscoveryArgs 做离线实验。在两个函数之间，把候选目录与原有 plugins 数组合并，同一路径只保留一次。生成的参数传入真实 Claude 后，保留对照插件并加载 61 条移植命令、2 个角色。独立启动不新增命令。这只验证参数形态。当前公开接口没有提供此处的合并回调。

让用户批准的插件按宿主声明本地插件目录。由 Orca 在构建 Claude 参数时合并目录并去重。保留用户指定的插件、内置插件与用户禁用状态。对本地和远端分别判断路径可用性。支持能力查询和来源诊断。无需授予插件修改所有 Agent 设置的权限。

## 期望验收

- 终端、原生聊天及其命令列表、结构化工作代理分别能看到同一插件版本。覆盖恢复、续接和切换工作区。检查来源和实际命令。
- 无权限、禁用、同名冲突、路径不可用时跳过并解释。普通 Claude 可继续。禁用或移除贡献方后新启动的进程不再获得该目录。
- 无 Claude 用户配置写入。其他宿主和独立 CLI 不受影响。不得将本机私有路径传到不匹配的远端进程。

此为功能请求，未向上游提交。
