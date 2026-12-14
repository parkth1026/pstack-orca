# pstack-orca

pstack-orca 把 [pstack 0.15.51](https://github.com/cursor/plugins/tree/a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e/pstack) 的 22 份原版流程带进 Orca。你可以在 Codex 提出任务，让 Claude Code 生成另一份方案，再由 Antigravity 独立评审。Orca 负责派发和收回结果。五个受支持宿主均使用各自的标准全局技能与角色目录。

当前版本为 **0.4.0**。60 个 pstack 技能全部使用官方名称且无插件前缀，另带 `deslop`。[0.3.2 跨宿主实测](docs/research/2026-12-14-orca-032/README.md)记录了 Codex 和 Claude 并行实现、Antigravity 独立评审及复测结果。[0.3.0 实测](docs/research/2026-12-14-orca-acceptance/README.md)保留了反向派发记录。[范围决定与历史对比](docs/research/2026-12-14-pstack-comparison/orca-scope.md)记录了不同宿主的能力边界。

## 第一次在 Orca 使用

1. 启动并登录要用的宿主。确认 `node --version` 可用。本次实测使用 Windows 和 Node.js 24。Codex 首次使用时按提示初始化 sandbox (沙箱)。Antigravity 先运行 `agy agents`，让它完成目录迁移。
2. 在 Orca 的 **Settings → Plugins** 中安装或加载这个仓库的开发目录，并按 Orca 提示批准插件运行权限（命令行安装使用 `orca plugin install <repo> --approve <fingerprint>`）。插件激活时会自动检测本机已就绪的宿主，并安装或更新技能与角色。也可以在本地仓库运行下列命令：

   ```powershell
   orca plugin validate . --json
   orca plugin dev load . --json
   ```

3. 点击状态栏的 **pstack**，核对每个需要的宿主显示 `installed yes`。后续新增安装宿主后，重启或重载插件会自动补装；若曾手动运行卸载命令，插件会保留卸载决定，直到再次运行 **pstack: Install or update skills for my agents**。遇到用户自有的同名技能或角色时，安装器会保留用户条目并仅跳过该项。
4. 回到项目，在 Orca 中新开聊天。首次派发前运行一次配置命令，核对各个角色的来源、模型和推理档位。完整的已有设置直接沿用。

| 宿主 | 获取帮助 | 检查或配置 | 开始任务 |
| --- | --- | --- | --- |
| Codex | `$poteto-help` | `$setup-pstack` | `$poteto-mode` |
| Claude Code | `/poteto-help` | `/setup-pstack` | `/poteto-mode` |
| Antigravity CLI | `/poteto-help` | `/setup-pstack` | `/poteto-mode` |
| OMP / ZCode | `/poteto-help` | `/setup-pstack` | `/poteto-mode` |

在 Codex 中可以直接提出以下任务。先确认 `arena runners` 包含 Codex 和 Claude，`arena cross-judge pool` 包含 Antigravity 的 Gemini。用户已保存的席位不会被示例覆盖。

```text
$poteto-mode 使用 Arena 为本项目的重试去重函数做两份实现。让 Codex 和 Claude 分别实现，让 Antigravity 上的 Gemini 运行相同的测试并评审。主会话合并后重新运行测试，报告派发编号和结果。不提交。
```

在 Orca 中，`codex`、`claude` 和 `antigravity` 是执行宿主。入口校验返回的 `orca` 表示会话模式。跨宿主工作要求相应的宿主已安装、已登记且模型可用。卸载入口是 **pstack: Remove skills from my agents**。它保留已保存的设置。

## 0.3.1 技能名称变更

升级会把受管的 `pstack-tdd`、`pstack-teach`、`pstack-unslop` 换成 `tdd`、`teach`、`unslop`。新开 Orca 会话后，按当前宿主的语法调用。

| 用途 | Codex | Claude Code / Antigravity CLI / OMP / ZCode |
|---|---|---|
| 用失败测试复现缺陷 | `$tdd` | `/tdd` |
| 解释代码如何工作及设计原因 | `$teach` | `/teach` |
| 清理文字中的 AI 写作痕迹 | `$unslop` | `/unslop` |

在各宿主技能目录中发现非本插件创建的同名技能时，安装器会保留用户文件并跳过该项，不阻断整体安装。

## 普通任务示例

以 Codex 为例，下面的项目有 `notify.mjs` 和 `repro.mjs`。按上表替换入口，按你的项目替换验收命令。

```text
$poteto-help 我想查通知为什么重复。只告诉我下一句怎么说。
$poteto-mode 只读排查通知重试问题。运行 node repro.mjs，报告原因和退出码。
$poteto-mode 修复通知重试问题。不同用户和不同事件各保留首条通知。用 node repro.mjs 验证前后结果。只改 notify.mjs，不提交。
```

## Claude Code 0.4.0 标准目录迁移

0.4.0 起，Claude Code 回归标准全局目录 `~/.claude/skills` 与 `~/.claude/agents`，命令与角色去掉 `pstack-orca:` 前缀，直接输入 `/poteto-help`、`/setup-pstack`、`/poteto-mode`。

从 0.3.2 升级时，插件激活或执行 `node scripts/place.mjs install` 会自动完成三项清理：
1. 移除旧版 `~/.parkth1026-pstack-orca/claude-plugin` 受管文件与目录。
2. 从 `~/.claude/settings.json` 及本地插件索引中撤销本插件之前写入的 `pstack-orca-private` 私有市场条目，保留用户其他设置与环境变量。
3. 将 61 个技能和 2 个原生角色写入 `~/.claude/skills` 与 `~/.claude/agents`。升级后新开会话即可直接使用无前缀命令。

## 怎么确认能用

- `status` 比较已安装版本和当前仓库的内容摘要。核对 `61/61 skills`、`2/2 native roles`、`installed yes` 和 `upgrade current`。`loaded`、`executable`、`delegation` 分别表示宿主加载、实际执行和委派。只检查文件时，加载状态为 `unknown`，执行和委派为 `not checked`。状态命令不会读取之前的任务记录。
- 在新会话里先调用帮助，再执行只读排查。检查入口校验命令返回的 `mode`，以及项目命令的真实输出。修复和新功能任务还要核对父会话复现、`poteto-agent` 写入和父会话复测。独立模式下的只读审查只报告本地证据。
- 普通终端默认沿用当前模型。独立模式下 `setup-pstack` 只说明如何切换模型，保留现有设置。需要其他厂商评审的 Arena 会在分派前停止。
- 在 Orca 启动的 Agent 会话或带 Orca 标识的终端中，三端使用 `orca` 模式。普通终端即使能找到 `orca` 命令，也不会因此切换模式。OMP 和 ZCode 独立启动时仍使用 `catalog` 模式，需要 Orca 模型目录。

详见 [Codex](adapter/codex.md)、[Claude Code](adapter/claude.md)、[Antigravity](adapter/antigravity.md) 和 [Orca](adapter/orca.md) 的执行规则。

## 安装前检查

在本仓库根目录运行。下列命令适用于 Windows PowerShell 和 Node.js 24。

```powershell
node scripts/legacy-audit.mjs
node scripts/place.mjs install --dry-run
```

第一条命令清点旧版（0.2/9b74317）残留入口和模型文件。第二条命令预演当前布局。如需在同时装有 Grok 官方 pstack 的环境中做可选的重名对比诊断，可额外运行 `node scripts/check-grok-isolation.mjs`（由于 0.4.0 回归 `~/.claude` 标准目录，Grok 扫描到 `~/.claude` 属于正常标准行为）。

## 通过 Orca 安装或同时安装多个宿主

先初始化需要使用的宿主。Orca 加载或更新插件时会自动对已初始化的宿主安装或同步技能（已被显式卸载的宿主除外）。也可以通过 Orca 插件命令 **pstack: Install or update skills for my agents** 或命令行入口显式执行。

```powershell
node scripts/place.mjs install
node scripts/place.mjs status
node scripts/doctor.mjs --home $HOME
```

点击 Orca 状态栏的 **pstack**，或运行 `node scripts/place.mjs status --json`。当前版本含 60 个 pstack 技能、1 个来自 cursor-team-kit 的 `deslop` 和 2 个角色定义。每个宿主单独显示技能和 native role (原生角色) 的有效安装数。文件缺失、被修改或由其他来源管理时，状态会标明原因。五端各注册两个角色。Orca 内的产出型任务继续使用 Orca 委派。状态检查不调用模型。独立使用仅保留同宿主兼容能力。独立 Claude Code 调用 Codex 不在范围内。此前的结果见[Claude 启动](docs/research/2026-12-14-claude-startup/README.md)、[独立三端](docs/research/2026-12-14-p0/README.md)和[原生角色验收](docs/research/2026-12-13-five-host-isolation/native-roles.md)。

只为一个宿主添加入口时，使用 `node scripts/place.mjs install --agent codex`。已注册的宿主会同步更新。安装器保留用户同名条目。遇到跳过项时命令行返回非零退出码，体检会列出缺失项。

| 宿主 | 入口 | 使用限制 |
|---|---|---|
| Claude Code | `~/.claude/skills`、`~/.claude/agents` | 标准全局目录，无插件前缀，直接使用 `/setup-pstack`、`/poteto-mode` |
| Codex | `$CODEX_HOME/skills`、`$CODEX_HOME/agents` | 默认配置根为 `~/.codex`。指定临时 `--home` 时不会写真实配置根 |
| Antigravity CLI | `~/.gemini/antigravity-cli/skills`、`~/.gemini/config/agents` | 先由 CLI 完成初始化。角色可在 Antigravity 的多个项目中发现。用 `agy agents` 核对名称 |
| oh-my-pi | `~/.omp/agent/skills`、`~/.omp/agent/agents` | 角色按版本固定的路径读取技能 |
| ZCode | `~/.zcode/skills`、`~/.zcode/agents` | 本地入口可用。Orca 未登记该宿主时，不可将它选为派单目标 |

## 首次配置模型

本节适用于 Orca 会话和使用 Orca 模型目录的宿主。独立启动的 Codex、Claude Code 和 Antigravity CLI 可以跳过本节。

1. 新开会话。Codex 输入 `$setup-pstack`，Claude Code 及其他宿主输入 `/setup-pstack`。五端共用本机的私有配置，只需设置一次。
2. 已保存的 Orca 选择优先。默认推荐方案采用**「编排拓扑与宿主默认模型解耦」**：6 个单兵与机械扇出角色默认使用 `inherit-parent`（跟随当前主会话宿主，从 ZCode 发起时确定性回退至首个可用执行宿主），`interrogate reviewers` 默认使用 `peer-1, peer-2`（从 `codex`、`claude`、`antigravity` 三强中自动剔除当前主写代码的宿主，选取剩余两家互补审查），`arena runners` 默认使用前两个可用宿主。这些透传席位派发时均不传 `--model` 与 `--effort`，直接复用你在 Orca **Settings → Agents**（或各 CLI 配置文件）中设定的默认模型和推理档位——日常切换主力模型只需在 Orca **Settings → Agents** 界面修改，不要手改私有配置文件 `pstack-models.md`。唯独 `arena cross-judge pool`（跨厂商裁判池）默认从实时目录自动钉死具体模型 ID 与档位，以静态保证跨厂商评审互斥。首次使用还会只读检查 `~/.cursor/rules/pstack-models.mdc` 和 `~/.claude/rules/pstack-models.md`。同一项有不同选择时，选一次优先来源。取消不会写文件。
3. 确认后，程序复查 Orca 的模型列表和推理档位，保存并回读配置。通过后可输入 `/poteto-mode <目标和验收条件>`（Codex 使用 `$poteto-mode`）。

| 预算 | 主要任务和裁判 | 并行任务、Arena 候选和需求评审 |
| --- | --- | --- |
| 小 `small` | medium | low |
| 中 `medium`（推荐） | high | medium |
| 大 `large` | xhigh | high |

表内是 `arena cross-judge pool` 及显式钉死档位席位的推理档位上限。透传席位（仅写宿主名，无显式模型 ID）直接沿用 Orca **Settings → Agents**（或宿主 CLI）中的默认模型与档位。实际档位以预览为准。预算不代表固定费用。配置检查只查询模型列表，不调用模型推理。Arena 开始前还要确认有一名与主模型厂商不同的裁判。

确认共享后，私有配置只为共享项保存 `@cursor` 或 `@claude` 引用。官方修改在下次读取时生效。官方字段丢失或无法解析时，对应角色不可用。运行配置命令检查建议。原版的 `inherit-parent` 和 `auto` 在 Orca 中同样透传使用当前宿主的 Orca 默认配置，可能与当前聊天临时切换的模型不同。禁用厂商模型过滤对显式钉死的 `<agent> <model>` 条目与目录 `isDefault` 条目强制生效；透传席位的最终运行模型由 Orca **Settings → Agents** 或宿主 CLI 配置决定。`arena cross-judge pool` 裁判必须显式指定已知厂商的模型 ID（不可使用裸宿主名、别名或未知厂商模型），且与主会话使用不同厂商的模型（若主会话模型厂商未知，Arena 在分派前停止）。旧版 0.4.0 保存的裸宿主裁判不会阻断读取或其他 8 个角色的派发，执行 `/setup-pstack` 会提示 `needs-attention` 并提供显式裁判替换项。

首次设置时，如果某个宿主无法返回模型列表，程序会提示原因，并用其余可用模型生成推荐方案。若并行席位使用同一模型，预览会列出角色、席位数和实际模型。需要不同模型时，选择 **Customize**。

再次运行会检查现有配置。看到 `needs-attention` 时，先查看受影响的角色和席位。你可以恢复宿主后重试，也可以在 **Customize** 中只替换这些席位。程序保留原配置，直到你确认新方案。其他可用席位仍需通过派发前检查。

要试另一档，在 Codex 输入 `$setup-pstack small`。更换预算时保留模型、别名和席位顺序。确认期间若配置或推荐结果变化，旧确认会失效。

## 从本仓旧版本迁移

[scripts/migrate-legacy.mjs](scripts/migrate-legacy.mjs) 只支持本仓提交 `9b74317` 的完整五宿主安装。它从本地 Git 对象重建历史安装结果，逐字节核对原包、两个共享目录和四组角色。缺文件、有手改、包含额外文件或归属不明时，停止迁移。其他来源和部分安装不适用。

1. 执行 `node scripts/migrate-legacy.mjs`。默认只核对。核对通过后仍需确认旧发布者已经停用，且没有正在写入的任务。
2. 经确认后执行 `node scripts/migrate-legacy.mjs --apply`。脚本将匹配项移到 `~/.parkth1026-pstack-legacy-9b74317`，安装新版并执行体检。它保留旧模型文件，不自动导入。旧版评审若使用 `inherit-parent`，应在新配置中选择与主任务不同厂商的评审模型。
3. 重新启动各宿主，复核命令和角色来源。
4. 若要恢复刚迁移前的版本，先停止新会话，再执行 `node scripts/migrate-legacy.mjs --rollback`。只支持原迁移版本和未修改的受管文件。回滚会恢复共享入口及其原有冲突。若发生强制断电或外部并发改动，保留备份、锁文件和现场，先核对再恢复。

## 更新与卸载

1. 执行 `node scripts/place.mjs status --json`。`installedRelease` 和 `checkoutRelease` 分别给出已安装内容和仓库内容的 SHA-256 摘要。`rendererMatch` 表示生成入口的代码是否一致。两者任一不同都可能需要更新，即使上游版本号相同。
2. 执行 `node scripts/place.mjs install --agent codex --dry-run`，核对影响范围。去掉 `--dry-run` 进行更新。若文件被占用，请先停止占用该文件的操作。若提示回滚未完成，先保留现场，对照同版本备份核对具体文件。只恢复已确认归属的文件，保留个人修改。重新预演，确认结果后再更新。
3. 更新后新开会话。卸载再安装时，也要新开会话核对入口和执行结果。

如果开发插件重载后仍显示旧的状态格式，用 `orca plugin list` 确认插件标识。对本仓库的本地开发插件执行 `orca plugin restart local.parkth1026-pstack-orca`，再打开状态栏核对版本。状态中的 `mode` 取决于执行检查的进程，任务实际使用的模式以该会话的入口校验结果为准。

- 私有根 `~/.parkth1026-pstack-orca` 的 `releases/<sha256>/` 保存按内容区分的版本。`.hosts.json` 记录宿主、入口和摘要。`config/pstack-models.md` 独立于版本。官方规则 `~/.cursor/rules/pstack-models.mdc` 保持原样。
- 在任务目录执行 `node "<版本目录>/runtime/check.mjs" codex poteto-mode`，核对发布内容、登记和同名项目入口。若项目版技能先被宿主选中，私有入口检查可能根本不会运行。不要把同账户下的发现隔离当成操作系统权限隔离。
- 使用 `node scripts/place.mjs uninstall --agent codex` 撤销一个宿主。省略 `--agent` 则撤销全部已登记入口。使用 `node scripts/place.mjs uninstall --agent claude` 撤销安装器新增的 Claude 登记和对应的本地索引。安装器保留历史版本及用户模型配置。已修改的受管文件会阻止覆盖和删除。
- 更新上游时修改编译器与适配规则。上游目录只读。不要手改 `tree/`。以下命令假设本地 `.references/upstream` 已检出当前 `tree/VERSION` 对应的 cursor/plugins 提交。

```powershell
node scripts/build-tree.mjs .references/upstream --check
node --test test/*.test.mjs
orca plugin validate . --json
```

去掉 `--check` 会重新生成 `tree/`。新出现的跨宿主路径或派单指令需要人工复核。发布前还应执行 [五宿主实际加载实验](docs/research/2026-12-13-five-host-isolation/deployment.md)。

[路线图](https://github.com/parkth1026/pstack-orca/issues/3) · [隔离与迁移](https://github.com/parkth1026/pstack-orca/issues/5) · [持续同步](https://github.com/parkth1026/pstack-orca/issues/6) · [宿主适配](https://github.com/parkth1026/pstack-orca/issues/7) · [许可说明](NOTICE.md)
