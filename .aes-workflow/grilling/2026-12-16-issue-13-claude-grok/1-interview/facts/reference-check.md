# 验证记录: 参考仓库与默认用户环境

- 问题：参考实现是否阻止 Grok 发现 Claude 的全局同名技能与角色？发布版实验和本机默认配置是否相同？
- 阶段：验收确认后的补充调查。依据第四轮 AC-001 的来源核对要求。

## 方法

只读核对四个 Orca 参考实现的固定提交。读取默认用户登记表的版本与配置类型。使用仓库的 check-grok-isolation.mjs 对照当前环境与临时 HOME。检查只运行 Grok inspect，不发模型请求。只保留聚合数和来源类别。

补充实验仅模拟写入位置。在独立临时 HOME 内放置名为 poteto-mode 的最小技能和 poteto-agent 的最小角色。每组使用同一官方插件、同一临时规则文件、独立空项目和同一 Grok 可执行文件。不运行第三方安装器。实验只检查发现行为。

## 结论

2026-12-16，Windows，Grok 2.0.21。默认用户登记表显示插件 v0.6.0，Claude 使用全局位置，Grok 未登记为移植版宿主。当前 Grok 发现 60 个官方技能同名冲突、4 个相关角色，poteto-mode 同时出现 user 与 pstack 来源。临时 HOME 仍指向同一官方插件，冲突 0、相关角色 2。检查程序退出 1。临时 HOME 未加载原规则，故另做固定规则的目录实验。

| 同一临时规则，官方 60 项 | 新增同名技能 | poteto-agent 来源数 |
| --- | ---: | ---: |
| 空白基线 | 0 | 1 |
| 仅共享 .agents 技能 | 1 | 1 |
| 共享 .agents 技能和全局 .claude 角色 | 1 | 2 |
| 全局 .claude 技能和角色 | 1 | 2 |
| 私有 claude-profile 技能和角色 | 0 | 1 |

另一次将样本置于临时 HOME 的 .grok 时，GROK_HOME 仍指向官方插件所在的另一个目录。该行不能用于判断实际 GROK_HOME 的技能目录可见性。所有目录实验均只反映发现结果。

| 参考仓库与版本 | 处理的问题 | 不能据此承诺的行为 |
| --- | --- | --- |
| [Tauri-EPO db1b064](https://github.com/Tauri-EPO/pstack-orca/blob/db1b064eb9712b30543fcbaf69d47c7642434ea4/skill-placement.mjs#L22-L26) | [更新只刷新已有入口](https://github.com/Tauri-EPO/pstack-orca/blob/db1b064eb9712b30543fcbaf69d47c7642434ea4/skill-placement.mjs#L356-L376)。Claude、Codex、Grok 仍分别用 .claude、.agents、.grok。 | 无法阻止扫描共享位置。 |
| [posaune0423 807086a](https://github.com/posaune0423/pstack-orca/blob/807086a07d63d87a13051a4a382e380f6e8b4485/orca/skills.ts#L1-L13) | 按文件校验归属。[测试](https://github.com/posaune0423/pstack-orca/blob/807086a07d63d87a13051a4a382e380f6e8b4485/tests/orca_plugin_test.ts#L112-L128)确认未专门写入 Grok。 | .agents 下的技能和 .claude 下的角色仍可能被发现。 |
| [yohaneowo 4952d07](https://github.com/yohaneowo/pstack-orca-sync/blob/4952d07cec37d8b62e495152b4fe46c19efb4081/skill-placement.mjs#L33-L37) | 按目标写入全局技能目录。 | 未找到双端隔离回归。 |
| [zhigang1992 836ec9c](https://github.com/zhigang1992/pstack-orca/blob/836ec9c5207d54ce2daf9b028e00bc1ed66e2ae1/scripts/install-harnesses.sh#L18-L29) | 支持项目级或用户级链接。 | 项目级减少影响范围。同一项目中的宿主仍需核对来源。 |

## 消耗

只读获取公开源代码，读取本机登记状态，运行本地发现命令。没有提交模型请求，没有写入真实宿主的技能或配置。

## 处置

供 AC-001 判定证据适用范围。没有安装或运行四个参考仓库的完整产品。目录样本不能推出这些产品各自的实际冲突数。当前用户资料不进入交付。
