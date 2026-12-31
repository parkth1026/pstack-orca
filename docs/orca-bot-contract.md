# Orca Bot × pstack 工程总管契约与派工模板

## 新建或迁移项目 Bot

安装随包技能后，将下面四行写入项目 Bot 的 `SOUL.md`。手动调用和 Bot 共用 **pstack setup** 的角色设置，无需复制配置。

```markdown
# <项目名>
主仓为 <repo>，日常合入分支为 <branch>。
禁止直接读取或修改代码仓。未经明确授权不得推送、合并、开 PR/MR 或发布。
工程任务默认执行随包技能 `pstack-autopilot`。
```

## 废弃与迁移说明

原 Bot 侧独立长宪章（含未随包发布的 `pstack-supervisor` 及等待期全树软锁条款）已废弃。

- **当前唯一工程编排单源（SSOT）**：随包技能 [`local-skills/pstack-autopilot/SKILL.md`](../local-skills/pstack-autopilot/SKILL.md) 及配套决策协议 [`decisions.md`](../local-skills/pstack-autopilot/decisions.md)（同步发布于 `tree/skills/pstack-autopilot/`）与执行适配层 [`adapter/orca.md`](../adapter/orca.md)（同步发布于 `tree/skills/poteto-mode/orca.md`）。手动会话与项目 Bot 共用同一工作流与 **pstack setup** 角色路由。
- **既有项目 Bot 迁移**：将项目 Bot `SOUL.md` 中的旧长宪章指针或 `pstack-supervisor` 引用替换为上方 4 行模板，确保全局技能已通过 **pstack setup** 同步，并移除本机未受管的旧 `pstack-supervisor` 技能副本。
- **历史基线归档**：如需复现或查阅 Track 1 Eval V2 使用的旧版长宪章全文，请见 [`main@143a8ed` 的 `docs/orca-bot-contract.md`](https://github.com/parkth1026/pstack-orca/blob/143a8ed77e98d76363615b4bc451c5f7e27f1f0c/docs/orca-bot-contract.md)。
