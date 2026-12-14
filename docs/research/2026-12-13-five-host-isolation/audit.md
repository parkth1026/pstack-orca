# 五宿主隔离交叉审查

2026-12-13，Windows，仓库 `9b74317`。对照 [实验](README.md)、[探针](probe.mjs) 和 [记录](observed.json)。本次独立复测 Codex、AGY、OMP、ZCode。Claude 和 Grok 的计数沿用原记录。未发送模型请求，未迁移真实安装。

**原记录支持空项目的发现结果。不能据此放行迁移。** AGY 的项目技能替换了私有技能，命令计数仍为 61。OMP 缺一个入口时，角色仍声明加载同名技能，加载器却返回了项目版本。两项均能在发出任务前检查。

**后续复测**　主探针已加入精确角色名与测试标记、反向发现检查和 `--shadow` 反例。见 [复测记录](verified.json)。[模型路径模拟](model-observed.json)另有独立测试。下文保留首轮审查记录，真实模型写入仍未验证。

## 反例与对照

复用探针的临时环境、生成和复制步骤。以下是针对探针的独立变体，原脚本没有这些断言。

1. 在临时用户的 `.gemini/config` 建空的 `.migrated`。在下表列出的目录放 `skills/poteto-mode/SKILL.md`。文件头写 `name: poteto-mode`，把来源标签写进 `description`。正文写 `Probe only.`。临时工作目录含 `.git/HEAD`，内容为 `ref: refs/heads/main`。没有检出真实仓库。
2. A 组只在用户 `.agents` 放同名技能，标签为 `USER_SHARED`。B 组只在项目 `.agents`、`.omp/agent`、`.zcode` 放同名技能，标签依次为 `PROJECT_agents`、`PROJECT_omp/agent`、`PROJECT_zcode`。C 组从 B 组起步，临时 OMP 和 ZCode 原生目录各去掉该技能的 SKILL.md，并在临时 Codex 配置声明项目可信。
3. 在每轮新临时用户的 `.agents`、`.cursor`、`.grok`、`.claude`、`.codex`、`.omp/agent`、`.zcode`、`.gemini/config`、`.gemini/antigravity-cli` 下各放一个不同名的测试技能。Codex 仍按探针禁用所见真实旧路径，配置只写入临时 CODEX_HOME。读取下表接口，保留同名的所有项、启用状态、来源或描述。测试结束清理临时目录。

| 接口 | A 用户同名 | B 项目同名 | C 项目同名，部分私有文件缺失 |
|---|---|---|---|
| Codex `skills/list` | 原生 61，旧路径 61 条全禁用 | 原生 61，项目与原生的 poteto-mode 同时启用 | 同 B |
| AGY `session/new` 的命令更新 | 61，描述与原生一致 | 唯一 poteto-mode 的描述为 PROJECT_agents | **仍为 61**，描述为 PROJECT_agents |
| OMP `loadSkills` 和 `discoverAgents` | 原生 61，隐藏 56 | 同 A | 原生 60，隐藏 56，poteto-mode 返回 PROJECT_agents。两个角色仍在 |
| ZCode `skills list` | user/zcode 61，同名另有 user/agents | user/zcode 61，同名另有 project/zcode、project/agents | user/zcode 60，同名只剩两个项目项 |

AGY、OMP、ZCode 都能看到临时用户 `.agents` 的独立测试技能。三者都未返回测试用的用户 `.grok/skills` 和 `.cursor/skills` 独立名称。此结果不覆盖规则、插件缓存、外部配置和主动文件读取。Codex 只列出临时用户的 audit-codex，同时仍发现真实旧入口。临时 HOME 不代表全新的 Windows 用户。

- Codex 的 `debug prompt-input` 只匹配到 5 个技能列表项。未匹配到 PROJECT_ 或用户 Cursor 测试规则。不能据此推断显式调用的选中路径。探针使用子串匹配角色，`pstack-poteto-agent: {` 也满足 `poteto-agent: {`。应精确比较完整名称和角色文件。
- AGY 用描述区分人为植入的版本。实际环境若描述相同，需另取解析路径或受控测试标记。命令事件无法证明技能正文已执行。
- OMP 的 `render-system` 在 B 组首次运行报告事件循环提前结束。后续跳过此命令，表中只采用本机包源码加载结果。包内 `src/task/structured-subagent.ts:741–744` 按名称找首项。C 组两个角色仍为 comment-sicko 和 poteto-agent，后者仍有 `autoloadSkills: [poteto-mode]`。未启动子任务。
- ZCode 构建 a4b44451 的 `apps/zcode-cli/packages/adapters/src/skills/roots.ts:109–119` 合并两种根目录。`index.ts:67,104` 按优先级遍历并选首个匹配项。多个列表项只证明有多个候选。原探针从 `.zcopy` 解析角色，未证明实际会话采用该角色。

## 已部署版本与仓库的差异

| 证据 | 影响 |
|---|---|
| 本机 `~/.agents/skills/poteto-mode/SKILL.md` 指向 `~/.pstack-orca`。该包和 tree 的 Cursor 提交均为 a0ddd1a，前者 VERSION 另含 mattpocock/skills 72188b2。旧技能标记只有 version 和 skill | 相同上游提交无法证明安装来源。旧标记也无法单独证明所有权 |
| 本机 `~/.codex/agents/.pstack-orca-agents.json` 列的是 `pstack-poteto-agent.toml` 和 `pstack-comment-sicko.toml`。现有 [生成器](../../../agent-placement.mjs) 输出无前缀角色和新标记 | 新版安装不能替代旧角色清理。不要按后缀认领角色 |
| [安装器](../../../skill-placement.mjs) 第 40–46、285–295、369–387 行仍以共享目录为目标，原地替换内容并支持自动更新 | 探针在安装后另行复制并改路径。真实安装不会自动得到实验布局。升级中断也可能触发 C 组行为 |
| 本机旧版 orca.md 第 71 行和[当前适配说明](../../../adapter/orca.md)第 73 行都把无配置的 grok-* 送到 Grok。旧版第 80 行还检查旧标记 | 即使入口隔离，默认委派和旧安装修复提示仍可跨界 |
| [角色原文](../../../tree/agents/poteto-agent.md)第 10 行在父任务未传路径时搜索 Cursor 插件。生成器只在原文前加读取指令，实机 Codex 角色仍含该回退 | 要检查实际生成的角色全文。OMP 还需检查按名自动加载，ZCode 的 injectAgentsMd 仍会带入项目指令 |
| tree 中 setup-pstack、poteto-mode、arena、swarm 四个 SKILL.md 直接引用 pstack-models.mdc。适配说明第 65、80–87 行指向包内 pstack-models.md | 双方配置均未执行写入试验。仅靠提示词无法证明写入边界 |

## 最低干扰的迁移顺序

1. 保留 Grok 原版、Cursor 规则和独立技能。先建立原版基线，分别报告移植版来源数和独立同名数。独立的三个重名不能算移植版残留。只有用户另要求 Grok 零重名时，才单独评估过滤六个链接的代价。
2. 清点旧插件、更新器、入口、角色和模型文件。记录真实路径、链接目标、文件摘要、来源及用户修改。只暂停已确认的旧发布者。无法认领的冲突保留并阻止对应入口切换。备份可恢复的文件及注册状态。
3. 在不被扫描的目录生成完整版本。保留上游快照，编译运行副本。模型配置独立存放，只允许固定路径读写。拒绝链接越界和未知宿主。明确阻止缺配置、旧映射、Arena 选人、重试和恢复时自动转向 Grok。检查角色及帮助中是否还要求搜索外部插件、修复共享安装或读写 Cursor 规则。
4. 先验证新版本，再切换入口。Codex、OMP、ZCode 和已初始化的 AGY 使用原生目录。Claude 只按会话传插件。无法传参的会话单列为未支持。内部调用传版本固定的绝对路径。OMP 若不能保证唯一来源，去掉按名自动加载，保留经校验的显式读取。禁止私有文件缺失时改选同名项。旧会话结束前保留旧私有版本。
5. 在空项目、可信项目、子目录和缺文件场景分别比对完整角色名、技能来源和文件摘要。有冲突时只停用受影响的移植入口，保留用户目录。复查旧更新器重启后不会重建共享入口。回滚时恢复已认领文件和注册状态，保留迁移后的用户修改。
6. 发布前另测新建、恢复、并发、实际委派、两端不同预算的配置写回、升级中断及卸载。核对实际模型、角色、技能路径、写入日志和对端摘要。以上均为 **NOT_RUN**。同账户的发现隔离不能约束进程主动访问其他文件。需要强制拒绝访问时，应另测独立账户和文件权限。
