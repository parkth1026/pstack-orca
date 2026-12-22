# #19 第一期宿主能力核对（2026-12-17 00:02 UTC+8）
仅核对指定仓库文件和 #7、#20 正文与评论。未测外部宿主、模型或真实委派。两单均开放。
- 当前声明。v0.6.0 起有 5 个原生入口和 42 个通用入口。原生入口安装两个角色，在 Orca 内允许自动发现三个技能。通用入口需读文件、运行 Node.js 和 Orca CLI，按路径加载角色。见 docs/reference.zh-CN.md:7-19、docs/orca-agents.zh-CN.md:39-58。
- 独立运行。Codex、Claude Code、Antigravity CLI 继承会话模型和档位，只做本地审查，无法启动 Arena。OMP 和 ZCode 依赖 Orca 模型目录。见 docs/reference.zh-CN.md:11-17。
- 委派要求目标已安装、已注册且服务端接受参数。7 个代理可按实时目录指定模型。其余 40 个含 ZCode 只用默认模型，不能担任 Arena 裁判。见 docs/orca-agents.zh-CN.md:62-65。
- Interrogate 可回退到当前代理。Arena 禁止该回退，缺少与主会话厂商不同的静态裁判席位时须在生成候选前停止。见 docs/reference.zh-CN.md:28-30。
- 当前实现校验登记和文件摘要。通用入口返回发布包路径。测试断言路径和模式，无法证明任务执行。见 runtime/check.mjs:53-75、test/portable.test.mjs:48-83。
- 当前文档默认使用 Claude 私有配置。该路径要求设置 `CLAUDE_CONFIG_DIR`。见 docs/reference.zh-CN.md:12、runtime/check.mjs:99-101。
- #13 新决策待实证。用户确认后仅由 Orca 启动 Claude 时传一次 `--plugin-dir`，禁设上述变量。独立 Claude 不新增入口。Grok 默认使用官方版。见 .aes-workflow/grilling/2026-12-16-issue-13-claude-grok/3-contract/contract.md:59-62。
- #13 要求锁定规格后连续三次通过。新终端、Chat (原生聊天)、Worker (工作代理)、恢复与续接各需实机证据。子进程须独立核源并关联 #20。见同契约:64-65、94-105。
- #7「待确认」仍缺维护者确认的分模式能力表、停止与降级提示，以及 `watch-pr`、`worktree-audit`、`recall` 的替代路径。12 月 13 日的目录校验未派发任务。
- #20「执行与回读」建议同一候选版在 Codex、Claude Code、Antigravity CLI 中各开新会话。正文和评论未提供来源、实际路由、真实修复回执、独立复验、恢复身份及重复副作用检查结果。
- #20「目标」将必测组合、失败判定和降级许可交给 #19。未见证据的组合记为未验证，实际执行状态未知。