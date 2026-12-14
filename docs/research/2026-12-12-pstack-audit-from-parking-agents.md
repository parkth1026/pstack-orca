# pstack / poteto-mode 通用化改造现状深度审查与架构评估

> 2026-12-13 补充核查　[冲突基线](2026-12-13-grok-pstack-isolation.md) · [五宿主隔离方案和复测](2026-12-13-five-host-isolation/README.md) · [Issue #5 实施结论](https://github.com/parkth1026/pstack-orca/issues/5#issuecomment-7660105954)。Grok 也读取共享目录。官方 60 个技能全部重名，其中 57 个来自移植版。本文的共享目录方案已由四个宿主原生目录和 Claude 会话插件取代。[本机已完成切换](2026-12-13-five-host-isolation/deployment.md)，Grok 中移植版入口为 0，剩余 3 个独立技能重名。

- 审查对象：`skills/third-party/pstack`（上游 `cursor/plugins@a19705b938adff9da71d626b13e8c7901370f8ef`，pstack v0.15.51）
- 审查方式：通过 Orca orchestration 并行调度 **Codex (`gpt-6.1-sol`)** 与 **Claude Code (`claude-opus-5-5`)** 进行独立、只读源码与机制审查，并由协调员交叉核对证据
- 审查日期：2026-12-12
- 关联 Issue：#212、#177、#242

---

## 1. 核心结论

1. **是否改造成「通用 skill + agent」？没有。**
   当前版本完成的是 **「完整内容同步 + 静态引用/别名适配 + Codex 单宿主有限运行时适配」**，尚未成为跨宿主通用的 skill + agent 运行系统。
2. **「残缺感」的根因是交付单位错配**：
   安装器只交付「技能目录链接」，而原版 `poteto-mode` 依赖「角色注册 + 模型路由 + 外部工具 + 定时/云端后端 + 宿主状态路径」五件套。
3. **归因估算**（按 P0/P1 断点归类）：
   - **约 55%**：本仓移植改造不完整（只实现了 Codex 单宿主分支，未吸收上游已有的 Claude Code 适配表，缺非 Codex 角色注册器、`setup-pstack` 断链、缺能力替代映射）。
   - **约 25%**：上游强绑定 Cursor 的平台鸿沟（`/loop`、cloud agent、Bugbot、Automations/Benny、Custom Mode 常驻态）。
   - **约 20%**：前置配置门槛与帮助文档引导缺口（Codex 需手动按项目跑 `install-agents`、信任项目配置并开启 `multi_agent_v2`；`poteto-help` 仍指向官方插件安装）。

---

## 2. 上游原版 vs 本仓产物对照

| 上游组件 | 本仓状态 | 证据与说明 |
|---|---|---|
| 60 个顶层技能（含 24 个 principle） | 全部同步发布 | 递归枚举 60 对 60；`sync-upstream-skills.mjs check --source pstack` PASS（1318 受管文件，0 failure）；相对 Markdown 链接缺失 0 |
| `poteto-mode` 22 个 playbook | 全部保留（纯文本流程） | `skills/third-party/pstack/poteto-mode/SKILL.md:108-112`；`resolve.mjs` 可解析路径 |
| 重命名隔离（`pstack-tdd` / `pstack-teach` / `pstack-unslop`） | 已闭环 | `config/upstream-skills.json:22`、`adapters.mjs:47-63,90-96`、`names.json:56-60` 均正常解析 |
| 2 个 Agent（`poteto-agent`、`comment-sicko`） | 去 frontmatter 文本 + 仅 Codex 可选注册 | `runtime.mjs:61-66` 剥掉 frontmatter；`pstack-runtime.mjs:17-35` 仅输出 `.codex/agents/pstack-*.toml`；11 项 `test-pstack-runtime.mjs` PASS；Claude Code / OpenCode / Pi / Antigravity 均无注册 |
| `runtime/HOST.md` 运行时引导 | 仅覆盖 Codex | `config/upstream-skills.json:8` 写死 `runtime: "codex"`；`adapters.mjs:115-121` 仅一个分支；`HOST.md:19` 标题为 "Codex tools and roles" |
| 上游 `docs/harness/claude-code.md` | 仅存于快照，未接入运行时 | 上游已有完整 Claude Code 工具/模型/路径映射与 skip 协议，但本仓未吸收到 `HOST.md` 或注册脚本 |
| Benny 3 个内嵌技能与模板 | 归档休眠，不安装 | 上游原版 README 本就声明 Cursor-only dormant；本仓无通用调度替代实现 |
| 实机验收覆盖 | 仅 Codex CLI 0.174.0 | `docs/agents/skill-upstream-runtime.md:3`；`skill-upstream-runtime-verification.json:848` 明确将 `otherHosts` 标为 `NOT_RUN` |

---

## 3. 详细断点清单（双审查员交叉核实）

### P0（主链路直接阻断）

1. **P0-1：Claude Code 及其他宿主无法调起 `poteto-agent` / `comment-sicko`**
   - 证据：`poteto-mode/SKILL.md:88` 要求 `subagent_type: "poteto-agent"`，`no-comments/SKILL.md:21` 要求 `comment-sicko`；`runtime.mjs:61-66` 剥掉 frontmatter 后无法直接作为 `.claude/agents/*.md`；`pstack-runtime.mjs:17,82-87` 固定写 `.codex/agents` 且无 `--host` 参数；`.opencode/plugins/parking-skills.js:23-26` 与 `.pi/extensions/parking-skills.ts:20` 仅注册技能路径。
   - 影响：Claude Code 调用失败或退化为普通 subagent，跳过上游要求完整读取 `poteto-mode` 的硬约束。
2. **P0-2：`HOST.md` 单宿主化，且覆盖了上游已有的 Claude Code 适配方案**
   - 证据：`adapters.mjs:115-121` 只处理 `runtime === "codex"`；`runtime.mjs:70-72` 对全部 60 个技能统一注入 Codex 导向的 `HOST.md`；上游 `third-party/upstream/pstack/docs/harness/claude-code.md:5-68` 已给出 Claude Code 的工具、模型、路径和 skip 协议映射，本仓未接入。
3. **P0-3：`setup-pstack` 模型配置写入与运行时读取断链**
   - 证据：`setup-pstack/SKILL.md:10,20,50` 仍读写 `~/.cursor/rules/pstack-models.mdc`；`poteto-mode/SKILL.md:90-98` 依赖该文件按业务角色（feature / bug-fix / judgment / arena / swarm）路由模型；非 Cursor 宿主不加载 `.mdc`；`pstack-runtime.mjs:23-35` 对两个角色写死同一个 model/effort。
4. **P0-4：无人值守与云端工作流缺少执行后端**
   - 证据：`autonomous-run.md:6` 依赖 Cursor `/loop`；`autopilot-full.md:8,22` 依赖 Cursor cloud agent + `/loop 1h`；`make-bot-ui/SKILL.md:17,39` 依赖 `update_state` routine 与 `api2.cursor.sh` webhook；`HOST.md:39` 仅做缺失报告，没有调度器或远端执行后端。

### P1（分支流程断裂或体验明显残缺）

5. **P1-1：外部工具依赖无能力检查与本仓替代契约**
   - 证据：`poteto-mode/SKILL.md:26-27` 与 `opening-a-pr.md:5` 依赖 `cursor-team-kit`（`/deslop`、`control-ui`、`control-cli`）；`authoring-a-skill.md:5` 与 `automate-me/SKILL.md:13` 依赖 Cursor `create-skill`。本仓已有 `simplify`、`playwright-cli`、`parking-skill-creator`，但 `sync.mjs:228-229` 只做 token 分类审核，未做依赖检查或替代路由。
6. **P1-2：跨厂商评审缺少统一模型路由器**
   - 证据：`arena/SKILL.md:19,30`、`poteto-mode/SKILL.md:94,100` 要求多厂商 second opinion；`HOST.md:35` 禁止同模型冒充多厂商，但没有跨厂商调用器。
7. **P1-3：宿主状态、transcript 路径与随附脚本未跨平台/跨宿主适配**
   - 证据：`recall/SKILL.md:17`、`show-me-your-work/SKILL.md:59`、`eval.md:22`、`worktree-audit.sh:72-74` 硬编码 `~/.cursor/projects/<slug>/agent-transcripts`（脚本还要求 bash + jq）；`automate-me/SKILL.md:19,71` 与 `reflect/SKILL.md:19` 写回 `.cursor/skills/`；`poteto-agent.md:8` 回退搜索 `~/.cursor/plugins/`；`watch-pr` 使用 `bun` 且首次运行在受管目录执行 `bun install`（`scripts/bootstrap.ts:34-37`），违背本仓零依赖 `mjs` 约定。
8. **P1-4：帮助入口误导与前置步骤不可见**
   - 证据：`poteto-help/SKILL.md:40,48,62` 仍推荐 `/add-plugin pstack` 和 Claude `/plugin install pstack@cursor-plugins`（带 `/pstack:` 前缀），与本仓扁平 junction 安装形态直接冲突；未提示 `pstack-runtime.mjs install-agents`、`multi_agent_v2` 及项目配置信任要求。

### P2（体验与证据一致性瑕疵）

9. **P2-1**：59/60 技能带 `disable-model-invocation: true`，`HOST.md` 未吸收上游 `claude-code.md:12` 的「用 Read 代替 Skill tool」说明。
10. **P2-2**：生成角色文档丢弃原 frontmatter 的 `description`（`runtime.mjs:64`），后续扩展其他宿主注册需补描述。
11. **P2-3**：已提交验收记录 `verification.json:729-765` 仍记录迁移前 `skills/pstack` 路径；验收 prompt 显式指定角色与模型，未覆盖自然触发。
12. **P2-4**：生成 TOML 的 `developer_instructions` 写入当前仓库绝对路径（`pstack-runtime.mjs:29-31`），移动仓库后需重注册。

---

## 4. 已验证的只读检查记录

- `node scripts/sync-upstream-skills.mjs check --source pstack`：PASS（commit `a19705b938adff9da71d626b13e8c7901370f8ef`，1318 受管文件，`indexChecked: true`，`failures: []`）
- `node --test tests/skills/test-pstack-runtime.mjs`：PASS（11/11 通过）
- 未执行项（本轮只读约束）：真实模型实机复验、Claude Code/OpenCode/Pi 实机运行、Benny、全仓 `npm test`。

---

## 5. 待通过 workflow-interview 决策的关键问题

1. **战略定位**：`pstack / poteto-mode` 在本仓的定位是「继续补齐为跨宿主可运行的通用体系」，还是「降级为参考技能池，由自有 `parking-mode`（#242）承接日常编排」？
2. **仓库边界**：留在本仓分层治理（L0 同步 / L1 多宿主适配 / L2 能力替代 / L3 验收），还是单开独立仓库承载跨宿主运行时/CLI/调度器？
3. **改造范围与最小验收**：首期覆盖哪些宿主（Claude Code / Codex / OpenCode / Pi / Antigravity）与哪些核心断点（角色注册、模型配置、能力替代、跨厂商评审、无人值守调度）？
