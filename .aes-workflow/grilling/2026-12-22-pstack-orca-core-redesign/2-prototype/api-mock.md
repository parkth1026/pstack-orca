# 接口报文对: 2026-12-22-pstack-orca-core-redesign

**确认版·锁定。** 执行 Agent 改的是产品，不是这份报文契约。
用户确认：2026-12-22T20:24:00+08:00（经 Codex 联合审阅修订：独立配置目录 `~/.config/pstack-orca/config.json`、逐文件 SHA-256 清单、`judge: "auto"`）

覆盖两类对外契约：
1. `~/.config/pstack-orca/config.json` 持久化结构。
2. Orca 插件 `ui/panel.tsx` ↔ `main.mjs` 的 5 个 `plugin.request` 报文。

---

## 一、`~/.config/pstack-orca/config.json` 文件格式

```json
{
  "version": 1,
  "pluginVersion": "1.0.0",
  "routing": {
    "worker": "current",
    "reviewers": ["claude", "antigravity"],
    "judge": "auto"
  },
  "installed": {
    "codex": {
      "skillsDir": "C:/Users/parking/.agents/skills",
      "agentsDir": "C:/Users/parking/.codex/agents",
      "files": {
        "C:/Users/parking/.agents/skills/poteto-mode/SKILL.md": "e3b0c442...",
        "C:/Users/parking/.agents/skills/poteto-mode/worker.md": "9f86d081...",
        "C:/Users/parking/.agents/skills/poteto-mode/poteto-agent.md": "4d186321...",
        "C:/Users/parking/.agents/skills/poteto-mode/comment-sicko.md": "1a2b3c4d...",
        "C:/Users/parking/.agents/skills/poteto-mode/orca.md": "5e6f7a8b...",
        "C:/Users/parking/.agents/skills/arena/agents/openai.yaml": "7c8d9e0f...",
        "C:/Users/parking/.codex/agents/poteto-agent.toml": "8b9c0d1e...",
        "C:/Users/parking/.codex/agents/comment-sicko.toml": "2c3d4e5f..."
      }
    },
    "antigravity": {
      "skillsDir": "C:/Users/parking/.agents/skills",
      "agentsDir": "C:/Users/parking/.gemini/config/agents",
      "files": {
        "C:/Users/parking/.agents/skills/poteto-mode/SKILL.md": "e3b0c442...",
        "C:/Users/parking/.gemini/config/agents/poteto-agent.md": "3a4b5c6d...",
        "C:/Users/parking/.gemini/config/agents/comment-sicko.md": "6f7a8b9c..."
      }
    }
  }
}
```

> 逐文件清单规则：
> - 共享文件（如 `~/.agents/skills/poteto-mode/SKILL.md`）同时登记在 `codex.files` 和 `antigravity.files` 下；移除单个宿主时，仅删除**不再被其他已安装宿主引用**且磁盘当前 SHA-256 与清单一致的文件。
> - Codex 专属的 `agents/openai.yaml` 只登记在 `codex.files` 下；移除 `codex` 时自动清理，不影响 `antigravity`。

---

## 二、Orca 插件面板请求报文（5 个 handler）

### 1. `status` — 查询当前安装、旧版残留与路由配置（严格只读）

**请求**：`{}`

**成功响应（正常态）**：

```json
{
  "ok": true,
  "availableAgents": ["claude", "codex", "antigravity", "omp", "zcode", "opencode", "copilot", "grok", "dsh"],
  "firstClassHosts": [
    {
      "id": "codex",
      "installed": true,
      "skillsDir": "C:/Users/parking/.agents/skills",
      "agentsDir": "C:/Users/parking/.codex/agents",
      "fileCount": 222
    },
    {
      "id": "antigravity",
      "installed": true,
      "skillsDir": "C:/Users/parking/.agents/skills",
      "agentsDir": "C:/Users/parking/.gemini/config/agents",
      "fileCount": 166
    },
    {
      "id": "claude",
      "installed": false,
      "skillsDir": "C:/Users/parking/.claude/skills",
      "agentsDir": "C:/Users/parking/.claude/agents",
      "fileCount": 0,
      "grokNotice": true
    }
  ],
  "routing": {
    "worker": "current",
    "reviewers": ["claude", "antigravity"],
    "judge": "auto"
  },
  "legacy": {
    "detected": false,
    "paths": []
  }
}
```

**成功响应（检测到旧版残留态）**：

```json
{
  "ok": true,
  "availableAgents": ["claude", "codex", "antigravity"],
  "firstClassHosts": [
    {
      "id": "codex",
      "installed": false,
      "skillsDir": "C:/Users/parking/.agents/skills",
      "agentsDir": "C:/Users/parking/.codex/agents",
      "fileCount": 0
    }
  ],
  "routing": { "worker": "current", "reviewers": [], "judge": "auto" },
  "legacy": {
    "detected": true,
    "paths": [
      "C:/Users/parking/.parkth1026-pstack-orca",
      "C:/Users/parking/.pstack-orca",
      "C:/Users/parking/.codex/skills/poteto-mode/.parkth1026-pstack-orca.json"
    ]
  }
}
```

---

### 2. `sync` — 安装或更新指定宿主（纯 Markdown 完整子树直放）

**请求**：

```json
{
  "hosts": ["codex", "antigravity"]
}
```

**成功响应（含跳过非受管/用户改动文件）**：

```json
{
  "ok": true,
  "synced": ["codex", "antigravity"],
  "writtenFiles": 223,
  "skipped": [
    {
      "path": "C:/Users/parking/.agents/skills/teach/SKILL.md",
      "reason": "existing_unmanaged_file"
    }
  ]
}
```

**业务失败（存在旧版残留，阻断写入）**：

```json
{
  "ok": false,
  "code": "legacy_detected",
  "message": "Detected legacy pstack-orca installation. Clean up legacy files before installing v1.",
  "paths": [
    "C:/Users/parking/.parkth1026-pstack-orca",
    "C:/Users/parking/.pstack-orca"
  ]
}
```

**用法错误（非法宿主 ID 或空列表）**：

```json
{
  "ok": false,
  "code": "invalid_hosts",
  "message": "hosts must be a non-empty subset of: claude, codex, antigravity"
}
```

---

### 3. `remove` — 按单宿主粒度对称移除（引用计数保护共享目录）

**请求**：

```json
{
  "hosts": ["codex"]
}
```

**成功响应**：

```json
{
  "ok": true,
  "removed": ["codex"],
  "deletedFiles": 59,
  "keptSharedFiles": 163,
  "keptModified": []
}
```

**业务失败（目标宿主未安装）**：

```json
{
  "ok": false,
  "code": "not_installed",
  "message": "Host is not installed: claude"
}
```

---

### 4. `save-routing` — 保存 3 字段 CLI 角色分工

**请求**：

```json
{
  "worker": "current",
  "reviewers": ["claude", "antigravity"],
  "judge": "auto"
}
```

**成功响应**：

```json
{
  "ok": true,
  "routing": {
    "worker": "current",
    "reviewers": ["claude", "antigravity"],
    "judge": "auto"
  }
}
```

**用法错误（非法 Agent ID）**：

```json
{
  "ok": false,
  "code": "invalid_config",
  "message": "Invalid agent id in reviewers: '../bad'"
}
```

---

### 5. `cleanup-legacy` — 用户明确确认后清理旧版受管文件

**请求**：

```json
{
  "confirm": true
}
```

**成功响应**：

```json
{
  "ok": true,
  "removedPaths": [
    "C:/Users/parking/.parkth1026-pstack-orca",
    "C:/Users/parking/.pstack-orca",
    "C:/Users/parking/.codex/skills/poteto-mode"
  ],
  "skipped": []
}
```

**用法错误（缺少显式确认）**：

```json
{
  "ok": false,
  "code": "confirmation_required",
  "message": "Pass { confirm: true } to clean up legacy pstack-orca files."
}
```

---

### 意外错误（全部 handler 通用）

```json
{
  "ok": false,
  "code": "io_error",
  "message": "EACCES: permission denied, mkdir 'C:/Users/parking/.claude/skills'"
}
```

---

## 已锁定的约定

1. **所有响应必含 `ok: boolean`**；`ok: false` 时必含 `code`（闭集：`legacy_detected`、`invalid_hosts`、`not_installed`、`invalid_config`、`confirmation_required`、`io_error`）与 `message`（源自 Q2=A、Q6=A）。
2. **`firstClassHosts` 为闭集** `["claude", "codex", "antigravity"]`；`routing` 的 `worker` 允许 `"current"` 或合法 Agent ID，`reviewers` 允许合法 Agent ID 数组（空数组表示运行时动态取已安装三端同伴），`judge` 允许 `"auto"` 或合法 Agent ID（源自 C1=同意、Q3=A、Codex 复审 #5）。
3. **无模型/预算/冷却字段**：`routing` 永不包含 `model`、`effort`、`budget`、`fallback` 字段（源自 Q3=A）。
4. **独立配置路径**：配置固定落在 `~/.config/pstack-orca/config.json`，绝不与旧 `~/.pstack-orca/` 或 `~/.parkth1026-pstack-orca/` 混用（源自 Codex 复审 #1）。
5. **逐文件归属与改动保护**：`sync`/`remove`/`activate` 均基于 `installed.<host>.files` 的精确路径和 SHA-256 校验，非受管与用户已改动文件永不覆盖、永不删除；`cleanup-legacy` 仅清理旧目录与带旧 marker（`.parkth1026-pstack-orca.json` / `.pstack-orca.json`）的目录（源自 Q6=A、Codex 复审 #4）。
6. **`status` 严格只读**：调用 `status` 绝不创建目录或写盘（源自 Q5=A）。
