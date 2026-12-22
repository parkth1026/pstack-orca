# 行为对照表: 2026-12-22-pstack-orca-core-redesign

**确认版·锁定。** 执行 Agent 改的是产品，不是这份对照表。
用户确认：2026-12-22T20:24:00+08:00（经 Codex 联合审阅后采纳全部 5 项修补，Antigravity 保留写入原生 `agents/*.md`）

## 变化行

| # | 输入 / 前置 | 现在的行为 | 改后的行为 |
| --- | --- | --- | --- |
| 1 | 用户在 Orca 侧栏或 CLI 安装 `codex`、`antigravity`、`claude`（全新空目录） | 在 `~/.parkth1026-pstack-orca/releases/<sha256>/` 建不可变哈希包，拿 `.install.lock` 锁、写 `.install-journal.json`，每端写入 61 个调 `check.mjs` 的 stub（共 873 文件）+ 私有 `claude-profile` | 将上游完整技能子树（61 个技能共 163 个文件，零 `check.mjs`，含 `poteto-mode/` 内随附的 `worker.md`、`poteto-agent.md`、`comment-sicko.md` 与 `orca.md`）直接同步到 `~/.agents/skills/`（Codex + Antigravity 共用 1 份物理副本）和 `~/.claude/skills/`（勾选 Claude 时）；仅放开 `poteto-mode`、`interrogate`、`poteto-help` 为可隐式触发（在 `poteto-help` 保留其余手动技能索引），其余手动技能为 Codex 额外生成 `agents/openai.yaml`（`allow_implicit_invocation: false`）；向三端原生角色目录分别写入 `poteto-agent` 与 `comment-sicko`（`~/.codex/agents/*.toml`、`~/.gemini/config/agents/*.md`、`~/.claude/agents/*.md`）；在 `~/.config/pstack-orca/config.json` 记录**逐文件归属清单**与 SHA-256，零 stub、零哈希包、零锁文件 |
| 2 | 目标目录已存在用户自建的同名技能或用户在受管技能目录内新增/修改了文件 | 依赖 `.parkth1026-pstack-orca.json` marker 判定跳过，marker 损坏则报错阻塞整次安装 | 安装按逐文件归属清单核对：不在清单中且已存在的路径一律跳过不覆盖（返回 `skipped`），清单中但已被用户手动修改（哈希不符）的文件也跳过不覆盖；卸载严格只删除清单内且内容未被用户修改的文件，绝不误删用户文件 |
| 3 | 目标目录检测到旧版残留（存在 `~/.parkth1026-pstack-orca/`、旧 Tauri-EPO `~/.pstack-orca/`，或任意技能目录含 `.parkth1026-pstack-orca.json` / `.pstack-orca.json`） | 按旧 `legacy-audit.mjs` / `migrate-legacy.mjs` 跑复杂审计或静默沿用旧 stub | 安装前直接阻断并返回 `legacy_detected`（列出全部旧路径），提示用户点击「清理旧版受管文件」或运行 `cleanup-legacy --confirm` 清理后再安装；不自动迁移旧 `pstack-models.md` |
| 4 | 用户仅想移除 `claude`（或仅移除 `codex` 而保留 `antigravity`） | 侧栏已登记复选框被 `disabled` 锁死，无法单端取消；只能整体卸载全部宿主 | 侧栏与 CLI 均支持按单宿主对称移除：仅移除目标宿主的原生 `agents/` 与独占技能文件；若移除 `codex` 但保留 `antigravity`，共享目录 `~/.agents/skills/` 中属于 `antigravity` 的文件继续保留（仅清理 Codex 专属 `agents/openai.yaml` 与 `~/.codex/agents/`）；最后一方移除时才清理 `~/.agents/skills/` 中受管文件 |
| 5 | Orca 插件升级后启动激活（`activate`） | 不自动更新已装技能，需人工重新点预览确认 | 插件激活时若检测到 `~/.config/pstack-orca/config.json` 已有安装记录且插件内 `tree/VERSION` 或技能内容变化，自动重同步已勾选宿主中**清单内且未被用户修改**的文件，跳过已修改或非受管文件并记日志 |
| 6 | 用户在 Orca 的 Codex/Claude/AGY 会话发送 `$poteto-mode` 或 `/poteto-mode` 修复缺陷 | 主会话走 7 步脚本仪式（`check.mjs` 全量重算哈希 → `models.mjs read/route/plan-worker/start-worker` 写 `.seat` → Worker 双次 `check.mjs` → `inspect-worker` 正则审讯 `cat`/`Get-Content`） | 主会话直接读取落盘的纯 Markdown `poteto-mode/SKILL.md` 与约 50 行 `orca.md`（零 `check.mjs`），读取 `~/.config/pstack-orca/config.json` 的 `routing.worker`（默认 `"current"`）；先复现失败，再直接调用一次 `orca orchestration worker-start --environment local --agent <cli> --worktree <current\|new-child> --spec-file <path>`（省略 `--model`/`--effort` 沿用 Orca Settings > Agents）；Worker 完成后主会话复核 `git diff` 并自己复跑测试命令验收 |
| 7 | 主会话向跨 CLI Orca Worker 注入 `poteto-agent`、`comment-sicko` 或 `general` 角色 | 经 `runtime/worker.mjs` 生成带 `specSha256`/`planId` 和两次 `check.mjs --worker` 命令的长任务书 | 使用统一精简委派模板写入 `--spec-file`：首行固定为绝对路径 `Read <skillsDir>/poteto-mode/worker.md before anything else.`；`poteto-agent` 紧跟绝对路径指引读取 `poteto-mode/poteto-agent.md`、`poteto-mode/SKILL.md`（含 Principles 索引）及 `orca.md`；`comment-sicko` 直接内联去除了 frontmatter 的 `comment-sicko.md` 32 行正文与明确文件范围；`swarm`/`interrogate`/`arena` 附任务目标与只读约束；同 CLI 局部只读查找或原生子任务直接调用当前 CLI 原生子代理工具 |
| 8 | 用户运行 `$interrogate` 或 `$arena`（含 Arena Phase C 跨厂商裁判） | 必须跑 `/setup-pstack` 维护 9 角色行、预算档位和静态/动态裁判状态机 | 读取 `~/.config/pstack-orca/config.json` 的 3 字段：`worker`（默认 `"current"`）、`reviewers`（默认运行时从已安装三端排除当前 CLI 得出，或用户自定义列表）、`judge`（默认 `"auto"`，运行时从已安装三端挑与当前主会话不同厂商的 CLI）。Arena Phase B 至少 2 个 runner（不足时取已安装 CLI 并说明）；Phase C 派发裁判前查一次 `orca agent models --agent <judge> --json` 核对默认模型厂商与主会话不同，若厂商未知或同厂商则明确停止并提示用户显式指定 `judge`，绝不静默放行 |
| 9 | 用户在当轮消息中显式指定模型或推理强度（如“用 claude 的 opus high 审查”） | 走 `models.mjs route --named` 拒绝覆盖，或要求先建 `fallback/` 列表 | 按用户当轮明确指令透传 `--agent claude --model <id> --effort high` 给 `orca orchestration worker-start`，不修改 `~/.config/pstack-orca/config.json` 或 Orca Settings > Agents |
| 10 | 边界值：非法配置输入、中断重试或脱离 Orca 在普通终端运行 | `models.mjs` 多层校验拒绝；普通终端依赖 3 套 `*-native.md` 分支与 `check.mjs` | 保存 `routing` 前校验 Agent ID 白名单（`"current"`、`"auto"` 或 `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`），非法输入返回 `invalid_config` 不写盘；安装写入遵循单文件原子替换（写临时文件再 `rename`），中断后重跑 `sync` 幂等收敛；普通终端因落盘为纯 Markdown 与原生 `agents/` 可直接自然使用，遇到 Orca 专属跨 CLI 步骤按 `orca.md` 提示无 Orca 环境 |

## 不变清单

以下现有行为与资产在重构后必须保持原样：

1. **上游方法论正本不变**：`tree/VERSION` 固定 `pstack 0.15.51`（`cursor/plugins` 提交 `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`），60 个 pstack 技能 + `deslop` + 22 份 Playbook + `poteto-agent.md` + `comment-sicko.md` + `worker.md` 的核心工作流与原则正文保持上游原意，不分叉改写，且提交前保留 `deslop` / `no-comments` 规则。依赖方：所有 `poteto-mode` 用户与上游同步脚本。
2. **Orca 插件标识与校验入口不变**：`orca-plugin.json` 的 `id` 保持 `parkth1026-pstack-orca`，仍可通过 `orca plugin validate . --json`、`orca plugin check . --json`、`orca plugin test ./ui --json`、`orca plugin release-entry . --json`。依赖方：Orca 插件加载器与用户更新链路。
3. **非受管与用户已改动文件零破坏**：用户自己在全局目录创建、由其他插件管理、或在受管目录内手动修改过的文件，安装与自动更新时跳过、卸载时绝不删除。依赖方：同机其他技能与用户自定义配置。
4. **Orca 与宿主全局主配置只读**：绝不修改 Orca 的 Settings > Agents 默认模型与推理强度，绝不修改 `~/.claude/settings.json`、`~/.codex/config.toml`、系统环境变量或 Grok/Cursor 官方插件目录。依赖方：用户已有各 CLI 账号与模型配置。
5. **离线通知重试样例不变**：`examples/notification-retry/repro.mjs --compare` 输出与退出码逐字节保持原样，`node --test test/notification-retry.test.mjs` 继续通过。依赖方：README 试用文档与端到端实测验收。
6. **既有历史记录与个人环境不动**：历史 `.aes-workflow/grilling/2026-12-16-*` 契约文件与 `feature/parking-dev` 当前工作区原件不做破坏性覆写，重构在独立干净分支推进。依赖方：维护者回滚与历史审计。

## 配置差异

| 字段 / 文件 | 现在 | 改后 | 迁移 |
| --- | --- | --- | --- |
| `~/.parkth1026-pstack-orca/`（含 `pstack-models.md`、`fallback-cooldown.json`、`.hosts.json`、`.install.lock`、`.install-journal.json`、`releases/`） | 事务锁、恢复日志、哈希发布包、9 角色模型表与冷却状态机 | **删除** | 不自动迁移；安装前检测到该目录或旧 stub 标记时阻断并提示一键清理 |
| `~/.pstack-orca/`（早期 Tauri-EPO 遗留目录） | 旧版 `skills/` 与 `pstack-models.md` | **归入旧版残留检测** | 避免命名空间冲突，新配置改放 `~/.config/pstack-orca/config.json`，检测到旧目录一并提示清理 |
| `CLAUDE_CONFIG_DIR` 与 `claude-profile/` | Claude 私有配置隔离环境变量与独立目录 | **删除** | Claude 勾选安装时直写 `~/.claude/{skills,agents}/`，面板提示同机使用 Grok 时可见 |
| `~/.config/pstack-orca/config.json` | 无 | **新增**：`{ version: 1, pluginVersion, routing: { worker, reviewers, judge }, installed: { <host>: { skillsDir, agentsDir, files: { "<absPath>": "<sha256>" } } } }` | 首次安装自动生成默认配置（`worker: "current"`、`reviewers: []` 运行时动态补全三端同伴、`judge: "auto"`） |
