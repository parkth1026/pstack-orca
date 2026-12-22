# #13 用户会看到什么

**第二版已确认，规格锁定。确认记录 2026-12-16T15:52:17Z。** 示例不代表当前产品能力。参数名和错误码允许调整。

 示例数据，未调用真实安装器。新增的 --confirm-plan 和报文见同版 api-mock.md。v0.7.0 尚不支持该参数。

## 1. 升级后第一次使用旧引用

在 Orca 的 Codex 会话中调用 $setup-pstack。以下为对话示意。官方文件不接受写入。

```text
两项旧设置等待确认。勾选要继续跟随的字段。
未勾选的有效字段将在你确认后保存为本地值。

继续跟随    字段        来源       当前值
[ ]         budget      @cursor    medium
[x]         bug-fix     @claude    inherit-parent

确认结果
  budget   固定为 medium。以后修改 Cursor 预算不会影响本地预算。
  bug-fix  跟随 Claude 规则。以后修改该字段可能改变处理缺陷的代理。

[确认这两项]   [取消，保留旧配置]
```

第一次展示时两项均不预选。上图是用户只勾选 bug-fix 后的状态。确认后再次读取私有配置，相关行如下。

```text
# budget: medium (high)
bug-fix: @claude
```

如果在确认前取消，旧文件保持原样。用到旧预算或旧角色的任务等待，不能偷偷改用备用模型。若某项无法解析，列明来源、字段和修复入口。预览与确认之间相关值变化时重新显示差异。

## 2. 添加 Claude 时需要一起升级 Codex

以下为 PowerShell 两步调用。命令只用于独立测试副本和临时用户目录。示例假定该目录已登记旧版 Codex，且已具备 Claude 安装条件。

```powershell
$target = @('scripts/place.mjs','install','--home',$lab,'--agent','claude','--json')
$preview = node @target --dry-run
if ($LASTEXITCODE -ne 0) { throw '预览失败' }
$reviewed = $preview | ConvertFrom-Json
$reviewed.impact | ConvertTo-Json -Depth 12
```

```text
预览摘要（示意）
新增  Claude    Orca 私有插件目录，仅在启动时加载
刷新  Codex     共享版本变化，更新现有入口
更新  私有发布目录和登记表
未改  Grok 官方插件、官方模型规则、个人设置
```

在独立审批步骤核对完整预览。不要把下面的确认命令与预览命令直接串联。示例只允许新增 Orca 内 Claude 插件 和刷新 Codex。脚本应在审批后使用保存的计划标识。禁止自动批准重新生成的计划。

```powershell
if (-not $reviewed.plan) { throw '缺少已审核的计划标识' }
$result = node @target --confirm-plan $reviewed.plan
$exit = $LASTEXITCODE
$result | ConvertFrom-Json
if ($exit -ne 0) { throw '安装未成功，请按返回原因处理' }
```

成功时退出 0。复查登记表与实际文件。两端都指向本次发布。Grok 官方文件与模型规则摘要不变。若在步骤间加入需刷新的 OMP，原确认退出 1，返回 PLAN_CHANGED。此次调用不得改动任何宿主。重新预览并重新授权。

## 3. 旧脚本没有预览

```powershell
node scripts/place.mjs install --home $lab --agent claude --json
```

需要联动时退出 1。返回 PLAN_REQUIRED、待审计划和影响范围。此时尚未安装。脚本不得把收到 JSON 当成成功。

## 4. 保留的单宿主用法

在另一份只有 Claude 的临时目录运行。前提是无需刷新其他宿主。

```powershell
node scripts/place.mjs install --home $single --agent claude --dry-run
node scripts/place.mjs install --home $single --agent claude
node scripts/place.mjs status --home $single --agent claude --json
node scripts/place.mjs uninstall --home $single --agent claude
```

干净样本下四条均退出 0。第一条不写入。第二条只安装所选宿主和必要的私有文件。第三条只读。第四条只移除已登记的受管入口。旧 --claude-profile private 或 global 不再用于新安装，需提示变更，不能默默扩大作用范围。

## 5. 仅在 Orca 里使用

预览显示「Claude Code · 仅 Orca」「保留登录与个人配置」「独立 CLI 不新增命令」。新开的受支持会话可输入 `/pstack-orca:poteto-mode`。这是命名空间命令。用户无需手填启动参数。

| 场景 | 预期提示 |
| --- | --- |
| 终端回读确认 | 已加载 · 版本 A · 来自 Orca 私有插件目录 |
| 已准备但未验证 Chat 或 Worker | 尚未验证，不能据此启动依赖移植版的任务 |
| 缺少平台接口 | 此入口暂不支持自动加载。未更改 Claude 配置。 |
| 恢复旧版会话 | 版本不一致。请新建已支持的会话。 |
| 旧全局安装 | 仍可能影响 Grok。预览将移除的受管入口和保留项，取消则保持原状。 |
| 禁用或卸载 | 新会话不再附加目录。已打开的会话需重开。 |
