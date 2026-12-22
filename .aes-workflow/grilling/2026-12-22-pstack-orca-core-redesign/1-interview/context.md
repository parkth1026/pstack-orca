# Context Snapshot: 2026-12-22-pstack-orca-core-redesign

- 创建：2026-12-22T17:15:00+08:00
- 分片来源：无，宿主直接调查（2026-12-22 本地只读命令与源码核验）

## 任务陈述

> 请你彻底反思一下 我们现在 整体 pstack-orca 方案 是否 足够 做的干净直接。 而不是 做了一堆 屎山判断。
>
> 理论上 你只要理解了 peteto mode 的精髓 就应该 可以 通过 orca 去调用 多agent-cli 跟 custom-agent的注入 。 这件事应该是非常顺 且直接的。
>
> 如果 做的非常绕就说明你想的不对 。
>
> 回到 核心需求 我们开始 /workflow-interview

## 用户提出的方案

回到 `poteto-mode` 的核心本质，通过 Orca 直接调度多 `Agent CLI (代理命令行工具)` 并完成 `custom-agent (自定义角色)` 注入，把当前绕路的判断与控制面精简为干净直接的方案。

## 意图假设

用户真正要解决的不是“给现有 5,473 行代码继续打补丁或补完 P01-P12 独立包管理路线”，而是**重新锁定 `pstack-orca` 的核心产品边界与极简架构**，让在 Orca 里运行 `poteto-mode`（含跨 CLI 派工、角色注入、跨厂商审查）回归顺滑、低认知负荷、低维护成本。

任务陈述提到“通过 Orca 调用多 agent-cli 和 custom-agent 注入”，但实测 Orca 1.4.314 CLI 并不存在 `--custom-agent` 启动参数，因此需要在访谈中对齐“角色注入方式、范围取舍、路由粒度和 Grok 共存边界”。

## 已查事实

| 事实 | 出处 | 分类 |
| --- | --- | --- |
| 上游 `pstack 0.15.51` 为纯 Markdown 集合：60 个技能 + `deslop` + 22 份 Playbook + 2 个角色（`poteto-agent.md` 9 行、`comment-sicko.md` 32 行），`poteto-mode/SKILL.md` 共 110 行 | `tree/VERSION`、`tree/agents/*.md`、`tree/skills/poteto-mode/SKILL.md`（2026-12-22 核验） | Fact |
| 当前仓库 `tree/` 以外核心代码共 5,473 行：安装与放置系统约 2,697 行（含 `skill-placement.mjs` 1,109 行、锁/日志/迁移脚本及 TLA+ 模型）；运行时校验与路由约 1,709 行（含 `runtime/models.mjs` 1,071 行、`check.mjs` 129 行、未跟踪的 `worker.mjs` 122 行、`dispatch.mjs` 115 行、`evidence.mjs` 86 行） | 仓库工作区统计（2026-12-22 核验） | Fact |
| 当前 Orca 派工链路需经过 7 步仪式（`check.mjs` 全量哈希 → `models.mjs read` → `route` → `plan-worker` → `start-worker` 写 `.seat` 占位 → worker 内二次 `check.mjs` → `inspect-worker`）；`runtime/evidence.mjs:42-48` 仅正则识别 `cat` 和 `Get-Content -Raw`，无法识别原生 `read_file` 工具调用 | `adapter/orca.md`、`runtime/dispatch.mjs`、`runtime/evidence.mjs:42-48`（2026-12-22 核验） | Fact |
| 本机 Orca 版本为 `1.4.314`，`orca agent installed --worktree current --json` 列出 9 个 CLI：`claude`、`codex`、`opencode`、`omp`、`antigravity`、`copilot`、`grok`、`zcode`、`dsh` | `orca --version`、`orca agent installed`（2026-12-22 实机核验） | Fact |
| `orca orchestration worker-start` 与 `orca agent launch` 均原生支持 `--agent <cli>`、`--worktree`、`--model`、`--effort`、`--spec-file` / `--prompt`，省略 `--model`/`--effort` 时自动使用 Orca Settings > Agents 的 CLI 默认配置；两者均**没有** `--custom-agent` 或 `--subagent-type` 参数 | `orca orchestration worker-start --help`、`orca agent launch --help`（2026-12-22 实机核验） | Fact |
| 本机已安装 `claude`、`codex`、`agy`、`grok`。`claude` 原生支持 `--agent`、`--agents`、`--append-system-prompt`、`--plugin-dir` 及 `~/.claude/{skills,agents}`；`agy` 原生支持 `--agent`、`--add-dir` 及 `~/.gemini/config/agents`；`codex` 原生支持 `.codex/agents/*.toml` 及 `.agents/skills` | `claude --help`、`codex --help`、`agy --help`、`agent-placement.mjs`（2026-12-22 实机核验） | Fact |
| `docs/adr/0001-orca-agent-cli.md`（未提交）已提出在 Orca 内按 Agent CLI 派工、省略 `--model`/`--effort` 沿用 Orca 默认设置，但尚未删除旧的 1,071 行 `runtime/models.mjs` | `docs/adr/0001-orca-agent-cli.md`、`runtime/models.mjs`（2026-12-22 核验） | Fact |
| 仓库已有两份 `ready` 状态的历史契约（`2026-12-16-issue-13-claude-grok` 和 `2026-12-16-issue-19-wave1`）及未提交的 `docs/standalone-execution-plan.zh-CN.md`（P01-P12 共 12 个 PR），均锁定了共享发布包、独立运行、Grok 隔离和 14 项 Wave 1 验收矩阵 | `.aes-workflow/grilling/2026-12-16-*/3-contract/contract.md`、`docs/standalone-execution-plan.zh-CN.md`（2026-12-22 核验） | Fact |

## 验证基建候选池

1. **Node.js 单元测试与 CI 门**：`node --test test/*.test.mjs`，已在 `.github/workflows/ci.yml` 配置（Ubuntu/macOS/Windows Node 24 + Ubuntu Node 22），零外部依赖，运行快，代价极低。
2. **Orca 插件静态与渲染校验**：`orca plugin validate . --json`、`orca plugin check . --json`、`orca plugin test ./ui --json`、`orca plugin release-entry . --json`（见 `CONTRIBUTING.md`），依赖本机 Orca CLI，代价低。
3. **上游同步确定性检查**：`node scripts/build-tree.mjs ../cursor-plugins --check`，依赖仓库外 `cursor/plugins` 固定提交 `a0ddd1a6...` 副本，代价低。
4. **离线审查样例**：`examples/notification-retry/repro.mjs --compare` 与 `node --test test/notification-retry.test.mjs`，可作为端到端真实派工的最小固定任务，代价低。
5. **真实 Orca 多 CLI 派工实测**：通过 `orca orchestration worker-start` 真实调用本机 `claude`/`codex`/`antigravity` 执行 `examples/notification-retry` 修复与 `comment-sicko`/`interrogate` 审查。消耗真实模型额度与耗时，动手前需用户明确授权，代价中高。

## 术语冲突

| 用户表述 | 仓库 / Orca 现状 | 冲突点 |
| --- | --- | --- |
| `custom-agent` 注入 | 在 Orca 1.4.314 CLI 中，`--agent <id>` 指选择 **Agent CLI**（如 `claude`/`codex`/`antigravity`），不支持传入自定义角色名；而在 Claude Code / Codex / Antigravity CLI 内部，`custom-agent` 指本地 `agents/*.md\|toml` 定义的子代理角色（`poteto-agent`、`comment-sicko`） | 跨 CLI 的 Orca Worker 无法通过 Orca 原生标志指定 `custom-agent`，只能通过 `--spec-file` 注入角色指令，或在单 CLI 内部调用其原生子代理工具 |

## 四分类

- **Fact**：上游纯 Markdown 构成、当前 5,473 行代码分布、7 步派工仪式、Orca 1.4.314 CLI 参数边界（无 `--custom-agent`）、本机已安装 9 个 Orca Agent 及验证基建清单。
- **User decision**：
  1. 产品定位与历史合同处置（彻底转向 Orca 极简核心 vs 双轨精简 vs 保留现有底盘增量瘦身）。
  2. 运行时委派与角色注入的治理深度（纯薄注入 + 产物验收 vs 薄派发封装 + 基础回执 vs 保留运行期强校验）。
  3. 路由配置粒度（3 字段纯 CLI 分工 vs CLI 分工 + 模型回退冷却 vs 保留完整模型/预算路由表）。
  4. Grok 与 Claude `~/.claude/` 共存冲突的处理底线（开关告知 vs 轻量隔离 vs 强制零冲突）。
  5. 一等支持宿主范围（锁定 Claude Code / Codex / Antigravity 三端，其余 CLI 仅透传）。
- **Agent-owned**：重构后的内部模块拆分、脚本命令行参数名、JSON/Markdown 配置内部 schema 细节、单元测试组织方式（不改变已确认外部行为与边界）。
- **Blocked**：当前无阻塞；若后续验收需要消耗真实模型额度跑跨 CLI 端到端任务，须在动手前取得用户明确授权。

## 未知项

- 用户当前是否已有外部用户或 CI 依赖现有 `skill-placement.mjs`、`pstack-models.md` 格式、或历史 #13/#19 承诺（跨出仓库边界，**必须问**）。
- 用户本机日常是否同时深度使用 Grok 与 Claude Code，导致 `~/.claude/skills/` 命名空间冲突成为不可妥协的硬红线（跨出仓库边界，**必须问**）。
- 用户是否需要保留跨账号/跨模型的配额与 429 自动故障切换（`fallback/<name>`）（跨出仓库边界，**必须问**）。
