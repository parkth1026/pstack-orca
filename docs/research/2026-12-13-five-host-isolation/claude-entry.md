# Claude Code 可以从私有目录持续加载插件

2026-12-13，Windows。Claude Code 2.1.346，Grok 2.0.15，官方 pstack 提交 bcb1b6a。仅验证启动时的发现结果。

**这是环境变量备选方案。** [综合结论](README.md)优先用 [Orca 的 Claude 启动参数](orca-launch.md)。若启动参数已被用户插件占用，可在保留已有目录的前提下向 Claude 进程单独传入 `CLAUDE_CODE_PLUGIN_DIRS`。以下用户级 `~/.claude/settings.json` 片段仅说明对照实验。写入用户配置会影响独立启动的 Claude，也会覆盖同名进程变量。

```json
{
  "env": {
    "CLAUDE_CODE_PLUGIN_DIRS": "D:/Tools/other-plugin;D:/Tools/pstack-orca/claude"
  }
}
```

插件根含 `.claude-plugin/plugin.json`、`skills/` 和 `agents/`。将它放在 Grok 扫描范围外。[官方环境变量表](https://code.claude.com/docs/en/env-vars)说明 2.1.280 起支持该变量。Windows 用分号分隔路径。它按会话加载插件。持久性来自每次启动时读取配置。无需写入用户市场。[既有市场安装对照](README.md)中 Grok 会导入 61 个移植技能。

**同名变量不会自动合并。** 本版中 Claude 用户配置覆盖父进程传入的值。若用户配置已有这个键，单独向 Orca 添加进程变量可能无效。先确认实际生效的来源。保留原路径及顺序，去重后追加自己的路径，卸载时只撤回本次新增项。若限定仅在 Orca 中生效，遇到用户配置覆盖时应报告冲突。写进用户配置会影响独立启动的 Claude。

## 临时环境实测

用 A 表示既有插件，B 表示本仓生成的私有插件 isoprobe。B 的路径含空格。每行启动全新 Claude 进程。表中技能列按本仓 61 个目录名逐项匹配，角色列只计两个目标角色。

| 实验名 | 用户配置 | 进程环境或启动参数 | 技能 / 角色 | A 可见 |
|---|---|---|---:|---|
| chat-argv | 无 | B 参数 + 模拟内置插件参数 + A 环境 | 61 / 2 | 是 |
| chat-argv+settings | A | B 参数 + 模拟内置插件参数 | 61 / 2 | 是 |
| terminal-argv | 无 | B 参数 + A 环境 | 61 / 2 | 是 |
| settings | A;B | 无 | 61 / 2 | 是 |
| inherited | 无 | A;B | 61 / 2 | 是 |
| baseline | A | 无 | 0 / 0 | 是 |
| permissions | permissions.additionalDirectories | 无 | 0 / 0 | 未配置 |
| permissions+md | 同上 | CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1 | 0 / 0 | 未配置 |
| add-dir | 无 | --add-dir 指向含 .claude 的父目录 | 60 / 2 | 未配置 |
| settings-again | A;B | 无 | 61 / 2 | 是 |
| settings-keep+process-private | A | B | 0 / 0 | 是 |
| settings-private+process-keep | B | A | 61 / 2 | 否 |
| extraDirectories | 顶层 extraDirectories | 无 | 0 / 0 | 未配置 |

- B 的命令名为 `isoprobe:<技能目录名>`，角色为 `isoprobe:comment-sicko` 和 `isoprobe:poteto-agent`。A 的命令为 `other:keep-plugin`。所有组都保留普通用户技能 `keep-user`。
- 每组都用相同的父进程环境运行 Grok inspect。所有组均有官方技能 60 个，官方冲突 0 个，移植技能 0 个，角色为 `pstack:comment-sicko` 和 `pstack:poteto-agent`。Grok 仍能看见 `keep-user`。实验没有关闭 Claude 兼容扫描。
- [官方技能文档](https://code.claude.com/docs/en/skills)明确区分文件访问和技能发现。permissions.additionalDirectories 只授予文件访问。--add-dir 会加载技能及角色。本次 --add-dir 命中的是无插件前缀的名称。初始化缺少 [typescript-best-practices](../../../tree/skills/typescript-best-practices/SKILL.md)，该技能声明了 paths。未测试打开 TypeScript 文件后的结果。

## 复现和范围

从仓库根运行 `node docs/research/2026-12-13-five-host-isolation/claude-probe.mjs`。需要 PATH 中的 claude.exe 和本机已安装的 Grok 与原版 pstack。[脚本](claude-probe.mjs)仅复制官方插件和对应注册信息。它在临时目录设置 HOME、USERPROFILE、CLAUDE_CONFIG_DIR、GROK_HOME 和空项目。它只向 Claude 的 stream-json 发送 initialize 控制请求。每行 grok 数组依次记录官方数、官方冲突数、移植数、相关角色、普通用户技能是否保留。

[完整输出](claude-observed.txt)包含三组参数对照。PASS 仅指上述发现结果。未通过 Orca 实际启动或恢复会话。未验证模型调用、角色执行、其他权限策略或真实配置迁移。真实环境已有的共享入口仍需单独处理。
