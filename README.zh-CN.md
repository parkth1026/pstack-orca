# parkth1026/pstack-orca · Verified Multi-Agent Engineering Edition

[English](./README.md) · 简体中文 · [Track 1 Eval V2 评测](docs/benchmark-track1-v2.zh-CN.md) · [上游署名](./NOTICE.md)

这款独立社区 Orca 插件将 Lauren Tan (@poteto) 的 [`cursor/plugins/pstack`](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack) 移植到 Claude Code、Codex 和 Antigravity CLI，上游固定为 v0.15.51。此移植版未经 Lauren Tan、Cursor 或 Orca 团队背书。

**Track 1 Eval V2** 只跑了一次（N=1，3 个任务）。盲审组采用未随插件打包的 Bot 侧 [`pstack-supervisor` 契约（`143a8ed7` 版）](https://github.com/parkth1026/pstack-orca/blob/143a8ed77e98d76363615b4bc451c5f7e27f1f0c/docs/orca-bot-contract.md)，由 Codex 编写、Claude 独立盲审。对照组是不带契约的原生单代理 Antigravity。两组都通过了 57/57 项正式验收。Claude 在交付前拦截了退错订单修订版的缺陷（BG6），修复后两组通过的生产缺陷探针为 **7/7 对 6/7**。两组分别用了 16 和 3 个工作代理，耗时约 60 和 18 分钟。两组的作者模型不同，属于混杂因素。本次没有测试单代理 pstack，也没有测试随插件打包的 `pstack-autopilot`。

| 维度 | 单代理 pstack | 极简 Orca 技能搬运版 | parkth1026/pstack-orca |
| --- | --- | --- | --- |
| 工作流 | 一个代理执行操作手册 | 分发技能或模板 | `pstack-autopilot` 配合跨厂商独立盲审 |
| 宿主 | 每次使用一个 | 因移植版而异 | `pstack setup` 统一管理三个宿主和五项职责 |
| 公开评测 | 无公开对比基准 | 本次未测 | [`pstack-supervisor` 契约 7/7，原生 Antigravity 对照 6/7](docs/benchmark-track1-v2.zh-CN.md) |

涉及高风险行为或配置变更时，建议独立评审。

**何时不必用重盲审？** 纯文案修改、一次性原型，或时间和词元预算紧张时，可以省去重盲审。

[![CI](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![MIT 许可](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

插件向三个直装宿主同步 64 个 Markdown 技能入口、配套脚本和 2 个原生角色（`poteto-agent`、`comment-sicko`）。跨 CLI 任务通过 `orca orchestration worker-start` 与 `--spec-file` 注入角色指令。不配置时（`routing: {}`）全部职责沿用 Orca **Settings > Agents** 默认值；需要时可按职责稀疏覆盖 `code`、`judgment`、`swarm`、`reviewers`、`judge` 的 CLI、模型与 effort，并可单项恢复默认。

## 安装

[Open in Orca](https://orca.dev/plugins/parkth1026.parkth1026-pstack-orca?catalog=community)

需要 **Orca 1.4.248+** 与 **Node.js 22+**。

```sh
orca plugin install parkth1026/pstack-orca
```

打开唯一的侧栏面板 **pstack setup**。装好任一 CLI 后默认显示 **速查**。首次安装、发现旧版文件或配置有误时，默认显示 **设置**。

1. **安装** 会检测本机 CLI（命令行工具）。选择 Codex、Antigravity 或 Claude Code 同步技能。
2. **Role Overrides（角色覆盖）** 可选配五个角色。可预览上游 `large`、`medium`、`small` 三档预设，也可为单角色和 `reviewers` 逐席位配置主备 Agent。设置优先保存在 `$XDG_CONFIG_HOME/pstack-orca/config.json`，未设置该变量时使用 `~/.config/pstack-orca/config.json`。
3. **速查（Quick Start）** 列出 14 条带边界说明的场景示例、40 个普通技能和 24 条可手动调用的工程原则。可切换分类，也可直接搜口语，例如“修bug”“慢”“换会话”。直接在命令里填空，Codex 选 `$`，Claude Code 和 Antigravity 选 `/`，再点 **复制** 或按回车。写入剪贴板失败时，面板会选中整条命令，按 Ctrl/⌘+C 即可复制。

手动运行 `/pstack-autopilot`（Codex 用 `$pstack-autopilot`），或让项目 Bot 使用[四行模板](docs/orca-bot-contract.md)。两者共用上述角色设置，把 `poteto` 工程纪律封装成面向普通用户的开箱即用体验：按产品视角过滤底层细节（可逆且把握 `>70%` 的默认项自主推进并四层留痕），以三级输入机制拒绝“开盲盒”（结构化卡片、交互式 HTML 对比报告或高保真 UI 预览，通过 `::orca-visual` 与 `Needs you --file` 双轨呈现），并默认由另一模型厂商独立盲审代码改动后停在已验证的本地分支。

点击 **完整指南**，在 Orca 中阅读总览和 10 章全文。每章都能切换中英文，还可查看四阶段自主工作路线、六个场景和三张流程图，检索目录，填写并复制 25 条提示词模板。把 [guide/index.html](guide/index.html) 单文件发给同事，双击即可离线使用。

也可以在仓库目录运行安装 CLI：

```sh
node scripts/install.mjs sync --hosts codex,antigravity
node scripts/install.mjs status
node scripts/install.mjs remove --hosts codex
```

检测到旧版 `~/.parkth1026-pstack-orca` 或 `~/.pstack-orca` 残留时，`sync` 返回 `legacy_detected` 并暂停写入。确认路径后执行 `node scripts/install.mjs cleanup-legacy --confirm`（或在面板点击清理）。

## 一等安装宿主

| 宿主 | 技能目录 | 原生角色目录 |
| --- | --- | --- |
| Codex | `~/.agents/skills/`（共享，另写 57 个 `agents/openai.yaml`） | `~/.codex/agents/*.toml` |
| Antigravity CLI | `~/.agents/skills/`（共享） | `~/.gemini/config/agents/*.md` |
| Claude Code | `~/.claude/skills/`（同机 Grok 可见） | `~/.claude/agents/*.md` |

其余已安装 Orca CLI 仍可作为 `routing` 中的透传目标。

## 权限与本机文件

`trusted-worker`（受信任工作进程）拥有当前用户账户的本机访问权限。`capabilities: []` 表示无需额外授权 Orca API。插件不发送遥测数据。

- 激活时，若随包新增文件、版本变化或已跟踪的内容发生变化，`main.mjs` 可自动同步此前安装过的宿主。自动和手动同步都会写入上表所列目录。路由配置保存在 `~/.config/pstack-orca/config.json`，安装文件哈希清单保存在 `~/.config/pstack-orca/install-state.json`；设置了 `XDG_CONFIG_HOME` 时改用 `$XDG_CONFIG_HOME/pstack-orca/` 下同名文件。
- 工作进程调用 `statusBar.update` 更新状态栏，通过 `orca` CLI 查询已安装的代理和模型、打开或复用指南标签页。复制命令会启动剪贴板子进程（PowerShell、`pbcopy`、`wl-copy` 或 `xclip`）。
- 打开离线指南时，只读服务在 `127.0.0.1` 上监听临时端口，校验 HTTP `Host` 请求头，仅接受 GET 和 HEAD 请求。
- 调用 `watch-pr` 时，脚本可能在 `poteto-mode/scripts/` 内运行 `bun install --frozen-lockfile`，联网下载依赖到 `node_modules/`，并通过 `gh` 查询 GitHub。

## 从 v0.7.1 升级

当前代码已移除 `pstack prompts`、快捷键 `Mod+Alt+P` 和四项授权（`workspace:read`、`agent:read`、`terminal:send`、`agent:launch`）。可在 **速查** 复制提示词。

可以直接升级。三个 `watch-pr` 测试在仓库中使用 `.spec.ts`，安装时沿用 v0.7.1 的 `.test.ts` 文件名。同步会保留文件归属记录，移除最后一个宿主时会删除未修改的副本，不会留下重复测试文件。

## 卸载

1. 在 **pstack setup** 中打开 **设置**，在 **安装** 下对每个已安装的宿主分别点击 **移除**。
2. 核对共享技能、用户修改的文件、可选的 Bun 依赖、`config.json` 和 `install-state.json`。Codex 与 Antigravity 共用的技能会保留到最后一个宿主移除。保留需要的设置和修改。
3. 执行 `orca plugin uninstall parkth1026.parkth1026-pstack-orca` 卸载 Orca 插件。外部目录仍可能保留文件。

## 试跑样例

从根目录运行离线[通知重试样例](./examples/notification-retry/)（需要 **Node.js 22+**）：

```sh
cd examples/notification-retry
node repro.mjs --compare
```

| 实现 | 测试输出 | 退出码 |
| --- | --- | --- |
| `current` | `FAIL  total=4  alice/order-7=[1,2]  others=true` | 1 |
| `overwrite` | `FAIL  total=3  alice/order-7=[2]  others=true` | 1 |
| `keepFirst` | `PASS  total=3  alice/order-7=[1]  others=true` | 0 |

## 参考文档

- [Orca 适配说明](./adapter/orca.md)
- [参考手册](./docs/reference.zh-CN.md)
- [ADR-0001](./docs/adr/0001-orca-agent-cli.md)
- [贡献指南](./CONTRIBUTING.md)
- [更新记录](./CHANGELOG.md)
