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
  "pluginVersion": "0.7.2",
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

手动会话与[项目 Bot](orca-bot-contract.md) 共用 `pstack-autopilot` 设置与配套决策协议（`local-skills/pstack-autopilot/SKILL.md` 及 `decisions.md`，同步发布于 `tree/skills/pstack-autopilot/`）。`code` 作者直接写入，委派只读查证用 `judgment`。`judge` 负责 Arena 裁判，也按实际作者的模型厂商选择一名异厂商盲审员。Arena 和 Interrogate 使用 `reviewers` 全部席位。

## `pstack-autopilot` 决策工作流

`pstack-autopilot` 将 `poteto` 工程实践封装为非专业用户也可直接享用的高质决策体验，核心底线是**拒绝“开盲盒”**：

- **产品视角分诊与噪音过滤**：提问仅围绕产品方向、需求边界、交付形态、用户影响与工作习惯变化，不把底层实现细节甩给用户。可逆、范围内、零红线且把握 `>70%` 的默认项自主推进并留痕；仅把真正有争议（`<=70%`）、不可逆/外部写入或跨仓产品意图交给用户，且每次均附已知事实、明确推荐、各选项用户影响以及总和为 `100%` 的校准推荐百分比。
- **三级“拒绝开盲盒”决策输入**：Tier 1（简单/局部权衡）用结构化 `Needs you` 卡片或精炼选项加 `100%` 校准百分比；Tier 2（复杂/高影响技术或架构取舍）先深度调研并交付独立交互式 HTML 可视化对比报告；Tier 3（UI/视觉/交互决策）先产出高保真预览（生成效果图或贴近最终态的交互式 HTML 原型），让用户先看到结果再拍板。
- **Orca 原生双轨通道矩阵**：仅当 `ORCA_CHAT_SCRATCH_DIR` 已设置且可写时，将独立 HTML 报告/原型（`< 512 KB`、零外网请求；纯 PNG/WebP 效果图须包裹在无外部 CDN 脚本的极简 `<img src="...">` HTML 页面中）直接写入该目录，并通过裸文件名 `::orca-visual{file="<filename.html>" title="..."}` 零跳转内联渲染，同时在 `orca bot item set <n> --status needs-you --comment-file ... --file ... --ask ... --option ... --recommended <k>` 中挂载同一份报告或原图。若 `ORCA_CHAT_SCRATCH_DIR` 未设置或不可写，则完全跳过 `::orca-visual`，改用 `--file` 附件或可打开的仓外路径交付。唤醒会话通道中，`--file` 同时支持 Slack 与飞书/Lark，但 `--choice` 按钮（及 `--card-file`）仅支持 Slack 线程（飞书/Lark 使用 `--file` 搭配带权重的编号文本选项或原生 Item 卡片）。`orca bot post --to owner --text ...` 会发送外部私信，仅在主人明确开启/预先授权外部私信时可用（未授权时停留在当前 Orca 聊天与 Item 时间线内）；`orca artifacts share '<report.html>'` 仅在用户明确要求通过 Orca 发布时调用（绝不自动分享；仅要求“链接”“页面”或外链不构成通过 Orca 发布的授权，若用户指定其他托管方或平台则优先遵循用户指定的平台；遇到 `artifact_sharing_disabled` 或 `sharing_unavailable_on_host` 时未上传任何内容，禁止重试并改用其他方式交付文件）。
- **四层非阻塞自主决策审计链路**：（1）Bot 会话保持 `In progress`，用 `orca bot item comment <n> --text ...` 按统一四字段（所选默认项 / 实测依据 / 舍弃项 / 用户影响与回滚成本）实时记账（手动会话写入仓外决策日志）；（2）在下一个自然检查点（里程碑预览或合并前 `Needs you`）附带“自主决策总览表”供快速复核与推翻；（3）Bot 会话用不带 `--ask` 的 `orca bot item set <n> --status needs-you --comment ...`（或经主人授权的 `orca bot post --to owner --text ...`）发送无阻塞预览/摘要，手动会话则在当前聊天直接发送精炼的非阻塞内联预览/摘要；（4）由于 `ORCA_CHAT_SCRATCH_DIR` 仅在当前会话存续且 `orca bot item link <n> <ref>` 保存的是可变引用，长期决策报告与原型须落盘到稳定的仓外路径——Bot 会话通过 `orca bot item comment <n> --text ... --file ...` 附带不可变快照并通过 `orca bot item link <n> <ref>` 关联持久引用，手动会话维护仓外证据索引并在交接摘要中列出路径。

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
