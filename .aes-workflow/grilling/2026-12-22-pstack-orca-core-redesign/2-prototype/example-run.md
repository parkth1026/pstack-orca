# 可执行示例: 2026-12-22-pstack-orca-core-redesign

**确认版·锁定。** 执行 Agent 改的是产品，不是这份示例。
用户确认：2026-12-22T20:24:00+08:00
报文结构以 [api-mock.md](./api-mock.md) 为唯一定义源，本文件只展示命令怎么跑、输出长什么样。

---

## 场景 1：命令行安装、查状态与单宿主对称移除

```sh
# 安装 Codex 与 Antigravity（共用 ~/.agents/skills/ 163 文件子树，Codex 另写 57 个 openai.yaml 与 2 个 .toml，AGY 写 2 个 .md）
$ node scripts/install.mjs sync --hosts codex,antigravity
Synced hosts: codex, antigravity
  skills -> C:/Users/parking/.agents/skills (61 skills / 163 files, 0 skipped; +57 codex openai.yaml)
  agents -> C:/Users/parking/.codex/agents (poteto-agent.toml, comment-sicko.toml)
  agents -> C:/Users/parking/.gemini/config/agents (poteto-agent.md, comment-sicko.md)
Config -> C:/Users/parking/.config/pstack-orca/config.json
# exit 0

# 查看状态
$ node scripts/install.mjs status
Installed: codex, antigravity
Routing:   worker=current | reviewers=claude,antigravity | judge=auto
Legacy:    none
# exit 0

# 仅移除 codex（删除 Codex 原生 agents 与 openai.yaml，保留共享 ~/.agents/skills/ 163 文件供 antigravity 继续使用）
$ node scripts/install.mjs remove --hosts codex
Removed host: codex (59 files deleted; 163 shared skill files kept for antigravity)
# exit 0
```

---

## 场景 2：检测到旧版残留（含 `~/.parkth1026-pstack-orca` 与 `~/.pstack-orca`）时的阻断与清理

```sh
$ node scripts/install.mjs sync --hosts codex
ERROR [legacy_detected]: Detected legacy pstack-orca installation:
  - C:/Users/parking/.parkth1026-pstack-orca
  - C:/Users/parking/.pstack-orca
  - C:/Users/parking/.codex/skills/poteto-mode/.parkth1026-pstack-orca.json
Run `node scripts/install.mjs cleanup-legacy --confirm` (or use the Orca panel) first.
# exit 1

$ node scripts/install.mjs cleanup-legacy --confirm
Cleaned legacy pstack-orca files (3 targets removed, 0 unmanaged skipped).
# exit 0
```

---

## 场景 3：Orca 内真实 `/poteto-mode` 跨 CLI 派工（零 `check.mjs`、零 `models.mjs`）

前提：用户在 Orca 的 Codex 会话发送：

```text
$poteto-mode Fix duplicate notifications in examples/notification-retry/.
Keep the first message per user and event. Only edit notify.mjs.
Run node repro.mjs before and after. No commits.
```

主会话（Codex）执行链路：

1. 直接读取 `~/.agents/skills/poteto-mode/SKILL.md` 与 `~/.agents/skills/poteto-mode/orca.md`（**零 `check.mjs`**）。
2. 先在主会话复现失败：`cd examples/notification-retry && node repro.mjs` → `FAIL total=4 alice/order-7=[1,2] others=true`（退出 1）。
3. 读 `~/.config/pstack-orca/config.json` 得知 `routing.worker`（例如设为 `claude` 或 `"current"`）。
4. 按统一委派模板写 `.audit/spec-fix.md` 并**直接调用一次** `orca orchestration worker-start`（省略 `--model`、`--effort`，沿用 Orca Settings > Agents）：

```sh
$ orca orchestration worker-start \
    --environment local \
    --agent claude \
    --worktree current \
    --task-title "fix-notification-retry" \
    --spec-file .audit/spec-fix.md \
    --json
```

其中 `.audit/spec-fix.md` 首行严格遵循上游 `worker.md` 绝对路径要求：

```markdown
Read C:/Users/parking/.agents/skills/poteto-mode/worker.md before anything else.
Role: poteto-agent. Read C:/Users/parking/.agents/skills/poteto-mode/poteto-agent.md, C:/Users/parking/.agents/skills/poteto-mode/orca.md, and C:/Users/parking/.agents/skills/poteto-mode/SKILL.md in full (including its Principles index) before editing. Read leaf principle-* skills only when applied.

Goal: Fix duplicate notifications in G:/GIT/AI_WorkFlow/pstack-orca/examples/notification-retry/notify.mjs.
Keep the first message per (user, event). Only edit notify.mjs.
Acceptance: `node G:/GIT/AI_WorkFlow/pstack-orca/examples/notification-retry/repro.mjs` exits 0.
```

5. `worker_done` 唤醒后，主会话直接看 `git diff` 并自己复跑 `node repro.mjs` → `PASS total=3 alice/order-7=[1] others=true`（退出 0）。
6. 审查前需要 `comment-sicko` 清理注释时，跨 CLI 把 `worker.md` 首行 + 去除 frontmatter 的 `comment-sicko.md` 32 行正文 + 明确文件范围拼进 `--spec-file` 调一次 `orca orchestration worker-start`（同 CLI 则直接调原生 `comment-sicko` 子代理）。

---

## 场景 4：必须保持不变的现有用法（回归锚点）

以下命令当前可运行，重构后输出与退出码必须保持不变：

```sh
# 离线样例对比（逐字节不变）
$ cd examples/notification-retry && node repro.mjs --compare
current    FAIL  total=4  alice/order-7=[1,2]  others=true
overwrite  FAIL  total=3  alice/order-7=[2]  others=true
keepFirst  PASS  total=3  alice/order-7=[1]  others=true
# exit 0

# 上游确定性构建检查（使用固定提交 a0ddd1a6 的只读副本，生成零 check.mjs 的干净树）
$ node scripts/build-tree.mjs ../cursor-plugins --check
tree/ is up to date.
# exit 0

# CI 全量单测与 Orca 插件校验
$ node --test test/*.test.mjs
# exit 0

$ orca plugin validate . --json && orca plugin check . --json && orca plugin test ./ui --json
# exit 0
```
