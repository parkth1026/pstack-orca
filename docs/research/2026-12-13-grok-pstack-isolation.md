# Grok 原版与 pstack-orca 共用用户目录的冲突实测

2026-12-13 · Windows · [冲突治理 #5](https://github.com/parkth1026/pstack-orca/issues/5) · [适配范围 #7](https://github.com/parkth1026/pstack-orca/issues/7) · [路线图 #3](https://github.com/parkth1026/pstack-orca/issues/3)

**切换前基线 FAIL。** Grok 发现了官方插件的 60 个技能，60 个均有同名用户技能。按用户技能目录的 `.pstack-orca.json` 归属标记核对，57 个来自本机已安装的 pstack-orca。另 3 个是 parking-agents 独立管理的 `tdd`、`teach`、`unslop`。Grok 同时发现了两套同名角色。尚无证据表明某次真实任务已经选错角色或写错模型文件。

**本机切换后**　[实际回读与边界](2026-12-13-five-host-isolation/deployment.md)。本机已完成切换。Grok 的 60 个官方技能和 2 个官方角色仍在，移植版入口为 0。重名由 60 个降至 3 个，均来自独立技能。原版模型规则与旧模型文件未改。

**后续研究**　[五宿主隔离方案与复测](2026-12-13-five-host-isolation/README.md)已给出各宿主入口、双向发现结果、模型路径、委派限制和迁移步骤。本文保留首次测量的条件和结果。

## 需要保护的使用场景

用户在 Grok Build 中测试官方 pstack，以此对照 Codex、Claude Code、Antigravity 等宿主运行的移植版。两边应能同时工作、分别配置模型、独立升级和卸载。建议 Orca 启动的 Grok 也默认使用官方插件。具体接入方式见后续研究。

## 受控实验

固定当前仓库、Grok 可执行文件和真实 `GROK_HOME`。仅对子进程切换 `HOME` 和 `USERPROFILE`。第 2 至 6 行在同一个临时目录逐步加入文件。每次都运行 `grok inspect --json`。角色数只统计 poteto-agent 和 comment-sicko 及其插件命名版本。

| 用户目录内容 | 官方技能 | 重名 | 相关角色 | 发现原版模型规则 |
|---|---:|---:|---:|---|
| 1. 真实环境 | 60 | 60 | 4 | 是 |
| 2. 空白目录 | 60 | 0 | 2 | 否 |
| 3. 加入原版模型规则 | 60 | 0 | 2 | 是 |
| 4. 再加入三个独立技能 | 60 | 3 | 2 | 是 |
| 5. 再加入 Claude 的两个移植角色 | 60 | 3 | 4 | 是 |
| 6. 再加入 Claude 的移植技能 | 60 | 60 | 4 | 是 |

第 3 行是有效的发现层对照。第 2 行虽然也没有重名，却丢失了原版模型规则。第 5 行说明只查技能会漏掉角色。第 6 行没有复制任何 pstack-orca 的 `~/.agents/skills` 入口，仅 Claude 路径就能恢复全部 57 个移植版重名。

## 从入口到模型配置

| 环节 | 已核实的事实 | 尚不能下的结论 |
|---|---|---|
| 技能发现 | Grok 同时列出 `/user:poteto-mode` 和 `/pstack:poteto-mode`。前者来自 `~/.agents/skills`，后者来自官方插件。setup-pstack 也有两项 | 裸命令在每种交互模式下实际选择哪项 |
| 子任务 | 原版 poteto-mode 指示使用 `poteto-agent`。Grok 发现 `~/.claude/agents` 的两个用户角色，也发现 `pstack:poteto-agent` 和 `pstack:comment-sicko`。用户版 poteto-agent 要求先读 Orca 适配表 | 通过官方入口启动的任务是否实际选中过用户角色 |
| 模型读写 | 原版 setup-pstack 指定 `~/.cursor/rules/pstack-models.mdc`。Grok 在 projectInstructions 中列出该文件。移植版入口先读适配表，后者将目标映射到本机已安装包的 `~/.pstack-orca/pstack-models.md` | 哪次历史调用读取或写入过另一方配置 |
| 反向影响 | 移植版仍保留部分上游 Cursor 路径文字，依赖适配表进行转换 | Codex、Claude、Antigravity 是否实际使用过原版规则 |

两个文件都存在。去掉原版 YAML frontmatter（文件头元数据）并清除首尾空白后，正文一致。用模型输出相似性判断配置来源会漏报。此次只比较内容，不发布个人模型配置。

## 版本和证据

- Grok 2.0.15，构建 f5c6f2a85b5a，public 1.0.106。官方插件和移植版都标为 pstack 0.15.51，上游提交不同。
- 官方插件注册记录位于 `~/.grok/installed-plugins/registry.json`。上游为 [bcb1b6a 的 setup-pstack](https://github.com/cursor/plugins/blob/bcb1b6a7e2ff21ce0adcc5810bf5fbfb5879805a/pstack/skills/setup-pstack/SKILL.md#L8-L48) 和 [poteto-mode](https://github.com/cursor/plugins/blob/bcb1b6a7e2ff21ce0adcc5810bf5fbfb5879805a/pstack/skills/poteto-mode/SKILL.md#L88)。
- 本机移植版 VERSION 记录上游 a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e。对照 [9b74317 的安装目录](https://github.com/parkth1026/pstack-orca/blob/9b7431786aa1c747159beabd6094f781eff24639/skill-placement.mjs#L26-L42)、[角色指令](https://github.com/parkth1026/pstack-orca/blob/9b7431786aa1c747159beabd6094f781eff24639/agent-placement.mjs#L56-L70)和[模型规则](https://github.com/parkth1026/pstack-orca/blob/9b7431786aa1c747159beabd6094f781eff24639/adapter/orca.md#L63-L85)。本报告描述本机已安装版本，未把工作区修复视为已部署。
- 本机 Grok 指南 `~/.grok/docs/user-guide/08-skills.md` 的 Skill Locations 说明 Grok 会扫描 .grok、.agents、.claude 和 .cursor。旧调研中“两处目录覆盖五宿主”只能说明可发现性，不能证明隔离。

## 复现方法

在该仓库运行以下 PowerShell。只输出相关来源、命令和数量。完整 inspect 输出可能包含私人配置，不应直接上传。

```powershell
grok --version
grok plugin list
$r = grok inspect --json | ConvertFrom-Json
$p = @($r.skills | Where-Object { $_.source.plugin_name -eq 'pstack' })
$p.Count
@($p | Where-Object collidesWith).Count
$r.skills | Where-Object { $_.source.type -eq 'user' -and $_.name -in $p.name } |
  Group-Object { Test-Path (Join-Path (Split-Path $_.source.path) '.pstack-orca.json') } |
  Select-Object Name, Count
$r.skills | Where-Object { $_.name -in 'poteto-mode','setup-pstack' } |
  Select-Object name, invocableAs, @{n='path';e={$_.source.path}}
$r.agents | Where-Object { $_.name -match 'poteto-agent|comment-sicko' } |
  Select-Object name, @{n='path';e={$_.source.path}}
$r.projectInstructions | Where-Object { $_.path -match 'pstack-models' } | Select-Object path
```

下列 Python 脚本按本机 Windows 安装布局复现六组实验。仅复制规则、角色和技能入口文件到临时目录。临时目录随实验结束删除。脚本不启动模型，不执行技能。

```python
from pathlib import Path
import json, os, shutil, subprocess, tempfile

home = Path.home()
grok = home / ".grok"

def inspect(label, env):
    raw = subprocess.check_output([grok / "bin/agent-host.exe", "inspect", "--json"], env=env)
    data = json.loads(raw)
    skills = [s for s in data["skills"] if s["source"].get("plugin_name") == "pstack"]
    roles = [a["name"] for a in data["agents"]
             if a["name"].split(":")[-1] in ("poteto-agent", "comment-sicko")]
    rule = any("pstack-models.mdc" in t.get("path", "") for t in data["projectInstructions"])
    print(label, len(skills), sum(bool(s.get("collidesWith")) for s in skills), len(roles), rule)

inspect("actual", os.environ)
with tempfile.TemporaryDirectory() as tmp:
    env = dict(os.environ, GROK_HOME=str(grok), HOME=tmp, USERPROFILE=tmp)
    def copy(rel):
        dest = Path(tmp) / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(home / rel, dest)

    inspect("empty", env)
    copy(".cursor/rules/pstack-models.mdc")
    inspect("official rule", env)
    for name in ("tdd", "teach", "unslop"):
        copy(f".agents/skills/{name}/SKILL.md")
    inspect("independent skills", env)
    for name in ("poteto-agent", "comment-sicko"):
        copy(f".claude/agents/{name}.md")
    inspect("Claude roles", env)
    for marker in (home / ".claude/skills").glob("*/.pstack-orca.json"):
        copy(marker.parent.relative_to(home) / "SKILL.md")
    inspect("Claude skills", env)
```

## 建议的验收边界

1. #5 在默认启动环境验证官方技能完整、无同名用户入口、无移植角色、原版规则仍加载。单独处理三个独立技能，保留它们在其他宿主的功能。
2. #7 在隔离测试环境给两套配置设置可区分的模型预算。分别执行 setup-pstack，核对写入路径和另一方文件哈希。执行 poteto-mode，核对实际角色来源、适配表和模型选择。
3. #6 双向演练升级、卸载和并发使用。验证对侧配置、技能、角色和其他用户技能保持原状。
4. 优先验证 Orca 私有目录和宿主专用加载机制。切换整个用户目录只用于对照实验。当前尚未验证五个宿主的登录、MCP、其他技能和项目配置能否全部保留。

**首次实验状态**　真实环境发现层 FAIL。临时目录第 3 组发现层 PASS。真实任务读写、跨宿主委派、双向升级与卸载 NOT_RUN。没有修改用户配置或移除任何技能。
