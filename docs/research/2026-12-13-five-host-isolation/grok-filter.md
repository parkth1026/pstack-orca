# Grok 2.0.15 如何排除单个 Claude 插件

**兼容方案（2026-12-13）**　[正式方案](README.md)不依赖这项设置。　如果允许修改 Grok 用户配置，Claude 可在用户级持久安装独立命名的 `pstack-orca`。在 Grok 用户配置 `~/.grok/config.toml` 的已有数组中追加插件名。下面只展示新增项。

```toml
[plugins]
disabled = ["pstack-orca"]
```

Claude 不带 `--plugin-dir` 启动后，初始化响应包含 61 个带前缀的命令和 2 个角色。Grok 仍在插件清单列出该插件，标记为 `enabled: false`。实际加载的技能和角色均为 0。其他 Claude 插件及 Grok 官方 pstack 保留。适用于沿用同一 Claude 用户配置且允许加载用户插件的 worker（执行器）。本次未运行 Orca worker，尚不能确认 Orca 的启动选项及实际委派。

## 实测结果

Windows，Grok 2.0.15（f5c6f2a85b5a，public 1.0.106），官方 pstack 提交 bcb1b6a。临时本地市场 `isolab` 包含仓库的 `tree/skills`、`tree/agents` 和独立对照插件 `keep`。每行数字为 Grok 加载的技能数 / 角色数。按 `inspect --json` 的 `skills` 和 `agents` 中的 `source.plugin_name` 分组。禁用后插件清单仍有 `provides` 计数，不能用它判断加载成功。

| 条件 | pstack-orca | keep | 官方 pstack |
|---|---:|---:|---:|
| Claude 用户安装，Grok 无过滤 | 61 / 2 | 1 / 1 | 60 / 2 |
| Grok 用户按名称禁用 | 0 / 0 | 1 / 1 | 60 / 2 |
| 仅受信任项目的 Grok 配置按名称禁用 | 0 / 0 | 1 / 1 | 60 / 2 |
| 用户禁用，项目显式启用同名插件或禁用另一插件 | 0 / 0 | 1 / 1 | 60 / 2 |
| 模拟 Claude 缓存从 0.1.0 迁移至 0.2.0，无过滤 | 61 / 2 | 1 / 1 | 60 / 2 |
| 迁移后用户按名称禁用 | 0 / 0 | 1 / 1 | 60 / 2 |
| 仅 Claude 项目安装，Grok 未信任 / 已信任 / 项目显式启用 | 0 / 0 | 1 / 1 | 60 / 2 |

所有 0 / 0 行中，官方技能的 `collidesWith` 非空数为 0。实验没有模拟真实用户的其他同名技能。迁移仅在临时目录新增版本并改写 Claude 安装登记，断言 Grok 识别新路径。未运行真实升级。Claude 项目安装与 Grok 项目配置是两个独立变量。前者没有覆盖其他项目，不适合全局入口。

## 反例与限制

1. 在 `plugins.disabled` 中使用 `pstack-orca@isolab`、插件绝对目录或 `pstack-*`，仍加载 61 / 2。本机指南 `~/.grok/docs/user-guide/09-plugins.md` 也描述了 Grok 完整 ID。此版本的导入插件在 JSON 中没有该字段。未验证按来源区分两个同名插件。
2. `grok plugin disable pstack-orca` 报错 `Plugin "pstack-orca" not found`。本次生效的是 TOML 配置。
3. `skills.ignore` 指定插件绝对目录或其 `skills/poteto-mode` 目录，仍加载 61 / 2。将 `compat.claude.skills` 和 `compat.claude.agents` 同时设为 false 也仍加载 61 / 2。将 `subagents.toggle."pstack-orca:poteto-agent"` 设为 false，角色仍在清单中。未测试调用权限。
4. 名称过滤会匹配同名插件。安装前检查同名来源，保留已有启禁用项。先配置 Grok，再安装 Claude 插件。对比安装前后的其他来源、角色和重名数。卸载时先移除 Claude 插件，确认来源消失后只撤销本次新增项。若无法保证唯一名称，或不允许修改 Grok 配置，沿用[会话级入口](README.md)。已有共享目录中的散装技能和角色需独立检查。

## 复现

从仓库根目录执行 [filter-probe.mjs](filter-probe.mjs)。需要 Node.js 24、本机两个 CLI 和已安装的 Grok 官方 pstack。探针读取官方插件登记和文件。它为两个 CLI 建立临时用户目录和项目，只信任该临时项目。Claude 仅执行本地插件管理及初始化控制请求。未发送模型任务。最后清理临时目录。

```powershell
node docs/research/2026-12-13-five-host-isolation/filter-probe.mjs
```

**PASS**　脚本退出码 0。每行依次打印实验名、移植版 / 对照 / 官方三组计数、项目是否受信任、移植版是否启用。
