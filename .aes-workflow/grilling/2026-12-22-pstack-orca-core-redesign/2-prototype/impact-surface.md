# 影响面扫描: 2026-12-22-pstack-orca-core-redesign

扫描日期：2026-12-22（经 Codex 只读联合复审修订）
上游依据：[context.md](../1-interview/context.md)、[rounds.jsonl](../1-interview/rounds.jsonl)

| 影响面 | 有 / 无 | 具体差异 | 谁受影响 | 产出确认版对照物 |
| --- | --- | --- | --- | --- |
| 用户可见界面 | 有 | 侧栏 `pstack setup` 面板去掉私有 Claude 开关、整块 `Model fallback` 排序编辑区和 `Recover interrupted install` 按钮；改为按物理目录归组的三端安装/移除卡片、3 字段 CLI 分工选择器（`worker`/`reviewers`/`judge`，`judge` 默认 `auto`）和旧版残留（`~/.parkth1026-pstack-orca` 与 `~/.pstack-orca`）清理提示 | Orca 桌面端用户 | [mock.html](./mock.html) |
| 可观察行为 | 有 | 安装改为纯 Markdown 完整技能子树（61 技能 / 163 文件，零 `check.mjs`）+ Codex `agents/openai.yaml` 手动防污染策略 + 三端原生 `agents/`（含 Antigravity `~/.gemini/config/agents/*.md`）直放全局目录；按逐文件清单追踪归属，遇到非本插件同名文件跳过；单宿主对称移除；检测到旧目录或旧 stub 标记时阻断并提示清理；插件激活时自动重同步未改动清单文件；`/poteto-mode` 去掉 7 步脚本仪式，直接走 ~50 行 `orca.md` + `orca orchestration worker-start --agent <cli> --spec-file` 注入角色，默认不传 `--model`/`--effort` | 在 Orca 使用 `/poteto-mode`、`/interrogate`、`/arena` 的开发者与维护者 | [behavior.md](./behavior.md) |
| 可运行输出 | 有 | 精简安装/状态/卸载/旧版清理 CLI 的终端输出形态简化；主会话派发 `poteto-agent` 与 `comment-sicko` 时的 `orca orchestration worker-start` 实际命令与 `--spec-file` 文本直接可读（首行绝对 `worker.md` 路径）；保留 `examples/notification-retry` 与 `build-tree.mjs --check` 回归锚点 | 命令行用户、执行 Agent、CI | [example-run.md](./example-run.md) |
| 对外接口报文 | 有 | `orca` 插件面板请求契约从 10 个 handler 收敛为 5 个（`status`/`sync`/`remove`/`save-routing`/`cleanup-legacy`）；新增 `~/.config/pstack-orca/config.json` 极简配置与逐文件清单结构 | `ui/panel.tsx`、`main.mjs`、插件测试 | [api-mock.md](./api-mock.md) |
| 用户配置 | 有 | 废弃 `~/.parkth1026-pstack-orca/` 下全部配置/锁/日志/冷却文件、旧 `~/.pstack-orca/`（Tauri-EPO 遗留目录）与 `CLAUDE_CONFIG_DIR`；改为独立命名空间 `~/.config/pstack-orca/config.json`（3 字段 CLI 分工 + 逐文件清单），旧配置不自动迁移 | 从旧版升级的老用户与本机环境 | [behavior.md](./behavior.md#配置差异) |
| 历史兼容性 | 有 | 不自动迁移旧配置，但必须同时检测 `~/.parkth1026-pstack-orca/`、`~/.pstack-orca/` 及旧 `.parkth1026-pstack-orca.json`/`.pstack-orca.json` stub 标记并阻断提示清理；按逐文件清单严格保护非本插件用户文件不被覆盖或误删；保持插件 ID `parkth1026-pstack-orca`、上游基线 `a0ddd1a6` 和 `examples/notification-retry` 不变；历史 `.aes-workflow/grilling/2026-12-16-*` 与 `feature/parking-dev` 原件保持不动 | 老版本升级用户、CI、历史审计读者 | [behavior.md](./behavior.md#不变清单) |
| 架构与依赖 | 有 | 删除 1,071 行 `runtime/models.mjs`、1,109 行 `skill-placement.mjs` stub/事务体系及 `check.mjs`/`worker.mjs`/`dispatch.mjs`/`evidence.mjs`/`isolation.mjs` 五模式编译器；收敛为“上游同步脚本 + 纯文件直放安装器 + 3 字段配置 + 50 行 `adapter/orca.md` + 极简插件面板”约 400 行核心结构 | 维护者、上游同步流程、测试套件 | [diagram.html](./diagram.html) |
