# Orca 启动 Claude 插件的能力验证

## 问题
仅在 Orca 启动 Claude Code 时传入私有插件目录，能否覆盖终端、聊天、工作代理和恢复会话，同时保持其他宿主不变？

## 方法
2026-12-16，Windows。对照本机 Orca 1.4.311 的插件接口、同版本发布源码、模拟启动事件和临时目录中的 Claude 初始化。区分启动参数消费、启动事件触发、真实用户会话三类证据。只用无模型请求的验证，不加载开发插件到个人 Orca 实例。

## 结论

1. 终端原型通过 orca plugin validate 和 orca plugin test。官方 mountWorker 模拟了 8 种输入。测试仅给指定本地样本中的 Claude Opus、Sonnet 和 Haiku 添加参数。重复目录、远端样本、Grok、Codex、Antigravity 原样返回。验证器要求实际启用钩子时批准权限。该原型只识别固定命令样本，不能部署。
2. [终端启动源码](https://github.com/stablyai/orca/blob/v1.4.311/src/main/ipc/pty/spawn/spawn-agent-launch-plugin-hook.ts#L22-L48) 排除恢复、resumeOrigin 和 resumeProviderSession。已存参数是否保留需要单独验证。
3. [原生聊天](https://github.com/stablyai/orca/blob/v1.4.311/src/main/claude/structured/launch/claude-structured-launch-resolution.ts#L174-L190) 从 [Orca 设置](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/agent-session/installation/runtime-structured-agent-host.ts#L104-L111) 取参数。[内置插件](https://github.com/stablyai/orca/blob/v1.4.311/src/main/claude/structured/launch/claude-discovery-options.ts#L17-L51) 单独传入。插件接口 settings.set 只能写自己的设置。未找到可自动修改 Claude 保存参数的公开接口。
4. 编译并运行同版本参数解析与发现函数，向真实 Claude 2.1.346 发送 initialize。历史包 7a34aa1 在单独的临时目录生成，测试用户目录不含其注册信息。对照如下。内置插件位置使用无关测试插件。重复配置两个 --plugin-dir 时，[解析器](https://github.com/stablyai/orca/blob/v1.4.311/src/main/claude/structured/launch/claude-structured-launch-args.ts#L65-L80) 报 multipleValues。

| 输入 | 移植版命令 / 角色 | 对照插件 | Grok 官方技能 / 冲突 / 移植来源 |
| --- | --- | --- | --- |
| 空基线 | 0 / 0 | 未设置 | 60 / 0 / 0 |
| 直接给进程传入插件目录 | 61 / 2 | 未设置 | 60 / 0 / 0 |
| 聊天参数函数，无额外参数 | 0 / 0 | 保留 | 60 / 0 / 0 |
| 聊天参数函数，提供单个目录 | 61 / 2 | 保留 | 60 / 0 / 0 |
| 模拟上游合并目录列表，重复输入同一路径 | 61 / 2 | 保留 | 60 / 0 / 0 |
| 再启动独立进程 | 0 / 0 | 未设置 | 60 / 0 / 0 |

5. 各轮测试用户 settings.json 的解析内容不变。Grok 2.0.21 使用 inspect。历史包用于验证发现能力，不能证明当前版本的入口校验、实际委派、真实 Orca 自动传参或恢复。此前最小样例显示启动参数能重新加载已禁用的同名插件。遇到禁用、冲突或归属不明时不得强行加载。

## 消耗

未调用模型。未向运行中的 Orca 加载开发插件，未改真实 Claude 设置。批量下载源码中断后，对 10 份相关文件逐一从官方标签获取并核对 SHA-256。原型与本机回执位于 .audit/issue13-launch-20261216，属于本地过程记录。

## 处置

仅采用 Orca 范围的启动传参。单一终端钩子不能证明全面覆盖。需要上游提供覆盖结构化启动、命令发现、工作代理和恢复的目录传递能力或等效的公开接口。不得把手工预填参数的结果作为自动接入证据。不得重复添加参数，禁止自动修改 Claude 设置、切换配置目录或写入全局技能目录。参见[上游接口需求草稿](orca-upstream.md)。
