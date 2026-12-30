# 参考手册（v1）

## 配置文件

目录：`~/.config/pstack-orca/`（未显式指定 `--home` 且存在 `XDG_CONFIG_HOME` 时，使用 `$XDG_CONFIG_HOME/pstack-orca/`）。`XDG_CONFIG_HOME` 可以在 home 之外，也可以是 symlink；其中的 `pstack-orca` 目录或配置/状态文件是 symlink 时拒绝写入。需要写入的配置或状态文件不可写时，`sync` 与 `remove` 不改动任何技能文件。

配置与安装状态拆分为两个文件，让 AI 会话只读取轻量路由覆盖，不受大体积哈希清单干扰：

- `config.json`（轻量用户/AI 路由配置，不保存 `installed` 文件哈希）：

```json
{
  "version": 1,
  "routing": {}
}
```

- `install-state.json`（安装器专用元数据与逐文件 SHA-256 归属清单）：

```json
{
  "version": 1,
  "pluginVersion": "0.7.1",
  "installed": {}
}
```

旧版单体 `config.json`（同时包含 `routing` 与 `installed`）在迁移前可直接只读识别；在下次 `sync`、`remove`、`save-routing` 或激活自动同步时自动无损迁移——先原子写入 `install-state.json`，再精简 `config.json`。

`routing` 采用五项职责稀疏覆盖，仅保存用户改动过的项；删掉某键（或在面板点"恢复默认"）即恢复该项默认值：

```json
{
  "routing": {
    "code": { "agent": "codex", "model": "gpt-5.4", "effort": "high" },
    "judgment": { "agent": "claude" },
    "swarm": { "agent": "claude", "model": "opus", "effort": "high" },
    "reviewers": [
      { "agent": "codex" },
      [
        { "agent": "antigravity" },
        { "agent": "claude", "model": "opus", "effort": "high" }
      ]
    ],
    "judge": [
      { "agent": "antigravity" },
      { "agent": "codex" }
    ]
  }
}
```

- 单项职责（`code`、`judgment`、`swarm`）：单个席位 `{ "agent": "<cli>", "model"?: "<id>", "effort"?: "<level>" }` 或非空有序主备数组 `[primary, backup, ...]`（仅 1 项的数组会规范化为单对象）。设置 `effort` 时必须同时提供 `model`。启动失败或第 1 轮未改文件前的模型/额度不可用会自动顺延下一备用席位，全部不可用再回退 Orca 默认。
- `reviewers`：非空并行席位数组，每个席位可以是单个席位对象，或非空有序主备数组 `[primary, backup, ...]`（仅 1 项的席位数组规范化为单对象）。缺省时取其余已安装一等宿主（`claude`、`codex`、`antigravity`）。每个席位独立按序选取首个已安装、已配置（非 `agent_unconfigured`）且额度可用的候选启动 1 个 worker，遇到不可用或未改文件前的启动/配额失败顺延该席位下一备用（绝不同时启动同一席位的主备）；支持同 CLI 多模型，同时最多 4 个 worker 并发，超出排队。
- `judge`：有序非空席位数组。缺省时执行自动跨厂商校验。条目带 `model` 时先按 `resolvedModel || model` 判厂商，不带 `model` 时走两步目录检查；列表耗尽回退自动选择时同样不得落到同厂商默认。
- Agent ID 仅按小写短横线标识语法（`^[a-z0-9]+(?:-[a-z0-9]+)*$`）严格校验，不硬编码静态 CLI 白名单，以保持配置跨机器可移植并向前兼容自定义或新增的 Orca CLI。
- 旧版三字段配置（`worker`、`reviewers`、`judge`）在读取时按严格规则（fail-closed）自动转换；混合新旧键或非法类型返回 `invalid_config`。
- 手工改坏的 `routing` 按 `{}` 运行并在 `status` 中报告 `routingError`，`sync` 与 `remove` 保留原损坏字段不动，直到重新 `save-routing` 覆盖。
- `install-state.json` 中的 `installed.<host>.files`：逐文件绝对路径与 SHA-256 清单，用于未受管/已改动文件保护及共享目录引用计数移除。

手动会话与[项目 Bot](orca-bot-contract.md) 共用 `pstack-autopilot` 设置。`code` 作者直接写入，委派只读查证用 `judgment`。`judge` 负责 Arena 裁判，也按实际作者的模型厂商选择一名异厂商盲审员。Arena 和 Interrogate 使用 `reviewers` 全部席位。

激活时仅检查已安装宿主，同版本也会补齐新增的随包路径。仅存在文件冲突或符号链接时不会重复同步。

## CLI `save-routing`

- `node scripts/install.mjs save-routing --routing-file routing.json`
- `node scripts/install.mjs save-routing --reset`
- 旧参数 `--worker <current|cli> --reviewers <csv> --judge <auto|cli>` 仍兼容转换（禁止与 `--routing-file` 或 `--reset` 混用）。

## 速查（Quick Start）目录

速查分三个标签页，依次是 14 条场景示例、40 个普通技能和全部 24 条 `principle-*` 命令。每条示例在标题旁注明边界，只有会执行合并的那条用醒目颜色。搜索覆盖三个标签页，同时匹配中英文和每个条目的 `keywords` 别名，此时标签页显示实时命中数并可筛选结果。排序时，命令名或别名完全一致的在最前，其后依次是别名、标题（含边界）、说明和分组命中。一两个字母的缩写优先按整词匹配。仅安装 Codex 时默认用 `$`，其他情况用 `/`。切换前缀也会更新示例内部的技能命令。

空位直接在命令里填写，按示例和语言分别保存，关闭面板后清空。没填的空位保留 `<占位符>`，换行会变成空格。超过 1024 个字符的命令不会复制。

构建时按名称逐项比对合并后的 `tree/skills/*/SKILL.md`、[侧栏目录](../ui/catalog.mjs) 和可视化指南。指南包含 40 个普通技能（含 `/deslop`）、22 个手册和 24 条原则。示例和手册不计入技能总数。运行 `node scripts/build-tree.mjs <upstream> --check` 可校验两份产物。

## 插件接口

唯一侧栏 **pstack setup** 使用 7 个面板接口（`status`、`agent-models`、`sync`、`remove`、`save-routing`、`cleanup-legacy`、`open-guide`）。清单声明 `capabilities: []`，受信任工作进程仍以当前用户身份运行。

- 速查（Quick Start）以 `{ action: 'copy-command', command }` 调用 `open-guide`，通过系统剪贴板工具复制命令。成功返回 `copied: true`，失败时面板会显示并选中完整命令，按 Ctrl/⌘+C 即可复制。
- 以 `{ section, lang }` 调用 `open-guide` 可打开或复用标签页，默认区块为 `autonomy`。复用时返回 `reused: true`，若只能聚焦、未能定位到目标区块，则返回 `navigated: false`。
- 只读服务在 `127.0.0.1` 随机端口监听，精确匹配 Host 请求头，只接受 `/` 和 `/index.html` 的 `GET` 与 `HEAD`，返回 `Cache-Control: no-store`。同一份 `guide/index.html` 也可离线打开。用 `#autonomy?lang=zh`、`#autonomy?lang=en` 或 `#prompts` 指定语言或区块。11 章中英双语全文和 25 条填空复制模板均无需接口请求。

错误码为 `legacy_detected`、`invalid_hosts`、`not_installed`、`invalid_config`、`confirmation_required`、`io_error`。

## 文件保护规则

安装、更新与卸载全程使用 `lstatSync` 拒跟符号链接/junction，在 Windows/macOS 上执行大小写不敏感路径身份检查，跳过未受管文件并保留用户手动改动过的文件。
