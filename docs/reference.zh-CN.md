# 参考手册（v1）

## 配置文件

路径：`~/.config/pstack-orca/config.json`（未显式指定 `--home` 且存在 `XDG_CONFIG_HOME` 时，使用 `$XDG_CONFIG_HOME/pstack-orca/config.json`）。

```json
{
  "version": 1,
  "pluginVersion": "1.0.0",
  "routing": {
    "worker": "current",
    "reviewers": [],
    "judge": "auto"
  },
  "installed": {}
}
```

- `routing.worker`：`"current"` 或合法 Orca Agent ID。
- `routing.reviewers`：Orca Agent ID 数组（`[]` 表示运行时排除当前宿主后取其余已安装一等宿主）。`/interrogate` 和 `/arena` 为每个 ID 启动一个 worker。
- `routing.judge`：`"auto"`（执行两步跨厂商校验）或指定 Agent ID。
- `installed.<host>.files`：逐文件绝对路径与 SHA-256 清单，用于未受管/已改动文件保护及共享目录引用计数移除。

## 插件接口

仅保留 5 个接口：`status`、`sync`、`remove`、`save-routing`、`cleanup-legacy`。错误码闭集：`legacy_detected`、`invalid_hosts`、`not_installed`、`invalid_config`、`confirmation_required`、`io_error`。

## 文件保护规则

安装、更新与卸载全程使用 `lstatSync` 拒跟符号链接/junction，在 Windows/macOS 上执行大小写不敏感路径身份检查，跳过未受管文件并保留用户手动改动过的文件。
