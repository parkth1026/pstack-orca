# Goal Contract: 把 pstack-orca 重构为聚焦 Orca 原生多 Agent CLI 编排与纯 Markdown 薄角色注入的极简插件架构

- Status: Ready
- Target: G:/GIT/AI_WorkFlow/pstack-orca（独立干净重构分支）
- Updated: 2026-12-23

## 原始请求

> 请你彻底反思一下 我们现在 整体 pstack-orca 方案 是否 足够 做的干净直接。 而不是 做了一堆 屎山判断。
>
> 理论上 你只要理解了 peteto mode 的精髓 就应该 可以 通过 orca 去调用 多agent-cli 跟 custom-agent的注入 。 这件事应该是非常顺 且直接的。
>
> 如果 做的非常绕就说明你想的不对 。
>
> 回到 核心需求 我们开始 /workflow-interview

## 目标

把 `pstack-orca` 重构为聚焦 Orca 原生多 `Agent CLI (代理命令行工具)` 编排与纯 Markdown 薄角色注入的极简插件架构，废弃重型控制面与旧独立包管理路线，让用户在 Orca 中直接通过原生命名空间与 `--spec-file` 顺畅运行 `/poteto-mode`、`/interrogate` 与 `/arena`。

## Why

- 现有 `pstack-orca` 在 `tree/` 以外累积了 5,473 行适配代码（含 1,109 行 stub/事务锁安装器、1,071 行模型/预算/冷却路由引擎、5 模式正则编译器与 7 步派工审讯链），远超上游纯 Markdown `poteto-mode` 本体（110 行），造成高认知负荷与运行期误拦截。
- 重构后，安装退化为带逐文件 SHA-256 清单与符号链接防护的纯 Markdown 直放，派工退化为精简映射表（约 100–115 行，硬上限 <= 120 行，含 4 条真实 Orca 防踩坑硬规则与 6 组非派工 Cursor 映射）加一次 `orca orchestration worker-start` 与真实产物验收，同时通过状态栏版本号与独立上游同步 CI 补齐长期运维体验。

## 范围

做什么：
1. 重建上游同步脚本与纯净 `tree/`（固定 `pstack 0.15.51` / 提交 `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`，完整 61 技能至少 163 文件，零旧控制面引用），并在同步目标的 `poteto-mode/` 内随附 `worker.md`、清洗后的 `poteto-agent.md`、`comment-sicko.md` 与 `orca.md`；同时完成 3 项构建期完整性处理：在命中 Cursor 专有机制的全部 `SKILL.md`（16 个独立 Cursor 依赖技能及 `poteto-mode`）的 H1 标题下注入 1 行 ../poteto-mode/orca.md 入口指针，确保直接调用 `/arena`、`/interrogate`、`/swarm`、`/no-comments`、`/how`、`/recall`、`/create-verification-skill` 等技能时自动生效 Orca 规则；将 setup-pstack/SKILL.md 改为轻量 Orca 版本（补标 `disable-model-invocation: true`，引导打开 Orca 侧栏 `pstack setup` 面板或编辑 `~/.config/pstack-orca/config.json` 3 字段配置，不再写入旧 Cursor 模型规则文件，并保留第 7、8 步验证技能可选引导）；将上游 `docs/guide/*.md` 随树打包进 `poteto-help/references/guide/`，重写 poteto-help/SKILL.md 的 9 条上两级越界相对链接（保证零相对链接逃出 `skills/`），并更新其 `Get set up` 小节为 Orca 配置步骤。
2. 新增纯文件直放安装器，仅将 Claude Code、Codex、Antigravity CLI 作为一等安装宿主（其余 Orca 已安装 CLI 仅作为 `--agent` 透传目标）；写入 `~/.agents/skills/`（Codex 与 Antigravity 共享 1 份副本）、`~/.claude/skills/`（勾选 Claude 时）；对 `poteto-mode`、`interrogate`、`poteto-help` 3 个入口技能剥离 `disable-model-invocation: true`，并将其余手动 pstack 技能索引拼入同步后 poteto-help/SKILL.md 的 frontmatter `description` 以防 Antigravity 隐藏技能；为其余 57 个手动技能（61 减去 3 个入口技能与 `deslop`，含改为手动的 `setup-pstack`）生成 Codex agents/openai.yaml（`allow_implicit_invocation: false`）；向三端原生角色目录（`~/.codex/agents/*.toml`、`~/.gemini/config/agents/*.md`、`~/.claude/agents/*.md`）写入角色文件，且渲染三端原生角色与随附 poteto-mode/poteto-agent.md 时强制剥离 Cursor 专有的 `model:` 与 `is_background:` frontmatter 字段、将 `~/.cursor/plugins/` 回退查找路径重写为当前宿主已装 `skillsDir`，并输出各端合法 schema（Claude `.md`、Codex `.toml` 含 `developer_instructions`、Antigravity `.md` 含 `mainAgent: true`、`subagent: true`、`tools`）；将 3 字段分工配置与逐文件 SHA-256 归属清单持久化到独立路径 `~/.config/pstack-orca/config.json`。
3. 实现非受管与用户已改动文件保护（含 `lstat` 拒跟符号链接与大小写不敏感路径真实身份判定）、单宿主对称移除（共享目录按引用计数保护）、双旧版目录残留检测与显式确认清理（`~/.parkth1026-pstack-orca`、`~/.pstack-orca` 及旧 marker 文件），以及 Orca 插件 `activate` 时的未改动清单自动重同步。
4. 用约 100–115 行精简 Orca 适配说明（硬上限 <= 120 行）替换 7 步脚本派工仪式：主会话直接按 `~/.config/pstack-orca/config.json` 的 3 字段（`worker`、`reviewers`、`judge`）调用 `orca orchestration worker-start`，省略 `--model`/`--effort` 沿用 Orca Settings > Agents 默认配置；`--spec-file` 首行固定绝对 `worker.md` 路径，按角色注入指令；Arena Phase C 派发裁判前对 `judge: "auto"` 执行两步确定性跨厂商校验（修复实机 `orca agent models --agent claude --worktree current --json` 返回 `listingNamesConfiguredModel: false` 且全量模型 `isDefault: false` 导致误阻断的问题）：第一步，若目标 CLI 的 `models` 全部属于同一已知厂商（如 `claude` 全为 Anthropic、`codex` 全为 OpenAI），直接确定为该厂商而不依赖 `isDefault: true`；第二步，若目标 CLI 为多厂商目录（如 `antigravity`、`opencode`、`dsh`），仅当 `listingNamesConfiguredModel === true` 且唯一 `isDefault === true` 模型厂商已知并异于主会话时放行，否则明确停止并提示用户显式指定 `judge`（必要时含模型）；保留 4 条 Orca 实战防踩坑硬规则（Claude Code 禁用内置 Skill 工具调用手动技能、只读审查/裁判在 spec 声明禁改并在回收时执行 `git status` 核验、多 Worker 扇出先 `orca orchestration run-create` 归组并用 `orca orchestration worker-read --source auto` 核对原输出、子 worktree 统一用 `orca worktree rm` 清理且启动失败执行 `worker-release`），并补齐 6 组非派工 Cursor 映射：
   - `control-ui` / `control-cli`：优先使用项目 `verify-*` 技能，其次使用 Orca 内置 `orca-cli`（嵌入式浏览器 / 终端）与 `orca-computer-use`。
   - 项目级生成技能（`.cursor/skills/`）：写入 `.agents/skills/`（同时使用 Claude Code 时补写 `.claude/skills/` 轻指针/镜像）。
   - 工作区对话记录（`agent-transcripts/`）：使用 `orca orchestration worker-read --source auto`、`orca worktree ps --json` 加 `orca agent read` 或当前工作区宿主本地记录，禁止跨项目扫描。
   - `environment: "cloud"` / `cloud_base_branch` / `resume` / `file_attachments`：分别映射为 `--worktree new-child --name ... --base-branch ...`、`orca orchestration send --to dispatch:...` 与在 `--spec-file` 中列出绝对路径。
   - `worktree-cleanup` 安全覆盖：统一使用 `orca worktree list`、`orca worktree ps` 与 `orca worktree rm`，禁止调用 `git worktree remove --force` 或执行 `worktree-audit.sh` 的 Cursor 对话扫描。
   - `create-skill` / `/loop` / Cursor 独占降级与 Windows 脚本提示：按 `authoring-a-skill` 直接起草 `SKILL.md`；`/loop` 映射为宿主原生循环（Claude `/loop`、Antigravity `schedule`）或单轮推进并给出续跑指令；Cursor Automations / Bugbot 服务端触发标一行 `Skipped in Orca` 后继续；备注 Windows 下通过 `bun`（`watch-pr`）、`bash`（`log.sh`）或 `node --disable-warning=ExperimentalWarning`（`statechart.ts`）调用内嵌脚本。
5. 精简 `main.mjs` 与 Orca 侧栏面板为 5 个请求接口（`status`、`sync`、`remove`、`save-routing`、`cleanup-legacy`），去掉私有 Claude 开关、模型回退排序编辑器与中断恢复按钮；同时在插件激活与每次安装/移除/清理后通过 `statusBar.update` 在状态栏直接展示当前已装版本或未安装提示。
6. 新增零运行期侵入的上游自动同步 CI（见 D-07），支持定时与手动触发跟踪 `cursor/plugins` 上游 `pstack` 更新并自动执行确定性校验与测试。

不做什么：
1. 不做无 Orca 独立管理 CLI、不维护 47 端 `portableRoots` 映射表、不继续推进旧 `#13` / `#19` 重型包装与 12-PR 独立路线（普通终端直接读取已落盘的纯 Markdown 与原生 `agents/`）。
2. 不保留运行期审计与审讯脚本、不保留 9 角色模型表、预算档位缩放、429 冷却状态机与 `@cursor`/`@claude` 规则同步。
3. 不做 `CLAUDE_CONFIG_DIR` 私有隔离目录，不自动迁移旧 `.hosts.json` 或 `pstack-models.md`。
4. 执行与验收阶段绝不修改用户本机真实主目录（`~/.parkth1026-pstack-orca`、`~/.pstack-orca`、`~/.agents`、`~/.claude`、`~/.codex`、`~/.gemini`、`~/.config/pstack-orca`），不覆写 `feature/parking-dev` 原有未提交改动与历史 `2026-12-16-*` 契约原件。

## 强约束

1. **确认版对照物不可修改**：`../2-prototype/behavior.md`、`../2-prototype/api-mock.md`、`../2-prototype/example-run.md`、`../2-prototype/mock.html`、`../2-prototype/diagram.html` 均为锁定规格源；执行 Agent 改的是产品代码，严禁修改任何确认版对照物。
2. **模块删除与依赖不变式**（源自 `../2-prototype/diagram.html` 架构增量图）：重构后仓库不再包含也不再依赖以下旧控制面与重型安装模块：
```text
skill-placement.mjs
portable.mjs
claude-settings.mjs
adapter/isolation.mjs
adapter/codex.md
adapter/claude.md
adapter/antigravity.md
runtime/check.mjs
runtime/models.mjs
runtime/worker.mjs
runtime/dispatch.mjs
runtime/evidence.mjs
runtime/lock.mjs
runtime/integrity.mjs
runtime/shared.mjs
runtime/execution.mjs
scripts/legacy-audit.mjs
scripts/migrate-legacy.mjs
scripts/doctor.mjs
scripts/place.mjs
scripts/check-grok-isolation.mjs
scripts/verify-host-isolation.mjs
test/formal/InstallLock.tla
.agents/skills/verify-deploy-lock/SKILL.md
```
3. **6 条核心行为不变量**（源自 `../2-prototype/behavior.md` 不变清单）：
   - 上游方法论正本固定 `pstack 0.15.51`（提交 `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`），不分叉改写，保留提交前 `deslop` / `no-comments` 规则。
   - `orca-plugin.json` 的 `id` 保持 `parkth1026-pstack-orca`。
   - 非受管文件与用户手动改动过的受管文件永不被覆盖或误删，且安装、更新与卸载全程使用 `lstat` 拒跟符号链接并校验大小写不敏感路径真实身份。
   - Orca Settings > Agents、宿主全局主配置（`~/.claude/settings.json`、`~/.codex/config.toml`）、环境变量以及 Grok/Cursor 官方目录严格只读。
   - 离线通知重试样例对比输出与退出码逐字节保持原样。
   - 重构在独立干净分支推进，历史 `2026-12-16-*` 契约原件与 `feature/parking-dev` 当前工作区改动保持原样；所有自动化测试与实测都在隔离临时目录运行，绝不触碰本机真实 `$HOME`。
4. **面板复刻精度口径**：按 Round 4 裁决（`Q-AC2=A`），界面验收执行**状态级 + 结构对照**（orca plugin validate/check/test ./ui + 5 handler 与 3 状态断言），不要求 HTML 逐像素视觉回归。
5. **真实使用级 CLI 验收三件套防护**：
   - **尺子锁定**：锁定验收脚本 `.aes-workflow/grilling/2026-12-22-pstack-orca-core-redesign/3-contract/verification/verify-redesign.mjs` 声明不可修改；执行 Agent 改的是产品，不是尺子。
   - **判定协议**：自动化验收脚本须连续 3 次运行全部通过才算过；若首跑红、次跑绿则判为 flaky，不许当作通过也不许盲目重试消红，须按隔离与上报流程单列交付报告。
   - **禁改清单**：严禁通过增加 sleep、无条件 retry、skip 用例、放宽断言条件或伪造输出让验收变绿。

## 自主边界

不用问，直接定：
- 重构后约 400 行核心代码的内部文件拆分、函数命名、辅助模块组织与 CLI 文本输出细节（满足已确认报文与行为前提下）。
- 单元测试文件拆分、隔离临时目录清理方式、测试断言风格与辅助夹具构造。
- 插件面板在满足 `../2-prototype/mock.html` 状态与信息结构前提下的原生 Orca UI 组件排布与文案微调。
- 面向外部同步与 README / CHANGELOG / CONTRIBUTING 文档的瘦身更新。

必须停下来问：
- 修改 `../2-prototype/api-mock.md` 锁定的 5 个 handler 名称、6 个错误码闭集或 `~/.config/pstack-orca/config.json` 顶层字段结构。
- 新增外部 npm 运行时依赖或引入新的守护进程/锁机制。
- 触碰用户本机真实 `$HOME` 目录、修改 `feature/parking-dev` 原件、或发起超过已授权 1 次的额外真实跨 CLI 模型调用。
- 更改一等宿主列表（Claude Code / Codex / Antigravity CLI）或删减已锁定的 Antigravity 原生 `~/.gemini/config/agents/*.md` 支持。

## 读什么

- 行为对照表与不变清单：[behavior.md](../2-prototype/behavior.md)
- 配置文件与 5 个插件接口报文契约：[api-mock.md](../2-prototype/api-mock.md)
- 命令行输出与跨 CLI 派工示例：[example-run.md](../2-prototype/example-run.md)
- 侧栏面板交互与 3 状态原型：[mock.html](../2-prototype/mock.html)
- 架构增量与模块删除拓扑图：[diagram.html](../2-prototype/diagram.html)
- 仓库协作与插件校验指引：`AGENTS.md`、`CONTRIBUTING.md`、`orca-plugin.json`、`tree/VERSION`
- 离线回归样例（用于 AC-001 锚点与 AC-004 隔离副本实测）：根目录下的 `/examples/notification-retry/repro.mjs` 与 `/examples/notification-retry/notify.mjs`
- 上游只读基线副本（本机只读参考）：根目录下的 `/.references/upstream`（`cursor/plugins` 提交 `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`）

## 要落盘的东西

- D-01: `scripts/build-tree.mjs` 与重建后的 `tree/`：从固定上游 `a0ddd1a6` 确定性生成零 `check.mjs` / `models.mjs` 引用的 61 技能（至少 163 文件）纯净树，在命中 Cursor 专有机制的 16 个独立技能及 `poteto-mode` 的 `SKILL.md` H1 下注入 `../poteto-mode/orca.md` 指针，改写 `setup-pstack/SKILL.md` 为 Orca 轻量版（标 `disable-model-invocation: true` 并指向 `~/.config/pstack-orca/config.json`，保留第 7、8 步引导），打包 `docs/guide/*.md` 至 `poteto-help/references/guide/` 并修复 `poteto-help/SKILL.md` 全部 9 条越界相对链接与 `Get set up` 小节，支持 `--check` 校验。
- D-02: `scripts/install.mjs`：纯文件直放安装器与 CLI（`status` / `sync` / `remove` / `save-routing` / `cleanup-legacy`），管理独立配置 `~/.config/pstack-orca/config.json`、逐文件 SHA-256 清单、`lstat` 拒跟符号链接与大小写不敏感路径真实身份防护、剥离 3 个入口技能 `disable-model-invocation: true` 并在同步后 `poteto-help/SKILL.md` 的 `description` 内保留手动技能索引、生成 57 个 Codex `agents/openai.yaml`、清洗并渲染三端原生 `agents/` 与 `poteto-mode/poteto-agent.md`（剥离 `model:`/`is_background:` 并重写 `~/.cursor/plugins/` 路径，输出各端合法 schema）、双旧版目录清理与单文件原子写。
- D-03: `adapter/orca.md`：约 100–115 行（硬上限 <= 120 行）极简 Orca 编排映射表，含统一 `worker.md` 首行绝对路径模板、`poteto-agent`/`comment-sicko` 注入规则、默认省略 `--model`/`--effort`、`judge: auto` 两步确定性跨厂商校验、4 条实战防踩坑硬规则（Claude Code 禁用内置 Skill 工具调用手动技能、只读 Worker 禁改声明加回收 `git status` 核验、`run-create` 归组加 `worker-read --source auto` 查原输出、`orca worktree rm` 清理加失败 `worker-release`），以及 6 组非派工 Cursor 映射（`control-ui`/`control-cli`、`.agents/skills/`、工作区 transcripts、`new-child`/`base-branch`/`orchestration send`、`worktree-cleanup` 安全覆盖、`create-skill`/`/loop`/`Skipped in Orca` 及 Windows 脚本提示）。
- D-04: `main.mjs` 与 `ui/panel.tsx`：收敛为 5 个 handler 与 3 状态侧栏面板，在 `activate` 时自动重同步未改动清单文件，并通过 `orca.host.call('statusBar.update', ...)` 在状态栏直显当前已装版本号（约 10 行）。
- D-05: `test/*.test.mjs`：覆盖安装/卸载/保护（含符号链接拒跟与大小写路径防护）/双旧清理/中断幂等/激活自同步、5 handler 接口、状态栏版本号更新与 `judge: auto` 两步跨厂商确定性校验单测套件（覆盖单厂商 `isDefault: false` 如 `claude` 正常放行，以及多厂商目录 `listingNamesConfiguredModel` / `isDefault` 未知或同厂商阻断）。
- D-06: `artifacts/workflow-interview/2026-12-22-pstack-orca-core-redesign/runs/ac004-e2e-receipt.md`：在隔离副本上完成 1 次真实跨 CLI `/poteto-mode` 端到端实测的完整回执（含 `dispatchId`、`--spec-file` 原文、启动参数确认无 `--model`/`--effort`、`git diff`、`comment-sicko` 清理记录与修复前后 `repro.mjs` 输出和退出码）。
- D-07: `.github/workflows/sync-upstream.yml`：独立上游自动同步 CI 工作流，支持 `schedule` 定时与 `workflow_dispatch` 手动触发，限定 `parkth1026/pstack-orca` 主干运行，自动拉取 `cursor/plugins` 最新 `pstack` 提交并执行 `scripts/build-tree.mjs`、`--check`、单测与隔离目录安装验证，零运行期代码侵入。

## 验收条件

- AC-001: 重建后的上游技能树包含完整 61 个技能（至少 163 文件）且零旧控制面引用，独立 Cursor 依赖技能均在 H1 下含 ../poteto-mode/orca.md 指针，setup-pstack/SKILL.md 已改为标有 `disable-model-invocation: true` 且指向 `~/.config/pstack-orca/config.json` 的轻量 Orca 版，poteto-help/SKILL.md 零上两级越界断链且已打包 references/guide/01-setup.md；强约束清单中的 24 个旧重型模块与 TLA+ 模型全部删除，D-03（adapter/orca.md）简洁（<= 120 行）无旧脚本引用且包含全部 4 条 Orca 防踩坑硬规则与 6 组非派工 Cursor 映射（含 Windows 脚本提示）；D-07 上游自动同步工作流已落盘且结构正确（含定时与手动触发、`parkth1026/pstack-orca` 仓库守护与 `build-tree.mjs --check`），上游确定性检查与离线通知重试回归锚点均通过。
  - Verify: [A] `node .aes-workflow/grilling/2026-12-22-pstack-orca-core-redesign/3-contract/verification/verify-redesign.mjs --check=ac1` → 退出码 0（连续 3 次通过）
- AC-002: 在隔离临时 `HOME` 真实执行纯文件直放安装 CLI，完整覆盖只读 `status`、三端 `sync`（含 `poteto-mode/` 随附 4 文件、3 个入口技能剥离 `disable-model-invocation: true` 且 `poteto-help` `description` 保留手动技能索引、Codex 57 个 `openai.yaml` 策略、三端原生角色与 poteto-mode/poteto-agent.md 已剥离 `model:`/`is_background:` 并重写 `~/.cursor/plugins/` 且符合各端 schema、逐文件 SHA-256 清单）、非受管与用户已改动文件保护、`lstat` 符号链接拒跟与大小写不敏感路径防护、单宿主对称 `remove` 引用计数、双旧版目录残留阻断与 `cleanup-legacy --confirm` 清理、以及仓库全量单元测试通过。
  - Verify: [A] `node .aes-workflow/grilling/2026-12-22-pstack-orca-core-redesign/3-contract/verification/verify-redesign.mjs --check=ac2` → 退出码 0（连续 3 次通过）
- AC-003: Orca 插件保持 `parkth1026-pstack-orca` 标识并通过官方 validate / check / test ./ui 三项校验，按状态级与结构对照匹配 `../2-prototype/mock.html` 与 `../2-prototype/api-mock.md`（仅保留 5 个 handler、移除旧模型回退与中断恢复 UI，并在 `main.mjs` 实现 `statusBar.update` 状态栏版本展示）。
  - Verify: [A] `node .aes-workflow/grilling/2026-12-22-pstack-orca-core-redesign/3-contract/verification/verify-redesign.mjs --check=ac3` → 退出码 0（连续 3 次通过）
- AC-004: 在隔离临时副本上跑通 1 次真实跨 CLI `/poteto-mode` 端到端派工闭环（主会话复现 `repro.mjs` 退出码 1 → 不传 `--model`/`--effort` 调一次 `orca orchestration worker-start` 注入 `poteto-agent` 修复 `notify.mjs` → 调 `comment-sicko` 清理注释 → 主会话复核 `git diff` 并复跑 `repro.mjs` 退出码 0，全程零 `check.mjs`/`models.mjs`），完整回执落盘至 D-06；且 `judge: auto` 两步确定性跨厂商校验单测（覆盖单厂商 `isDefault: false` 目录如 `claude`、以及多厂商目录 `listingNamesConfiguredModel` / `isDefault` 未知与同厂商阻断）通过。
  - Verify: [C] 使用隔离临时副本按 `../2-prototype/example-run.md` 场景 3 执行 1 次真实跨 CLI 派工并把 `dispatchId`、`--spec-file` 原文、启动参数、`git diff`、`repro.mjs` 前后退出码（1→0）写入 D-06 供复核；[A] `node .aes-workflow/grilling/2026-12-22-pstack-orca-core-redesign/3-contract/verification/verify-redesign.mjs --check=ac4-unit` → 退出码 0

## 交付后人工复核

- 在交付完成后，由用户本人在真实工作电脑主目录执行一次“旧版残留清理 → 同步三端新版 → 在 Orca 新会话运行 `/poteto-mode`”确认真实使用手感 — 证据：D-02、D-04、D-06

## 访谈记录

### 第 1 轮（需求访谈：定位、治理、路由与共存边界）

| 定了什么 | 档 | 为什么这么定 | 用户 |
| --- | --- | --- | --- |
| 保留上游 `pstack 0.15.51` 核心工作流与角色正文不分叉，只做 Orca 适配层 | 默认 | 目标是用 Orca 顺畅跑出 `poteto-mode` 精髓，不改写上游方法论 | 未反对 |
| 跨 CLI Worker 通过 `--spec-file` 注入角色指令，同 CLI 局部子代理复用原生 `agents/` | 默认 | 本机实测 Orca 1.4.314 CLI 无 `--custom-agent` 参数 | 未反对 |
| 从干净分支推进本次重构，保留当前 `feature/parking-dev` 未提交改动和历史契约原件 | 默认 | 保留回滚与对照依据，不覆盖个人现有安装 | 未反对 |

| 问题 | 候选（带当时给的百分比） | 推荐 | 用户选了 |
| --- | --- | --- | --- |
| Q1 产品定位与历史包袱怎么切？ | A 聚焦 Orca 原生编排，彻底重写精简核心，废弃 `#13`/`#19` 重型路线 60% / B Orca 与无 Orca 双一等支持但重写极简版 25% / C 保留现行安装器与 `#13`/`#19` 底盘只做运行时瘦身 15% | A，砍掉 12-PR 独立包管理包袱回到核心定位 | A |
| Q2 运行时委派与角色注入采用什么治理模型？ | A 纯薄角色注入 + 产物验收，零运行期审计脚本 65% / B 极简派发封装 + 启动回执核对 25% / C 保留运行期强校验链仅修缺陷 10% | A，用真实 diff 与测试替代 7 步审讯仪式 | A |
| Q3 模型与 Agent CLI 的路由配置做到哪一层？ | A 纯 CLI 级 3 字段配置，彻底删掉模型路由与预算引擎 65% / B 3 字段 CLI 配置 + 保留 429 冷却回退 25% / C 保留完整 9 角色模型路由与预算体系 10% | A，把模型与推理强度归还 Orca Settings > Agents | A |
| Q4 Grok 与 Claude Code 共享 `~/.claude/` 的冲突如何处理？ | A 简单开关与文档提示，不做私有 `CLAUDE_CONFIG_DIR` 强隔离 50% / B 轻量隔离 35% / C 硬性零冲突严格隔离 15% | A，消除私有目录与环境变量复杂度 | A |

### 第 2 轮（需求访谈：交付形态、旧版残留、实测授权与宿主范围）

| 问题 | 候选（带当时给的百分比） | 推荐 | 用户选了 |
| --- | --- | --- | --- |
| Q5 纯 Markdown 技能和 2 个原生角色怎么交付给用户？ | A 保留极简 Orca 插件面板 + 纯文件直放脚本同步到用户全局目录 60% / B 纯 CLI 安装脚本砍掉侧栏面板 25% / C 只装单项目 `.agents/skills/` 15% | A，兼顾 Orca 图形体验与极简文件同步 | A |
| Q6 对老用户现存旧版与 stub 残留怎么处理？ | A 轻量旧标记检测与清理提示，不做自动状态迁移 65% / B 自动原地替换为纯 Markdown 25% / C 完全不检测仅文档说明 10% | A，避免复杂迁移状态机且防止新旧混跑 | A |
| Q7 本次重构的验收标准与真实模型调用授权怎么定？ | A 自动门禁全绿 + 授权 1 次真实跨 CLI 端到端实测 60% / B 仅自动门禁 + 模拟派发 25% / C 三端成环互派各 1 次 15% | A，用最小真实成本验证 50 行 `orca.md` 可执行性 | A |

| 定了什么 | 档 | 为什么这么定 | 用户 |
| --- | --- | --- | --- |
| 一等安装宿主锁定为 Claude Code、Codex、Antigravity CLI 三端，其余 Orca CLI 仅作 `--agent` 透传 | 确认 | 三端分属三家不同厂商，完整覆盖多端审查与裁判闭环，去掉 47 端维护负担 | 同意 |

### 第 3 轮（对照物联合复审：Codex 只读审查与 Antigravity 角色策略）

- 展示物与修订：v1 对照物经 Codex 只读审查（对照 10 个同类仓库与本机目录）检出 5 项缺口，修订为确认版 5 份对照物（独立配置目录 `~/.config/pstack-orca/config.json` 并检测双旧目录、保留 `LISTED` + Codex openai.yaml 与 `poteto-help` 索引、163 文件纯净树 + 逐文件 SHA-256 清单 + 激活自同步、`judge` 默认 `auto` 动态跨厂商与统一 `worker.md` 首行模板）。

| 问题 | 候选（带当时给的百分比） | 推荐 | 用户选了 |
| --- | --- | --- | --- |
| P1 Antigravity 端如何处理 `custom-agent`（`poteto-agent` / `comment-sicko`）？ | A 跳过写 `~/.gemini/config/agents/*.md` 规避历史 4 倍计费 65% / B 仍然写入 `~/.gemini/config/agents/*.md` 保留原生自定义子代理 35% | A（基于历史 issue 风险提示） | B（推翻推荐）。原话：那个X4计费现在已经过时了，应该。你正常用就行了，应该是，现在不会有4倍的计费了。 |

| 定了什么 | 档 | 为什么这么定 | 用户 |
| --- | --- | --- | --- |
| 采纳 Codex 审查其余 4 项修补并结合 `P1=B` 锁定全部 5 份确认版对照物 | 确认 | 消除 `~/.pstack-orca` 撞车、Codex 上下文污染与 163 文件卸载漏删风险 | 确认采纳 |

### 第 4 轮（验收口径、mock 复刻精度与交付后人工复核）

| 问题 | 候选（带当时给的百分比） | 推荐 | 用户选了 |
| --- | --- | --- | --- |
| Q-AC1 AC-001 与 AC-002 采用哪种验证途径？ | A `[A]` 静态残留检查 + `build-tree --check` + 隔离临时 HOME 真实执行 `install.mjs` 全场景与单测 65% / B `[A]+[B]` 再固化目录与报文黄金快照 25% / C 仅内存 mock 单测 10% | A，真实执行 CLI 且零夹具漂移负担 | A |
| Q-AC2 对照界面 `mock.html`，AC-003 的复刻精度口径怎么定？ | A 状态级 + 结构对照（`[A]` orca plugin validate/check/test ./ui + 5 handler 与 3 状态断言） 65% / B 双轨判定（A + 人工核对截图） 25% / C 像素级视觉回归对照 10% | A，Orca 原生组件面板不适合 HTML 逐像素比较 | A |
| Q-AC3 AC-004 真实跨 CLI 派工的验收深度怎么定？ | A `[C]` 1 次真实跨 CLI 端到端闭环实测 + 留存回执 65% / B 连续 3 次真实跨 CLI 实测 25% / C 仅离线模拟 Orca CLI 10% | A，落实 Round 2 已授权的 1 次实测预算 | A |
| Q-AC4 哪些事放进「交付后人工复核」？ | A 只留 1 条：交付后用户亲自在真实本机清理旧版→装新版→跑一次 `/poteto-mode` 70% / B 无交付后人工复核 20% / C 授权执行 Agent 直接切本机真实主目录 10% | A，绝对保护本机真实环境并明确人机边界 | A |

### 第 6 轮（契约修订：吸收三家 Orca 插件源码对比增强）

- 修订来源：对照 `Tauri-EPO/pstack-orca` 与 `yohaneowo/pstack-orca-sync` 源码逐项裁决后，按用户明确指示（“好 请你按照 你的建议帮我增强一下”）将 4 项零架构妥协的工程增强并入契约与验收脚本，不改动已确认的前两阶段原型与 5 handler 契约。

| 定了什么 | 档 | 为什么这么定 | 用户 |
| --- | --- | --- | --- |
| D-02 安装器补齐 `lstat` 拒跟符号链接与大小写不敏感路径真实身份判定 | 确认 | 吸收 Tauri-EPO 文件系统防护，避免安装/卸载穿透符号链接或误伤 Windows/macOS 别名路径 | 确认采纳 |
| D-03 适配说明保留 4 条实战防踩坑硬规则（约 65–85 行，硬上限 ≤ 120 行） | 确认 | 吸收 Tauri-EPO 实战边界（禁用 Claude 内置 Skill 工具、只读禁改加 `git status`、`run-create` 加 `worker-read --source auto`、`orca worktree rm` 加 `worker-release`），不因行数教条丢掉真实防错 | 确认采纳 |
| D-04 在 `main.mjs` 增加 `statusBar.update` 状态栏版本直显（约 10 行） | 确认 | 吸收 yohaneowo 状态栏能力，无需打开侧栏即可确认当前已装版本与同步状态 | 确认采纳 |
| 新增 D-07 独立上游自动同步 CI 工作流（限定 `parkth1026/pstack-orca`） | 确认 | 吸收 yohaneowo 零运行期侵入的 CI 自动化同步机制，解决人工跟踪 `cursor/plugins` 滞后问题 | 确认采纳 |

### 第 7 轮（契约修订 v1.2：补齐上游 pstack 全功能发挥的 4 项最小修补）

- 修订来源：对照上游 `pstack 0.15.51` 全量资产（60 技能 + `deslop` 共 61 技能、22 份 Playbook、2 个角色）与本机 `Orca 1.4.314` 实机 `orca agent models` 探测检出 7 项 P0/P1 缺口后，按用户明确指示（“按照你说的 建议修正 contract”）在不增加运行期控制面、不修改锁定对照物与 5 handler/3 字段契约的前提下并入 v1.2 修订。

| 定了什么 | 档 | 为什么这么定 | 用户 |
| --- | --- | --- | --- |
| D-01 构建期注入 1 行 ../poteto-mode/orca.md 指针、改写 setup-pstack/SKILL.md 为 Orca 轻量版、打包 `docs/guide/*.md` 并修复 poteto-help/SKILL.md 9 条越界断链 | 确认 | 防止独立调用非 `poteto-mode` 技能绕过 Orca 映射、防止自动触发的 `setup-pstack` 写脏 Cursor 规则文件、消除 `poteto-help` 本地断链 | 确认采纳 |
| D-02 明确剥离 3 个入口技能 `disable-model-invocation: true` 并保留 `poteto-help` 手动索引，校准 Codex `openai.yaml` 为 57 个，清洗三端 `poteto-agent` 与随附副本的 `model:`/`is_background:` 和 `~/.cursor/plugins/` 路径 | 确认 | 避免 Antigravity 隐藏全部带禁用标记的技能、避免非法 Cursor 模型标识符透传给 Claude Code 及路径回退失灵 | 确认采纳 |
| D-03 adapter/orca.md 补齐 6 组非派工 Cursor 映射与 Windows 脚本提示（约 100–115 行，硬上限 <= 120 行） | 确认 | 保障 `control-ui`/`control-cli`、项目技能路径、工作区 transcripts、`new-child`/`base-branch`/`resume`、`worktree-cleanup` 安全覆盖及 `/loop` 与独占降级完整可用 | 确认采纳 |
| `judge: "auto"` 升级为两步确定性跨厂商校验并补充单测要求（单厂商目录直接认定厂商，多厂商目录核对 `listingNamesConfiguredModel === true` 与唯一 `isDefault === true`） | 确认 | 修复实机 `orca agent models --agent claude --worktree current --json` 返回 `listingNamesConfiguredModel: false` 且全量 `isDefault: false` 导致误阻断 Claude 裁判的问题 | 确认采纳 |

## 设计取舍

### D-1 架构主线：聚焦 Orca 原生多 CLI 编排 vs 通用 47 端独立包管理器

| 方案 | 怎么做 | 代价 | 为什么没选 |
| --- | --- | --- | --- |
| A（选定）彻底重写精简核心，仅三端一等安装 | 删除 stub、哈希发布包、锁与恢复日志、47 端映射表与 5 模式编译器，纯 Markdown 直放到全局目录 | 废弃 `#13`/`#19` 与 12-PR 独立路线，无单独的无 Orca 管理 CLI | 无 |
| B 双一等支持但精简重写 | 同时保留独立运行入口与 Orca 插件入口 | 仍需维护多套适配分支与兼容矩阵 | 偏离核心目标，普通终端直接读纯 Markdown 即可自然工作 |
| 什么都不做 | 继续在 5,473 行上推进 P01-P12 | 控制面持续膨胀，Agent 执行路径绕远 | 违背 `poteto-mode` 极简与低阅读负荷原则 |

选定 A。理由：直放纯 Markdown 与原生 `agents/` 天然兼顾普通终端，不需要维护独立控制面即可同时获得最低复杂度与跨 CLI 顺畅度。落进契约的形态：`强约束` 列出 24 个必须删除的旧模块，`范围` 锁定三端一等安装宿主。

### D-2 角色注入与治理：薄 spec 注入 + 产物验收 vs 运行期审计链

| 方案 | 怎么做 | 代价 | 为什么没选 |
| --- | --- | --- | --- |
| A（选定）纯薄角色注入 + `git diff` 与测试验收 | 跨 CLI 通过 `--spec-file` 首行 `worker.md` 与角色正文注入；同 CLI 走原生 `agents/`；删除全部运行期审讯脚本 | 无机械脚本核对 Worker 是否逐字读取规则文件 | 无 |
| B 保留极简派发封装 + 回执核对 | 用脚本包裹 `worker-start` 并记录本地回执 | 仍需维护额外派发包装层 | 增加中介层而不提升产物正确性 |
| C 保留运行期强校验链并修 `read_file` | 继续保留 `check.mjs`/`plan-worker`/`start-worker`/`inspect-worker` | 每次派工维持 7 步高摩擦仪式 | 实测表明把提示词当安全边界只会制造负反馈 |

选定 A。理由：`poteto-mode` 靠真实可复跑的测试和 `git diff` 验证成果，不靠正则检查终端 `cat` 输出。落进契约的形态：`强约束` 禁止保留任何旧运行期审计脚本，`AC-004` 以真实产物与测试退出码验收。

### D-3 配置与命名空间：独立 `~/.config/pstack-orca/config.json` + 3 字段 CLI 分工 vs 9 角色模型路由表

| 方案 | 怎么做 | 代价 | 为什么没选 |
| --- | --- | --- | --- |
| A（选定）独立配置路径 + 3 字段 CLI 分工 + `judge: auto` | 仅存 `worker`/`reviewers`/`judge` 与逐文件 SHA-256 清单，省略 `--model`/`--effort` 沿用 Orca Settings > Agents，同时检测并清理双旧目录 | 放弃 429 自动回退冷却与 9 角色逐项预算档位 | 无 |
| B 复用 `~/.pstack-orca/` 或保留旧 `pstack-models.md` | 在旧目录原地升级并保留冷却状态机 | 与本机遗留 Tauri-EPO `~/.pstack-orca/` 撞车，且继续和 Orca 设置重复建模 | Codex 审查实证本机已存在 `~/.pstack-orca/`，混用会引发误删或脏读 |
| C 保留完整 1,071 行模型路由引擎 | 继续维护 `@cursor`/`@claude` 同步与预算档位 | 与 Orca 按 CLI 配置模型的原生设计冲突 | 重造宿主已提供的能力 |

选定 A。理由：独立配置路径彻底隔离两代历史残留，3 字段回归 Orca 原生调度边界。落进契约的形态：`../2-prototype/api-mock.md` 锁定 schema 与 6 个错误码闭集，`AC-002` 与 `AC-004` 验证行为与跨厂商裁判阻断。
