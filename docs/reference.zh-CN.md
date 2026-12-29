# 参考手册（v1）

## 配置文件

路径：`~/.config/pstack-orca/config.json`（未显式指定 `--home` 且存在 `XDG_CONFIG_HOME` 时，使用 `$XDG_CONFIG_HOME/pstack-orca/config.json`）。`XDG_CONFIG_HOME` 可以在 home 之外，也可以是 symlink；其中的 `pstack-orca` 目录或配置文件是 symlink 时拒绝写入。`config.json` 不可写时，`sync` 与 `remove` 不改动任何技能文件。

默认配置（全部职责沿用 Orca **Settings > Agents** 默认值）：

```json
{
  "version": 1,
  "pluginVersion": "0.7.1",
  "routing": {},
  "installed": {}
}
```

`routing` 采用五项职责稀疏覆盖，仅保存用户改动过的项；删掉某键（或在面板点"恢复默认"）即恢复该项默认值：

```json
{
  "routing": {
    "code": { "agent": "codex", "model": "gpt-5.4", "effort": "high" },
    "judgment": { "agent": "claude" },
    "swarm": { "agent": "claude", "model": "opus", "effort": "high" },
    "reviewers": [
      { "agent": "claude", "model": "fable", "effort": "high" },
      { "agent": "codex" }
    ],
    "judge": [
      { "agent": "antigravity" },
      { "agent": "codex" }
    ]
  }
}
```

- 单项职责（`code`、`judgment`、`swarm`）：单个席位 `{ "agent": "<cli>", "model"?: "<id>", "effort"?: "<level>" }` 或非空有序主备数组 `[primary, backup, ...]`（仅 1 项的数组会规范化为单对象）。设置 `effort` 时必须同时提供 `model`。启动失败或第 1 轮未改文件前的模型/额度不可用会自动顺延下一备用席位，全部不可用再回退 Orca 默认。
- `reviewers`：非空席位数组。缺省时取其余已安装一等宿主（`claude`、`codex`、`antigravity`）。支持同 CLI 多模型；同时最多 4 个 worker 并发，超出排队。
- `judge`：有序非空席位数组。缺省时执行自动跨厂商校验。条目带 `model` 时先按 `resolvedModel || model` 判厂商，不带 `model` 时走两步目录检查；列表耗尽回退自动选择时同样不得落到同厂商默认。
- 旧版三字段配置（`worker`、`reviewers`、`judge`）在读取时按严格规则（fail-closed）自动转换；混合新旧键或非法类型返回 `invalid_config`。
- 手工改坏的 `routing` 按 `{}` 运行并在 `status` 中报告 `routingError`，`sync` 与 `remove` 保留原损坏字段不动，直到重新 `save-routing` 覆盖。
- `installed.<host>.files`：逐文件绝对路径与 SHA-256 清单，用于未受管/已改动文件保护及共享目录引用计数移除。

## CLI `save-routing`

- `node scripts/install.mjs save-routing --routing-file routing.json`
- `node scripts/install.mjs save-routing --reset`
- 旧参数 `--worker <current|cli> --reviewers <csv> --judge <auto|cli>` 仍兼容转换（禁止与 `--routing-file` 或 `--reset` 混用）。

## 插件接口

提供 10 个面板接口：`status`、`agent-models`、`sync`、`remove`、`save-routing`、`cleanup-legacy`、`prompts`、`targets`、`dispatch`、`open-guide`。用户可编辑的预制 Prompt 库独立保存在 `~/.config/pstack-orca/prompts.json`。`open-guide` 复用已打开的指南标签页时返回 `reused: true`；标签页已聚焦但未能跳到目标章节时返回 `navigated: false`。错误码闭集：`legacy_detected`、`invalid_hosts`、`not_installed`、`invalid_config`、`confirmation_required`、`io_error`。

## 文件保护规则

安装、更新与卸载全程使用 `lstatSync` 拒跟符号链接/junction，在 Windows/macOS 上执行大小写不敏感路径身份检查，跳过未受管文件并保留用户手动改动过的文件。
