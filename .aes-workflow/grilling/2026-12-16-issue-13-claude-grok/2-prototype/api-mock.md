# 跨宿主安装的命令行报文

**第二版已确认，规格锁定。确认记录 2026-12-16T15:52:17Z。** 示例不代表当前产品能力。参数名和错误码允许调整。

 以下为命令行扩展示例。只约定跨宿主安装的外部字段。示例用 64 个小写十六进制字符代表同一份计划。路径和摘要已替换。成功响应仅投影相关字段，原有安装报告和 impact 明细继续返回。失败返回 error 字符串。标准输出每次一个 JSON 对象。未新增网络接口。

## 预演与成功写入 · I1

请求 1，退出 0，只读。示例展示新增 Claude、刷新 Codex。

```text
node scripts/place.mjs install --agent claude --dry-run --json
```

```json
{"plan":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","impact":{"hosts":[{"agent":"claude","requested":true,"registered":false,"affected":true,"path":"~/.parkth1026-pstack-orca/releases/<hash>/claude-plugin","profile":"orca-plugin","priorRoot":null},{"agent":"codex","requested":false,"registered":true,"affected":true,"path":"~/.codex/skills","reason":"shared release changed"}]}}
```

请求 2，审核预览后提交。退出 0。回读两端应与预览相符。

```text
node scripts/place.mjs install --agent claude --confirm-plan aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa --json
```

```json
{"impact":{"hosts":[{"agent":"claude","requested":true,"registered":false,"affected":true,"path":"~/.parkth1026-pstack-orca/releases/<hash>/claude-plugin","profile":"orca-plugin","priorRoot":null},{"agent":"codex","requested":false,"registered":true,"affected":true,"path":"~/.codex/skills","reason":"shared release changed"}]}}
```

## 业务失败 · I1 至 I4

旧脚本直接请求联动安装，退出 1，不写入。返回待审的完整影响和标识，允许直接审核后确认。

```text
node scripts/place.mjs install --agent claude --json
```

```json
{"error":"Review affected hosts and confirm this plan.","code":"PLAN_REQUIRED","plan":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","impact":{"hosts":[{"agent":"claude","requested":true,"registered":false,"affected":true,"path":"~/.parkth1026-pstack-orca/releases/<hash>/claude-plugin","profile":"orca-plugin","priorRoot":null},{"agent":"codex","requested":false,"registered":true,"affected":true,"path":"~/.codex/skills","reason":"shared release changed"}]}}
```

复用请求 2，但 OMP 在预览后加入。退出 1，本次不写入。

```json
{"error":"Installation plan changed. Preview again.","code":"PLAN_CHANGED"}
```

复用请求 2，但另一个写入者持锁。退出 1。

```json
{"error":"Installation locked. Retry after the writer exits.","code":"BUSY"}
```

## 用法错误 · I3

```text
node scripts/place.mjs install --agent claude --confirm-plan xyz --json
```

退出 1，不写入。

```json
{"error":"Invalid --confirm-plan. Supply the complete plan identifier.","code":"INVALID_PLAN"}
```

## 意外错误

复用请求 2。若读取登记表失败，退出 1，不报告成功。

```json
{"error":"Cannot read the host registry. Check permissions.","code":"INSTALL_FAILED"}
```

## 确认约定与示例字段

- Q2A、Q5A 已确认授权对象为具体变更。参数名与错误码可按实际实现调整。
- plan 是字符串，只在需要确认的联动预演和 PLAN_REQUIRED 响应提供。标识绑定请求、登记状态、目标版本、写入路径和内容。不能用固定的全局同意参数代替。
- impact.hosts 是数组。agent、path、reason 为字符串。requested、registered、affected 为布尔值。Claude 的 profile 为 orca-plugin，历史来源另列，priorRoot 为字符串或 null。示例省略不相关的现有字段。识别写入范围用 affected，不能只看 requested。
- 上述联动失败的 code 为字符串，取值限定为 PLAN_REQUIRED、PLAN_CHANGED、BUSY、INVALID_PLAN、INSTALL_FAILED。成功无 code 和 error。已有非联动调用的成功格式不变。JSON 模式不混入纯文本提示。
- 仅脚本明确提交确认才视为授权。任何已提供的确认都必须匹配，即使重算后不再联动。已提交的计划不得再次产生写入。模型规则授权走独立配置流程，不在此报文中传递。
