# GitHub 同类 `pstack-orca` 与多宿主 `pstack` 标杆仓库源码级深度调研报告

> 2026-12-13 补充核查　[冲突基线](2026-12-13-grok-pstack-isolation.md) · [五宿主隔离方案和复测](2026-12-13-five-host-isolation/README.md) · [Issue #5 实施结论](https://github.com/parkth1026/pstack-orca/issues/5#issuecomment-7660105954)。Grok 也读取共享目录。官方 60 个技能全部重名，其中 57 个来自移植版。本文的共享目录方案已由四个宿主原生目录和 Claude 会话插件取代。[本机已完成切换](2026-12-13-five-host-isolation/deployment.md)，Grok 中移植版入口为 0，剩余 3 个独立技能重名。

- 调研日期：2026-12-12
- 关联工单：[Issue #2](https://github.com/parkth1026/pstack-orca/issues/2) · [Wayfinder Map #3](https://github.com/parkth1026/pstack-orca/issues/3) · [Issue #1](https://github.com/parkth1026/pstack-orca/issues/1)
- 本地克隆目录：`G:\GIT\AI_WorkFlow\pstack-orca\.references\`（已加入 `.gitignore`，供后续设计与实现直接对照）
- 本机实测环境：Windows、`orca plugin` CLI（官方 v2 插件协议）、`omp v19.4.11`（`@oh-my-pi/pi-coding-agent` 源码核查）、`zcode 0.18.0`、`parking-agents-manual/scripts/agent-registry.mjs`

---

## 1. 核心结论（Executive Summary）

1. **没有一个社区仓库可以直接 Fork 后满足全部需求，但已有极高价值的成熟构件可吸收。**
   - `Tauri-EPO/pstack-orca` 与 `yohaneowo/pstack-orca-sync` 验证了 **Orca Plugin v2（`orca-plugin.json` + `main.mjs` + stub/marker + `doctor.mjs`）** 路径可行且零依赖；但两者均未覆盖 `oh-my-pi (OMP)` 与 `zcode`，均未做宿主原生 agent 注册，且均无 AI 语义升级工作流。
   - `michael-denyer/pstack-claude`（5,493★）在多宿主编译期校验上最成熟（`upstream.json` + `substitutions.json` + `forks.json` + `generate.mjs --check` + CLI schema probe + OMP extension + Antigravity 旧版额度策略），但它不是 Orca Plugin。
   - `posaune0423/pstack-orca`（19★）验证了 **Benny 可通过 Orca 原生事件触发器（`--on "slack.message in=..."`）适配为 Orca Bot**，且用上游 blob SHA 锁定手写例外文件；但它无 `orca-plugin.json`，依赖 Deno，且夹带 121 个杂项技能。
2. **本仓拟定的「编译型双引擎（只读上游快照 + 零依赖 `mjs` 确定性编译器 + AI 语义升级 Skill）」在全部 9 个社区仓库中尚无先例。**
   - 9 个仓库全部仅靠确定性脚本或人工改写跟进上游；一旦上游新增 Cursor 原语（primitive）或改写语义，CI 只能失败阻塞等待人工修复。引入 AI 语义升级 Skill 专门产出规则/映射/Adapter 补丁，是本仓的核心差异化优势。
3. **本机实核暴露出 3 个极易踩中的致命宿主陷阱**：
   - **2026-12-13 勘误**　社区仓库跳过角色的依据已过期。Google 维护者在 [#1890 后续回复](https://github.com/google-antigravity/antigravity-cli/issues/1890#issuecomment-7270213103)确认已撤回此前针对自定义角色的额外额度消耗策略。见[本机验收](2026-12-13-five-host-isolation/antigravity-roles.md)。
   - **OMP 显式跳过 `.claude/agents`**：本机 `@oh-my-pi/pi-coding-agent/src/task/discovery.ts:4-16` 源码证实，OMP 故意不读 `.claude/agents`；`poteto-agent` / `comment-sicko` 必须按 OMP `AgentDefinition` 规范写入 `~/.omp/agent/agents/*.md`（可直接声明 `autoloadSkills: ["poteto-mode"]`）。
   - **共享目录去重与跨插件冲突**：Codex、Antigravity、OMP、ZCode 四个宿主均直读 `~/.agents/skills`（Claude Code 仅读 `~/.claude/skills`）。同时 `Tauri-EPO`/`yohaneowo` 会打包 5 个 `mattpocock/skills`，若直接写入会与 `parking-agents-manual` 现有目录链接（junction）冲突。

---

## 2. 9 个本地克隆标杆仓库全景对比矩阵

| 仓库（本地目录） | Stars | Orca Plugin (`orca-plugin.json`) | 覆盖宿主 | 上游同步机制 | 角色注册 (`poteto-agent`/`comment-sicko`) | `setup-pstack` 模型路由 | Benny / 重后端 | 最大亮点 | 最大短板 |
|---|---|---|---|---|---|---|---|---|---|
| `Tauri-EPO/pstack-orca` (`.references/Tauri-EPO-pstack-orca`) | 5 | **是**（v2, `trusted-worker`） | Claude, Codex, AGY, Cursor, Grok | 手动 `build-tree.mjs` + `--check` | 不写宿主目录，靠 `adapter/orca.md` 注入 worker spec | `<pstack>/pstack-models.md` + `orca agent models --json` | 不含 Benny；`cloud`→`worktree`，`/loop` 降级 | `LISTED` 显式放行 + `poteto-help` 动态目录 + 严格 `ino` 归属检查 + 最新 Orca v1.4+ adapter + `doctor.mjs` 字节比对 | 无 CI 自动同步；无 WSL；无 OMP/zcode；无跨插件协商 |
| `yohaneowo/pstack-orca-sync` (`.references/yohaneowo-pstack-orca-sync`) | 5 | **是**（v2, `trusted-worker`） | 同上 + **Windows/WSL 双端** | **每小时 GitHub Actions** + `orca-ide plugin validate` + 原子发版 | 同上 | 过时（仍称 Orca 无模型列表命令，读 Codex cache） | 不含 Benny | `targets.mjs` Windows/WSL 双端同步 + `revisions.json` 跨插件共享技能版本协商 + 状态栏实时版本 + 新增依赖检测 | `adapter/orca.md` 过时；`ownerOf()` 损坏 marker 误判 Bug；`openai.yaml` 正则扫全文 Bug |
| `posaune0423/pstack-orca` (`.references/posaune0423-pstack-orca`) | 19 | 否（Claude plugin + Gemini ext + Deno CLI） | Claude, Codex, Gemini, AGY, Orca Bots | **Deno 锁文件 + `HAND_WRITTEN` 上游 blob SHA 守卫** | 保留 `agents/*.md`（Claude 原生 + 其余内联） | `.pstack/models.json` + `orca agent models --json` + 预算缩放 | **原生 Orca Bot**（`--on slack.message` + NDJSON 幂等收据） | Benny 原生事件触发 + `orca-bot-layout.md` 源码级核查 + `HAND_WRITTEN` SHA 守卫 | 非 Orca Plugin；依赖 Deno；121 技能严重膨胀；518 行脆弱精确字符串替换 |
| `zhigang1992/pstack-orca` (`.references/zhigang1992-pstack-orca`) | 1 | 否（Pi package + shell 脚本） | Pi, Claude, Codex | 纯手工复制 + `rg` 清单 | 改为 `briefs/*.md`（失去 Claude 原生注册） | `~/.claude/rules/pstack-models.md`（硬编码 Magpie） | 降级为 15 分钟 cron 轮询 | `current` vs `new-child`（禁 `new-top-level`）worktree 决策矩阵极清晰 | 迁移半成品矛盾；硬编码个人 Magpie 模型与 macOS 路径 |
| `backnotprop/pstack` (`.references/backnotprop-pstack`) | 6,869 | 否（通用 `plugin.json` + `npx skills`） | Claude, Codex, Pi, AGY | 双分支 Git mirror（`upstream` → `main`）+ `codex-policy.py` | 保留 `agents/*.md` + 复制 `comment-sicko.md` | `~/.claude/rules/pstack-models.md` / `~/.agents/pstack-models.md` | 休眠 | 轻量、无侵入、上游同步极简（5 步 Git） | 无编译期校验、无 Orca 编排映射、手动同步 |
| `michael-denyer/pstack-claude` (`.references/michael-denyer-pstack-claude`) | 5,493 | 否（多宿主原生插件包） | **14+ 宿主**（含 Claude, Codex, AGY, **OMP**, Pi） | **三方合并 `sync.mjs` + `forks.json` + denylist + `generate.mjs --check` + CLI schema probe** | 按宿主差异化（Claude `pstack:` 命名空间；AGY 刻意排除 `agents/`；Pi RPC 子代理） | 按宿主分离 sheet + `SessionStart`/`before_agent_start` 注入 + UTF-16LE BOM 解码 | 含 `pi/orca-child.ts` 桥接 Orca 终端/worktree | 业界最强的确定性工程门禁（CLI schema probe + obligations 矩阵 + OMP 26 行扩展 + AGY 旧版额度策略） | 非 Orca Plugin；无 zcode；无 AI 语义升级 Skill |
| `ahmedbenaw/pstack` (`.references/ahmedbenaw-pstack`) | 132 | 否（Claude plugin + CF MCP） | Claude, Cowork, Codex, ChatGPT | 无（停留在 `0.15.2`） | 剥离 `is_background`，MCP 暴露文本角色 | `~/.pstack/models.md` | 无 | 揭示 Claude/Codex 版本键缓存陷阱 | 无同步管线，严重滞后上游 |
| `TheOnlyFusionCube/potetos-for-everyone` (`.references/TheOnlyFusionCube-potetos-for-everyone`) | 28 | 否（CLI + Python runner） | Claude, Pi, Codex, Gemini | 手工 + `lint_skills.py`（停留在 `0.15.30`） | 通用文本角色 | `.potetos/config.json` | Python worktree 并行 runner | 能力抽象契约（`observe`/`run`）与静态 Cursor 原语 linter | 滞后上游；`poteto-help` 仍残留 Cursor 链接；依赖 Python |
| `kkgogogo17/pi-pstack` (`.references/kkgogogo17-pi-pstack`) | 15 | 否（Pi extension） | Pi | 无（44 技能） | Pi 扩展 `discoverAgents()` + 自动注入绝对路径 | `~/.pi/agent/pstack/models.json` + `/setup-pstack` | Pi 子进程隔离 + bash 安全拦截 | Session journal 持久化 **Sticky Poteto Mode** + `pstack_sessions` | 仅限 Pi；无上游同步 |

---

## 3. 五大核心问题源码级拆解

### 3.1 Orca Plugin 协议与安装机制

1. **官方 CLI 与插件协议实证**（本机 `orca plugin --help`、`Tauri-EPO/orca-plugin.json:1-24`、`yohaneowo/orca-plugin.json:1-43`）：
   - Manifest 规范：`manifestVersion: 2`、`execution: "trusted-worker"`、`pluginApi: 1`、`engines: { "orca": ">=1.4.248" }`、`main: "main.mjs"`。
   - **关键机制（`Tauri-EPO/AGENTS.md:65`）**：必须在 `contributes.statusBarItems`（或 hooks）中声明条目，Orca 才会自动在启动和插件更新后拉起 worker 并执行 `activate()`；否则 worker 保持休眠。
   - 安装与门禁：本机已原生支持 `orca plugin validate . --json`（离线校验，退出码 `0/1/2/3`）与 `orca plugin install <owner/repo[@ref]> --approve <fingerprint>`。
2. **Stub + Marker 安装与自检架构**：
   - 将完整编译产物 `tree/` 落盘至单一 bundle 目录（如 `~/.pstack-orca/`），向宿主技能目录写入极薄的 `SKILL.md` stub（保留 frontmatter + 两步读取指针：先读 `docs/harness/orca.md`，再读完整 `SKILL.md`）以及归属标记文件 `.pstack-orca.json`。
   - **保留用户配置**：安装与卸载逐项遍历 `tree/`，永不删除 `<bundleHome>/pstack-models.md`（`Tauri-EPO/skill-placement.mjs:287-290`）。
   - **必须修复的社区 Bug**：
     - 采纳 `Tauri-EPO/skill-placement.mjs:67-74, 99-113` 的严格所有权校验（`lstatSync` 拒绝跟进 symlink/junction；`sameEntry()` 校验 `ino/dev`；损坏 JSON 视为用户自有绝不覆盖），避免 `yohaneowo/skill-placement.mjs:92-105` 将损坏 marker 误判为插件自有的 Bug。
     - 采纳 `Tauri-EPO/skill-placement.mjs:15, 230, 260` 的 `LISTED` 放行与 `poteto-help` 目录注入，且仅对 **YAML frontmatter** 匹配 `disable-model-invocation: true`（修复 `yohaneowo/skill-placement.mjs:181` 扫全文的 Bug）。
     - 采纳 `yohaneowo/targets.mjs:18-122` 的 Windows + WSL 探测模式（查注册表 `Lxss`、仅刷新 `--running` 发行版、UNC 写入 + POSIX stub 路径），以及 `VERSION.next` 原子重命名提交（`yohaneowo/skill-placement.mjs:303-307`）。
     - 采纳 `Tauri-EPO/scripts/doctor.mjs:58-139` 的字节级 stub/adapter/`openai.yaml` 漂移检测，叠加 `yohaneowo/scripts/doctor.mjs:80-97` 的缺失与跨插件版本检查。

### 3.2 统一 `adapter/orca.md` 适配层与 Benny 边界

| Cursor 原语 | 最佳社区实现与依据 | 仍存缺口 / 本仓改进点 |
|---|---|---|
| Subagent (`Task`) | `Tauri-EPO/adapter/orca.md:9-18,28-37`：产产物任务 → `orca orchestration worker-start --environment local --spec-file <f> --agent <a...> --worktree <current\|new-child>`；纯只读检索 → 宿主原生子代理或自执行；fan-out ≤ 4 路并结束当前 turn 等 `worker_done` | 合并 `zhigang1992/docs/routing.md:12-21` 的清晰 worktree 决策表（明确禁止 `--worktree new-top-level`）；`readonly: true` 仍需 prompt 约束 + 事后 `git status` 核验 |
| 跨厂商 Arena | `Tauri-EPO/adapter/orca.md:72-73,82`：按模型而非宿主名判厂商多样性，用 Orca fan-out 调度真跨厂商 worker | 吸收 `michael-denyer/agy-tools.md:48` 禁令：若单宿主仅有同厂商模型（如仅 Antigravity），诚实跳过 Phase C cross-judge，禁止用同厂商大小模型冒充 |
| `setup-pstack` 模型路由 | `Tauri-EPO/adapter/orca.md:80-85` + `posaune0423/scripts/model_setup.ts`：用 `orca agent installed --json` 与 `orca agent models --agent <id> --json` 实探本机可用模型；存储于 `<pstack>/pstack-models.md`（保留用户已选角色 + 预算缩放） | 结合 `michael-denyer/lib/model-sheet.mjs` 的零依赖 UTF-16LE/UTF-8 BOM 解码，规避 Windows PowerShell 编码坑 |
| `control-ui` / `control-cli` | `Tauri-EPO/adapter/orca.md:24-25`：优先项目 `verify-<app>`；Web 用 `orca-cli` 嵌入式浏览器，桌面用 `orca-computer-use`；CLI/TUI 用 Orca terminal（`--for exit`/`--for tui-idle`/`--screen`，禁 `tmux`） | 完整可用，直接吸收 |
| `deslop` / `cursor-team-kit` | `Tauri-EPO` 与 `michael-denyer` 均直接从 `cursor/plugins/cursor-team-kit` 打包 `deslop` | 与 `parking-agents-manual` 的 `simplify` / `pstack-unslop` 做好映射，不强制覆盖用户自有技能 |
| Transcript / 回溯 | `Tauri-EPO/adapter/orca.md:35,95`：`orca orchestration worker-read --source auto`、`orca agent read --json`、`orca search` | 补齐 5 宿主原生 transcript 路径对照表（参考 `michael-denyer`） |
| Worktree 清理 | `Tauri-EPO/adapter/orca.md:108-120`：`orca worktree list/ps --json` + `orca worktree rm --worktree "id:<repoId>::<path>" --delete-branch`，禁止 `git worktree remove --force` | 完整可用，直接吸收 |
| `/loop` | 社区全部仅映射 Claude `/loop` 或单轮提示 | **本仓可进阶**：在 Orca/AGY 宿主中说明可桥接 `schedule` 工具或维持显式降级 |
| **Benny 自动化** | `posaune0423/docs/benny-orca.md` + `scripts/bot_automations.ts` 证实 Orca 1.4.298+ 原生支持 `--on "slack.message in=<ch>"`、`--results-to thread`、`orca automations trigger-options` 预检、真实目录拷贝（`bot-own-skills.ts` 忽略 symlink） | 可作为独立可选模块（Wave 2 / Ticket #7 单独拍板），不阻塞 Wave 1 核心日常开发主链路 |

### 3.3 五大目标宿主落点与加载规范（本机实证）

| 目标宿主 | 技能读取目录（本机实证） | 推荐写入落点（防重复加载） | Agent 角色注册路径与格式 | 关键陷阱与对策 |
|---|---|---|---|---|
| **Claude Code** | 仅 `~/.claude/skills`（不读 `~/.agents/skills`，`agent-registry.mjs:280-281`） | `~/.claude/skills/<skill>`（stub） | `~/.claude/agents/{poteto-agent,comment-sicko}.md`（剥离 Cursor `model:`/`is_background:`） | `disable-model-invocation: true` 会阻断 `Skill` tool → `LISTED` 放行 + adapter 明确提示用 `Read`；不要建 `commands/` 防重复 |
| **Codex** | `~/.agents/skills` + `~/.codex/skills`（`agent-registry.mjs:310-314`） | `~/.agents/skills/<skill>`（共享目录，不双写 `~/.codex/skills`） | `~/.codex/agents/pstack-*.toml`（或项目 `.codex/agents/`） | Codex 忽略 `disable-model-invocation: true` → 必须为手动技能生成 `agents/openai.yaml`（`allow_implicit_invocation: false`）；禁止根目录与 `.codex-plugin/plugin.json` 共存 `plugin.json` |
| **Antigravity (`agy`)** | 直读 `~/.agents/skills` + `~/.gemini/config/skills`（私有遮蔽共享，`agent-registry.mjs:490-496`） | `~/.gemini/antigravity-cli/skills/<skill>` | `~/.gemini/config/agents/*.md`。Orca 内的产出型任务由 `worker-start` 派发 | 24 KB 截断限制 → adapter 明确提示 `read_file` 完整读取 `poteto-mode/SKILL.md`；`~/.gemini/config/` 受系统边界保护，模型表放 `<bundleHome>/pstack-models.md` |
| **oh-my-pi (`omp`)** | 直读 `~/.agents/skills`（`src/discovery/agents.ts:28-31`）+ `~/.omp/agent/skills` + `~/.claude/skills` | `~/.agents/skills/<skill>`（共享目录）+ 可选轻量 `~/.omp/agent/extensions/pstack-orca.mjs` | **必须写 `~/.omp/agent/agents/{poteto-agent,comment-sicko}.md`**（`src/task/discovery.ts:4-16` 证实 OMP 刻意跳过 `.claude/agents`！） | OMP `AgentDefinition`（`src/task/types.ts:288-323`）原生支持 `autoloadSkills: ["poteto-mode"]`，可直接硬约束子代理加载；用 `skill://` 避免 `restrictedFolders` 弹窗 |
| **ZCode** | 直读 `~/.agents/skills`（`zcode skills list` 实测 `(user/agents)`）+ `~/.zcode/skills`（双写会重复加载，`agent-registry.mjs:523-527`） | `~/.agents/skills/<skill>`（共享目录，不双写 `~/.zcode/skills`） | `~/.zcode/agents/{poteto-agent,comment-sicko}.md`（本机实测 YAML frontmatter：`name`, `description`, `color`, `model`, `thoughtLevel`, `injectAgentsMd: true`） | 社区 9 个仓库均为 0 支持，本仓需自研 ZCode 角色渲染器与实机验证 |

> **关键发现**：由于 Codex、Antigravity、OMP、ZCode **全部直读 `~/.agents/skills`**，技能 stub 实际上只需落盘 **2 个物理目录**（`~/.agents/skills` + `~/.claude/skills`），即可覆盖全部 5 个宿主且零重复加载！而真正需要按宿主差异化落盘的是 **Agent 角色注册层**（Claude `.md` / Codex `.toml` / AGY 显式跳过 / OMP `.md` 含 `autoloadSkills` / ZCode `.md`）与 **Codex `agents/openai.yaml` sidecar**。

### 3.4 上游持续同步 + AI 语义升级衔接机制

对比 9 个仓库后，最优同步架构是**融合 `yohaneowo` + `michael-denyer` + `posaune0423` 的确定性门禁，再叠加本仓独有的 AI 语义升级 Skill**：

1. **上游只读快照与锁文件（借鉴 `michael-denyer/tools/upstream.json` + `posaune0423/vendor/upstream.lock.json`）**：
   - 锁定 `cursor/plugins`（`pstack` + `cursor-team-kit/skills/deslop`）精确 commit SHA 与文件哈希，快照只读。
2. **确定性零依赖 `mjs` 编译器 + 四道门禁**：
   - 门禁 1（`posaune0423`）：`HAND_WRITTEN` / 声明式补丁绑定上游 blob SHA，上游一改即报漂移。
   - 门禁 2（`michael-denyer`）：`forks.json` 显式登记所有受管差异 + Cursor 专属原语 denylist 扫描（拦截新增未映射的 `.cursor/`、`/loop`、`api2.cursor.sh`、新 `cursor-team-kit` 依赖）。
   - 门禁 3（`yohaneowo`）：链接与跨技能引用完整性检查 + `orca plugin validate . --json` + 沙箱 `install` / `doctor.mjs` 冒烟。
   - 门禁 4（`Tauri-EPO`）：`--check` 幂等校验，保证编译输出与规则集严格一致。
3. **AI 语义升级 Skill（本仓核心创新）**：
   - 当确定性同步检测到上游新增 Cursor 原语、修改 `HAND_WRITTEN` 源文件、或新增 playbook/skill 语义变更时，触发 `upgrade-pstack-upstream` Skill。
   - 该 Skill **禁止手改编译输出**；只允许读取上游 diff，提出并修改 `adapter/orca.md`、映射表、补丁规则或 `forks.json`，随后重跑确定性编译器与四道门禁验证通过。

### 3.5 与 `parking-agents-manual` 冲突治理

1. **不打包 `mattpocock/skills`（或严格默认跳过外部已装目录）**：
   - `Tauri-EPO` 和 `yohaneowo` 打包 5 个 `mattpocock/skills`（`grilling`、`writing-for-agents`、`diagnosing-bugs`、`research`、`wizard`），但本机 `parking-agents-manual` 已管理全套 `mattpocock-skills`（含 `wayfinder`、`grilling` 等）以及 `tdd`/`teach`/`unslop`/`simplify`/`playwright-cli`。
   - **治理策略**：
     - (a) 严格遵循 `Tauri-EPO` 的 `lstatSync` 非 symlink/非自有 marker 不覆盖铁律：`pstack-orca` 遇到 `parking-agents-manual` 的 junction 或其他插件目录时自动跳过并在 `doctor.mjs` 中清晰报告 `external/managed-by-other`，绝不破坏用户现有技能。
     - (b) 对 `tdd`/`teach`/`unslop` 继续保留重命名隔离（`pstack-tdd`/`pstack-teach`/`pstack-unslop`）或在安装器中提供冲突策略开关，避免与 `parking-agents-manual` 同名技能撞车。
     - (c) 待 Wave 1 验收通过后，再从 `parking-agents-manual` 移除旧 `skills/third-party/pstack` 重复源，完成单一数据源切换。

---

## 4. 对 Q7（起手架构）与 Q8（Wave 1 验收标准）的证据化建议

### Q7 建议：选 A — 自研干净独立 Orca Plugin 仓（吸收 4 家标杆最优设计，不 Fork 任何单一仓库）
- **证据依据**：
  1. 没有任何社区仓库同时具备「Orca Plugin v2 + 5 宿主（含 OMP/ZCode）+ 宿主原生 Agent 注册 + 编译型双引擎（含 AI 语义升级 Skill）」。
  2. Fork `Tauri-EPO` 需推倒重写共享目录去重（避免 AGY `~/.gemini/config/skills` 遮蔽）、重做 OMP/ZCode 与 `parking-agents-manual` 冲突治理，且需剥离其打包的 5 个 `mattpocock/skills`。
  3. Fork `yohaneowo` 除上述问题外，还需修复 `adapter/orca.md` 过时内容、`ownerOf()` marker Bug 与 `openai.yaml` 全文匹配 Bug。
  4. 本仓 `parkth1026/pstack-orca` 已初始化，且 9 个标杆仓已完整克隆在 `.references/` 随时可逐模块精确借鉴（`Tauri-EPO` 的 `orca-plugin.json`/`doctor.mjs`/`LISTED`/`adapter/orca.md`、`yohaneowo` 的 `targets.mjs` WSL 逻辑、`michael-denyer` 的 `upstream.json`/`forks.json`/OMP/AGY 避坑、`posaune0423` 的 `HAND_WRITTEN` SHA 守卫）。

### Q8 建议：选 A — 分两波交付，Wave 1 跑通「核心双引擎 + 5 宿主安装/角色注册/体检 + Claude/Codex/AGY 实机 + AI 升级演练」，Wave 2 补 OMP/ZCode 实机与 Benny/Orca Bot
- **证据依据**：
  1. 技能 stub 仅需写 2 个物理目录（`~/.agents/skills` + `~/.claude/skills`），因此在 Wave 1 一次性把 **5 宿主的安装、角色注册（含 OMP/ZCode 模板）、`doctor.mjs` 体检与自动化单测** 全部交付成本极低且架构一致。
  2. 实机端到端验收方面：Claude Code、Codex、Antigravity（当前会话宿主）在 Orca 内链路最成熟，Wave 1 先闭环 3 宿主实机 + 1 次完整上游升级演练；OMP（含可选 `before_agent_start` 扩展）、ZCode 实机与 Benny Orca Bot 放 Wave 2（或若用户希望 Wave 1 直接把 5 宿主全部实机跑通，也可直接选 B）。
