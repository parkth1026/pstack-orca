[English](./README.md) | 简体中文

# pstack for Orca

[![CI](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml/badge.svg)](https://github.com/parkth1026/pstack-orca/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

![pstack for Orca 将 Lauren Tan（@poteto）的工作流带入 Orca，让多个 AI 编程助手协作编写、审查和测试代码。](./docs/assets/pstack-for-orca.png)

[Lauren Tan（@poteto）](https://github.com/poteto) 创建了 [pstack](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack)。本社区插件将 pstack 0.15.51 移植到 [Orca](https://github.com/stablyai/orca)。你可以让一个 Agent (代理) 编写代码，再让其他代理审查、测试或比较多个实现。

插件识别 [Orca 1.4.310 的全部 47 个代理 ID](./docs/orca-agents.md)。**5 个代理**使用原生技能和角色。**42 个代理**在 Orca 内通过 `pstack-orca` 入口读取同一份内容。两种方式共用 **61 个技能**（上游 60 个技能和 `cursor-team-kit` 的 `deslop`）及 **2 个角色定义**。许可与改编清单见 [NOTICE.md](./NOTICE.md)。

## 核心特性

- **复用默认模型**。工作代理和审查代理默认沿用 Orca **Settings → Agents** 或各自命令行工具中的模型和推理档位。
- **跨代理审查**。`peer-1` 和 `peer-2` 优先从 Codex、Claude Code 和 Antigravity CLI 中选取其他可用代理。缺少审查者时，插件会选择其他符合条件的代理。
- **跨厂商评审**。Arena 要求裁判使用厂商明确的模型，并核实裁判与主会话的模型来自不同厂商。
- **安装隔离**。插件校验版本和受管文件，保留用户自有技能，保留 Grok 和 Cursor 的官方插件。

---

## 快速开始（从 0 到 1）

### 1. 环境准备与设置默认模型

1. 安装 **Orca**（`>= 1.4.248`）与 **Node.js**（`>= 22`）。
2. 安装并登录你要使用的代理。查看[代理清单和入口](./docs/orca-agents.md)。
   - 若使用 Antigravity CLI，先运行一次 `agy agents` 完成目录初始化。
3. 在 Orca **Settings → Agents** 中设置代理支持的模型和推理档位。其他代理沿用自身的默认配置。
   - 后续所有透传席位都会直接沿用这里的设置。

### 2. 安装插件到 Orca

在终端运行以下命令直接从 GitHub 安装（无需 `git clone`）：

```bash
orca plugin install parkth1026/pstack-orca
```

由于插件使用本地 Node.js 工作进程（`trusted-worker`）写入技能存根，Orca 会先列出权限说明并以退出码 `3`（`approval_required`）暂停；复制终端给出的确认命令执行即可完成安装与激活：

```bash
orca plugin install parkth1026/pstack-orca --approve <fingerprint>
```

> 也可以在 Orca **Settings → Plugins** 中直接输入 `parkth1026/pstack-orca` 并点击批准安装。

### 3. 核对自动同步状态

插件激活时会检查原生配置目录，并向 Orca 查询已安装的代理。点击底部状态栏的 **`pstack`** 查看结果。

- Codex、Claude Code、Antigravity CLI、OMP 和 ZCode 应显示 `61/61 skills` 和 `2/2 native roles`。
- 其他 42 个代理应显示 `Orca portable entry (yes)`。复制对应的 `SKILL.md` 路径。代理需要能读取文件，并能运行 Node 和 Orca 命令。状态页只验证安装文件。
- 后续新装其他宿主 CLI 时，重启或重载插件会自动补装。
- 遇到用户自有的同名技能或角色时，安装器自动保留用户文件并跳过该项。

### 4. 初始化一次并开始任务

在项目中**新开一个 Orca 聊天**。所有代理共用一份配置。以下命令适用于 5 个原生入口。

| 宿主 | 获取帮助 | 首次配置 / 检查 | 启动工程任务 | 对抗式代码审查 |
| :--- | :--- | :--- | :--- | :--- |
| **Codex** | `$poteto-help` | `$setup-pstack` | `$poteto-mode <目标>` | `$interrogate` |
| **Claude Code** | `/poteto-help` | `/setup-pstack` | `/poteto-mode <目标>` | `/interrogate` |
| **Antigravity CLI** | `/poteto-help` | `/setup-pstack` | `/poteto-mode <目标>` | `/interrogate` |
| **OMP / ZCode** | `/poteto-help` | `/setup-pstack` | `/poteto-mode <目标>` | `/interrogate` |

**使用通用入口时**，把 `<path>` 换成状态页显示的文件路径，把 `copilot` 换成当前的[代理 ID](./docs/orca-agents.md)。分两次发送。先检查并确认配置，再开始任务。

```text
读取 "<path>" 中的 pstack-orca 入口。当前 Orca 代理 ID 是 copilot。运行 setup-pstack。
读取 "<path>" 中的 pstack-orca 入口。当前 Orca 代理 ID 是 copilot。用 poteto-mode 修复失败的重试测试并复测。
```

**使用 Codex 时**，可以直接输入以下任务。

```text
$poteto-mode 修复通知重试去重缺陷。按 (user, event) 保留首条通知，运行 node repro.mjs 验证前后结果。不提交。
```

跨宿主多方案竞赛（Arena）示例：

```text
$poteto-mode 使用 Arena 为重试去重函数生成两份实现：Codex 和 Claude 分别实现，Antigravity 上的 Gemini 按评分标准独立评审，主会话融合最佳部分并复测，报告派发编号。
```

---

## 模型路由与推理预算

`setup-pstack` 通过确定性程序 [runtime/models.mjs](./runtime/models.mjs) 管理私有配置 `~/.parkth1026-pstack-orca/config/pstack-models.md`（带两阶段 `--confirm` 校验与并发锁）。**不要手改该文件**——日常换模型请直接去 Orca **Settings → Agents** 修改；调整并发席位或单独钉死某个角色，通过 `/setup-pstack` 的 **Customize** 交互完成。

### 默认角色拓扑

| 角色 | 默认配置 | 运行时行为 |
| :--- | :--- | :--- |
| `feature, refactoring`、`bug-fix`、`perf-issue`、`hillclimb`、`judgment and prose`、`swarm workers` | `inherit-parent` | 跟随当前主会话宿主，透传使用 Orca **Settings → Agents** 默认配置（`model: null, effort: null`）。 |
| `interrogate reviewers` | 多个代理可用时采用 `peer-1, peer-2` | 优先选择 Codex、Claude 和 Antigravity 中的其他代理，再从其余可用代理中补齐。 |
| `arena runners` | 前两个符合条件的代理 | 每个代理在独立工作树中生成实现。仅有一个可用代理时，它会占用两个席位。 |
| `arena cross-judge pool` | 显式钉死模型（如 `antigravity gemini-4-neon high, claude claude-sonnet-5-5 high`） | 必须显式指定已知厂商的模型 ID（支持 OpenAI / Anthropic / Google / DeepSeek / Zhipu 等），在分派前静态核验跨厂商独立性。 |

### 推理预算档位（`small` / `medium` / `large`）

| 预算档位 | 裁判池与主线钉死席位上限 | 并行钉死席位上限 |
| :--- | :--- | :--- |
| `small` | `medium` | `low` |
| `medium`（默认） | `high` | `medium` |
| `large` | `xhigh` | `high` |

- **透传与预算边界**：由于 Orca CLI 规定 `--effort requires --model`，透传席位（不传 `--model`）直接沿用 Orca **Settings → Agents** 中的 Effort；切换预算仅缩放 `arena cross-judge pool` 与你显式钉死模型的自定义席位。
- **官方规则只读共享**：首次配置时会只读检查 `~/.cursor/rules/pstack-models.mdc` 和 `~/.claude/rules/pstack-models.md`，兼容项可通过 `@cursor` / `@claude` 引用复用，绝不改写官方文件。
- **安全边界**：禁用厂商模型过滤（`grok` / `cursor` / `xai`）对显式钉死的 `<agent> <model>` 条目与目录 `isDefault` 条目强制生效；透传席位的最终运行模型由 Orca **Settings → Agents** 或宿主 CLI 配置决定。

---

## 受支持宿主与运行模式

| 宿主 | 受管全局目录 | Orca 会话（`mode: orca`） | 独立终端（`*-native` / `catalog`） |
| :--- | :--- | :--- | :--- |
| **Claude Code** | `~/.claude/skills`、`~/.claude/agents` | 完整跨宿主 Orca 编排 | `claude-native`（沿用当前会话模型，免配置） |
| **Codex** | `$CODEX_HOME/skills`、`~/.codex/agents` | 完整跨宿主 Orca 编排 | `codex-native`（沿用当前会话模型，免配置） |
| **Antigravity CLI** | `~/.gemini/antigravity-cli/skills`、`~/.gemini/config/agents` | 完整跨宿主 Orca 编排 | `antigravity-native`（沿用当前会话模型，免配置） |
| **OMP（oh-my-pi）** | `~/.omp/agent/skills`、`~/.omp/agent/agents` | 完整跨宿主 Orca 编排（原生兼容无 `isDefault` 目录） | `catalog` 模式（依赖 Orca 模型目录） |
| **ZCode** | `~/.zcode/skills`、`~/.zcode/agents` | 可执行任务，使用默认模型 | `catalog` 模式 |
| **[其他 42 个代理](./docs/orca-agents.md)** | 每个目录共用一个 `pstack-orca/SKILL.md` | 按路径读取技能和角色，执行前校验文件 | 需在 Orca 内使用 |

本插件允许 Codex、Claude Code、Antigravity CLI、OMP、Copilot、Muse 和 Pi 指定模型。每次使用时都要通过模型目录校验。其余 40 个代理使用各自的默认模型，不能担任 Arena 裁判。

- 5 个原生入口默认只允许自动发现 `poteto-mode`、`interrogate` 和 `poteto-help`。其他技能手动调用。通用入口需要明确指定。
- Cursor 专属服务（Automations、Bugbot、Cloud Agents）已自动映射为 Orca 原生能力（`new-child` 子工作树、`gh` CLI、Orca 内置浏览器/终端）或以单行提示跳过。
- **与官方 pstack 无缝共享项目资产**：在全部宿主与运行模式（含独立 `claude-native`）下，项目级验证与工作流技能统一将完整文件写入 `<repo>/.agents/skills/`，并在 `<repo>/.claude/skills/<name>/SKILL.md` 写入普通文件格式的委派存根（无符号链接）。已有项目技能同时兼容检索 `.agents/skills/`、`.claude/skills/` 与 `.cursor/skills/`。决策账本与运行恢复文件沿用项目根目录 `decisions.tsv` 与 `.audit/`，在同一仓库切换 Orca 与官方 Grok / Cursor `pstack` 时直接互通。

---

## 更新、体检与卸载

- **更新插件**：运行 `orca plugin update parkth1026-pstack-orca`（或在 Orca **Settings → Plugins** 更新），更新后新开聊天生效。
- **状态核查**：点击状态栏 **`pstack`**，或在命令面板运行 **pstack: Show installed skills and native roles**。
- **卸载**：
  1. 在 Orca 命令面板运行 **pstack: Remove skills from my agents**（仅删除本插件写入的受管文件，保留 `~/.parkth1026-pstack-orca/config/pstack-models.md` 与用户自有技能）。
  2. 执行 `orca plugin uninstall parkth1026-pstack-orca` 移除插件本体。

---

## 开发与贡献

```bash
# 运行全量单元测试（Node >= 22）
node --test test/*.test.mjs

# 校验插件清单与发布条目
orca plugin validate . --json
orca plugin release-entry . --json

# 命令行预演安装与只读体检
node scripts/place.mjs install --detect-orca --dry-run
node scripts/doctor.mjs --home "$HOME"
```

### 从上游同步重建 `tree/`

请将上游 `cursor/plugins` 克隆在**本仓库目录之外**（避免超出 Orca `inspect` 的 2000 文件扫描上限），然后运行：

```bash
git clone -c core.autocrlf=false https://github.com/cursor/plugins ../cursor-plugins
node scripts/build-tree.mjs ../cursor-plugins          # 重新生成 tree/
node scripts/build-tree.mjs ../cursor-plugins --check  # 校验 tree/ 是否最新
```

不要手改 `tree/`，所有适配规则均在 `adapter/` 与 `scripts/build-tree.mjs` 中维护。

---

## 致谢与许可

- MIT 协议，详见 [LICENSE](./LICENSE)、[NOTICE.md](./NOTICE.md) 与 [CHANGELOG.md](./CHANGELOG.md)。
- 本移植版的问题请提交至 [parkth1026/pstack-orca/issues](https://github.com/parkth1026/pstack-orca/issues)，不要提交至上游 pstack。
