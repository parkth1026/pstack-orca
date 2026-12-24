import { randomBytes } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { hasSymlinkSegment, resolveConfigPath, resolveHome } from './install.mjs'

export const PROMPT_CATEGORIES = ['hands-off', 'daily', 'understand', 'design', 'verify', 'custom']
const CATEGORY_SET = new Set(PROMPT_CATEGORIES)
const EDITABLE_FIELDS = ['title', 'category', 'when', 'example', 'template', 'skill']
const PLACEHOLDER_RE = /<([^<>\r\n]{1,40})>/g
const MAX_FIELD_LEN = 4000

export const BUILTIN_PROMPTS = [
  {
    id: 'verify-skill',
    category: 'hands-off',
    stage: 'L0',
    skill: '/create-verification-skill',
    zh: {
      title: 'L0 前置：为项目建真实验证技能',
      when: '首次在新仓库启用 pstack，或想升级到放心挂机前，先让 Agent 拥有你自己用的启动与验真脚本。',
      example: '/create-verification-skill',
      template: '/create-verification-skill <可选：重点覆盖的核心功能或启动入口>',
    },
    en: {
      title: 'L0 Prereq: Create project verify skill',
      when: 'Run once per repo before trusting autonomous loops so agents prove behavior against the real app.',
      example: '/create-verification-skill',
      template: '/create-verification-skill <optional: core feature or entry point>',
    },
  },
  {
    id: 'formal-verify',
    category: 'hands-off',
    stage: 'L0',
    skill: '/create-formal-verification-skill',
    zh: {
      title: 'L0 进阶：并发/状态机形式化验真',
      when: '重试、并发锁、状态机或解析器存在单测覆盖不到的边界，用 TLA+/形式化模型兜底。',
      example: '/create-formal-verification-skill 作业租约与重试逻辑：同一任务绝不能并发跑两次。',
      template: '/create-formal-verification-skill <关键模块>：<绝不能被破坏的不变量>',
    },
    en: {
      title: 'L0 Advanced: Formal verification skill',
      when: 'Lock down races, retries, state machines, or parsers that ordinary unit tests miss.',
      example: '/create-formal-verification-skill job lease and retry logic. a job must never run twice at once.',
      template: '/create-formal-verification-skill <module>. <invariant that must never break>.',
    },
  },
  {
    id: 'overnight-task',
    category: 'hands-off',
    stage: 'L3',
    skill: '/poteto-mode · Autonomous run',
    zh: {
      title: 'L3 单任务过夜契约（4 要素齐全）',
      when: '满足 4 条信任条件后离开电脑：独立 worktree + 可判红绿检查 + 预授提交权限 + 决策日志 + 死胡同逃生阀。',
      example: "/poteto-mode im going to bed. 在基于 main 的新 worktree 把所有调用方迁到新 parser。done means 零旧调用方、parser 全部 fixture 通过、旧 API 已删。keep a decision log. don't ask before committing. if stuck after 3 tries, stop and write up why.",
      template: "/poteto-mode im going to bed. 在基于 <base> 的新 worktree 完成 <目标>。done means <可判红绿的检查命令与验收条件>。keep a decision log. don't ask before committing. if stuck after <N> failed attempts, stop and write up why.",
    },
    en: {
      title: 'L3 Overnight contract (all 4 guardrails)',
      when: 'Step away safely after verify skills exist: isolated worktree, pass/fail checks, commit permission, decision log, escape hatch.',
      example: "/poteto-mode im going to bed. migrate every caller to the new parser in a fresh worktree off main. done means zero old callers, all parser fixtures pass, old api deleted. keep a decision log. don't ask before committing. if truly stuck, stop and write up why.",
      template: "/poteto-mode im going to bed. <goal> in a fresh worktree off <base>. done means <pass/fail checks>. keep a decision log. don't ask before committing. if truly stuck, stop and write up why.",
    },
  },
  {
    id: 'autopilot-stack',
    category: 'hands-off',
    stage: 'L3',
    skill: '/poteto-mode · Autopilot-stack',
    zh: {
      title: 'L3 多 PR 队列挂机（醒来自己审合并）',
      when: '有一批独立需求/修复想一夜做成多个已验真 PR，保留最终合并决定权给自己。',
      example: "/poteto-mode autopilot these changes, but don't merge. 每个 PR 独立验真，明早我来审并合并：<清单>",
      template: "/poteto-mode autopilot these changes, but don't merge. 每个 PR 独立建并验真，明早我审核合并：<变更清单>",
    },
    en: {
      title: 'L3 Multi-PR queue (verify only, no merge)',
      when: 'Build and independently verify a queue of PRs overnight while keeping merge approval in your hands.',
      example: "/poteto-mode autopilot these five changes, but don't merge. i'll land them in the morning.",
      template: "/poteto-mode autopilot these changes, but don't merge. i'll land them in the morning: <list of changes>",
    },
  },
  {
    id: 'autopilot-full',
    category: 'hands-off',
    stage: 'L3',
    skill: '/poteto-mode · Autopilot-full',
    zh: {
      title: 'L3 多 PR 全自动队列（含独立验真合并）',
      when: '每个 PR 互不依赖且仓库有完整验证技能与 CI 门禁，由独立 verifier swarm 验真通过后自动合并。',
      example: '/poteto-mode full autopilot on this queue. each item is independent. i want them merged by morning: <清单>',
      template: '/poteto-mode full autopilot on this queue. each item is independent. i want them merged by morning: <独立任务清单>',
    },
    en: {
      title: 'L3 Multi-PR full autopilot (verify + merge)',
      when: 'Run independent PRs end to end with a fresh verifier swarm gating each merge.',
      example: '/poteto-mode full autopilot on this queue. each item is independent. i want them merged by morning.',
      template: '/poteto-mode full autopilot on this queue. each item is independent. i want them merged by morning: <list of tasks>',
    },
  },
  {
    id: 'morning-audit',
    category: 'hands-off',
    stage: 'L3',
    skill: '/show-me-your-work',
    zh: {
      title: '醒来审计决策日志（只看高风险项）',
      when: '过夜跑完后不想翻几百行对话，让异构模型先审 decisions.tsv 并列出 Attention 清单。',
      example: '/show-me-your-work catch me up on what you did last night',
      template: '/show-me-your-work catch me up on <任务或昨夜运行>',
    },
    en: {
      title: 'Morning audit of decision log',
      when: 'Review overnight runs via a cross-model audit of decisions.tsv starting from the Attention section.',
      example: '/show-me-your-work catch me up on what you did last night',
      template: '/show-me-your-work catch me up on <what ran while away>',
    },
  },
  {
    id: 'ketchup',
    category: 'hands-off',
    stage: 'L3',
    skill: '/ketchup',
    zh: {
      title: '快速同步进展与待拍板项',
      when: '离开一段时间回来，只读总结自上次消息以来的变更与所有等你决定的卡点。',
      example: '/ketchup',
      template: '/ketchup',
    },
    en: {
      title: 'Catch up + pending decisions',
      when: 'Read-only plain-language summary of changes since your last message and every call waiting on you.',
      example: '/ketchup',
      template: '/ketchup',
    },
  },
  {
    id: 'pause-pickup',
    category: 'hands-off',
    stage: 'L3',
    skill: '/poteto-mode · Pause / Pickup',
    zh: {
      title: '安全暂停 / 新会话续接分支',
      when: '中途要合盖、重启或换会话接手未完成工作，写干净断点提交与交接笔记。',
      example: '/poteto-mode pause safely',
      template: '/poteto-mode <pause safely 或 take over this branch>',
    },
    en: {
      title: 'Pause safely / pick up branch',
      when: 'Write a clean checkpoint commit and handoff note, or resume an in-flight branch in a fresh chat.',
      example: '/poteto-mode pause safely',
      template: '/poteto-mode <pause safely | take over this branch>',
    },
  },
  {
    id: 'bug-fix',
    category: 'daily',
    stage: 'L1',
    skill: '/poteto-mode · Bug fix',
    zh: {
      title: '修 Bug（先复现再修 + 真实输出）',
      when: '定位并修复缺陷；加 "repro first" 强制先拿到失败复现再动手，拒绝猜修。',
      example: '/poteto-mode 重试中途落盘时会写出重复行。repro first, then fix and verify.',
      template: '/poteto-mode <Bug 现象与触发条件>。repro first, then fix and verify, 附上修复前后真实输出。',
    },
    en: {
      title: 'Bug fix (repro first + real proof)',
      when: 'Force a failing reproduction before editing, then prove the root-cause fix against the real output.',
      example: '/poteto-mode export writes duplicate rows on mid-run retry. repro first, then fix and verify.',
      template: '/poteto-mode <symptom and trigger>. repro first, then fix and verify with real before/after output.',
    },
  },
  {
    id: 'feature',
    category: 'daily',
    stage: 'L1',
    skill: '/poteto-mode · Feature',
    zh: {
      title: '加新功能（带不变量与双端验真）',
      when: '新增或修改行为；提前写明什么不能变以及怎么验真，让 playbook 自动规划数据结构与验证。',
      example: '/poteto-mode 给这个命令增加 --json 参数。原有文本输出保持字节一致，两端都跑真实命令验证。',
      template: '/poteto-mode 新增 <功能目标>。<不能破坏的不变量> 保持不变。用 <验收命令> 验证全部路径。',
    },
    en: {
      title: 'Build feature with invariants',
      when: 'State desired behavior, what must stay unchanged, and the exact verification check.',
      example: '/poteto-mode add a --json flag to this command. text output stays byte-identical. verify both.',
      template: '/poteto-mode build <feature>. <invariant> stays unchanged. verify with <check command>.',
    },
  },
  {
    id: 'refactor',
    category: 'daily',
    stage: 'L1',
    skill: '/poteto-mode · Refactoring',
    zh: {
      title: '零回归重构（先锁基线再删改）',
      when: '只调代码结构不改外部行为；强制先录基线输出，改完对比证明零回归。',
      example: '/poteto-mode 把解析逻辑收拢到一个模块，行为零变化。先录基线输出，改完对比证明一致。',
      template: '/poteto-mode 重构 <模块或文件>，行为零变化。先记录当前基线输出，改完对比证明一致。',
    },
    en: {
      title: 'Behavior-preserving refactor',
      when: 'Pin baseline behavior before moving structure and prove zero drift after.',
      example: '/poteto-mode move parsing into one module, zero behavior change. record output first and prove identical after.',
      template: '/poteto-mode refactor <module>, zero behavior change. record baseline output first and prove it matches after.',
    },
  },
  {
    id: 'perf',
    category: 'daily',
    stage: 'L1',
    skill: '/poteto-mode · Perf issue',
    zh: {
      title: '性能优化（先采样实测再动手）',
      when: '排查慢操作或回归；给出具体数字，要求先 trace 找瓶颈，改完用 benchmark-checklist 核验。',
      example: '/poteto-mode 启动在这个样例上耗时 1.8s。先 trace 找到实测瓶颈，修复并给优化前后数据。',
      template: '/poteto-mode <操作> 在 <样例> 耗时 <当前耗时>。先 trace 定位实测瓶颈，再改并给前后对比数据。',
    },
    en: {
      title: 'Perf fix (trace first, measure after)',
      when: 'Fix a measured slowness with profiling evidence and vetted before/after numbers.',
      example: '/poteto-mode startup takes 1.8s on this fixture. trace it, fix the measured cause, show before and after.',
      template: '/poteto-mode <operation> takes <time> on <fixture>. trace the real bottleneck, fix it, and show before/after.',
    },
  },
  {
    id: 'tdd',
    category: 'daily',
    stage: 'L1',
    skill: '/tdd',
    zh: {
      title: '廉价单测路径直接走 TDD',
      when: '已在上下文中聊清缺陷且本地测试跑得快，先写红测再写最小修复。',
      example: '/tdd implement',
      template: '/tdd <implement 或 具体待测行为>',
    },
    en: {
      title: 'Red-green TDD fix',
      when: 'Write the smallest failing test first when a fast local test path exists.',
      example: '/tdd implement',
      template: '/tdd <implement or behavior to test first>',
    },
  },
  {
    id: 'how-why',
    category: 'understand',
    stage: 'L1',
    skill: '/how · /why · /teach',
    zh: {
      title: '改前摸清机制与历史决策',
      when: '接手陌生模块或怀疑某段奇怪代码存在历史约束，先只读查实代码与提交记录。',
      example: '/how 任务取消链路怎么走？查一下有没有 N+1 查询？',
      template: '/<how 或 why 或 teach> <模块或问题>？只读调查，先不改代码。',
    },
    en: {
      title: 'Trace mechanics and commit history first',
      when: 'Investigate how a subsystem works or why a quirk exists from code and git history before editing.',
      example: '/how do we cancel runs? do we have an n+1 when looking up runs?',
      template: '/<how | why | teach> <subsystem or question>? read-only, do not edit yet.',
    },
  },
  {
    id: 'reframe-sharpen',
    category: 'understand',
    stage: 'L1',
    skill: '/in-your-own-words · /sharpen · /reframe',
    zh: {
      title: '需求模糊先复述 / 磨深提示词',
      when: '贴了复杂报错怕 Agent 误解，或任务很大想在开跑前把 Prompt 磨深并先做小实验。',
      example: '/sharpen 帮我给这个同步引擎做断点续传和冲突恢复',
      template: '/<in-your-own-words 或 sharpen 或 reframe> <原始需求或背景>',
    },
    en: {
      title: 'Playback, sharpen, or reframe prompt',
      when: 'Catch misunderstandings before code changes, or deepen an ambiguous brief before running.',
      example: '/sharpen add resumable sync and conflict recovery to this engine',
      template: '/<in-your-own-words | sharpen | reframe> <raw goal or context>',
    },
  },
  {
    id: 'blast-radius',
    category: 'understand',
    stage: 'L1',
    skill: '/blast-radius',
    zh: {
      title: '动刀前实测爆炸半径',
      when: '看似只改一小处，但担心牵连隐蔽调用方或共享状态，要求跑代码证明安全前提。',
      example: '/blast-radius 修改 config.json 中 routing 字段的空对象语义会影响哪些路径？',
      template: '/blast-radius <准备修改的符号、字段或行为>',
    },
    en: {
      title: 'Prove blast radius before changing',
      when: 'Find everything a small-looking edit could break and prove the safety invariant by running code.',
      example: '/blast-radius changing how empty routing objects are normalized in config.json',
      template: '/blast-radius <symbol, schema, or behavior you plan to change>',
    },
  },
  {
    id: 'architect',
    category: 'design',
    stage: 'L2',
    skill: '/architect',
    zh: {
      title: '跨模块先定类型与边界',
      when: '改动跨越函数或模块边界，先对比两套结构并锁死调用方接口再写实现。',
      example: '/architect 写代码前先设计导入流水线的类型和模块边界，重点保证调用方极简。',
      template: '/architect 写代码前先设计 <模块或接口>，重点约束：<核心目标或调用方式>。',
    },
    en: {
      title: 'Settle types and module shape first',
      when: 'Compare two concrete shapes with types and ownership before locking in cross-boundary code.',
      example: '/architect design the import pipeline before writing code. i care most about caller ergonomics.',
      template: '/architect design <module or interface> before writing code. focus on <constraints>.',
    },
  },
  {
    id: 'arena',
    category: 'design',
    stage: 'L2',
    skill: '/arena',
    zh: {
      title: '多 CLI 方案擂台赛 + 跨厂商裁判',
      when: '关键设计/实现有多种可行路径，并行跑多份候选，由不同厂商裁判打分并嫁接最佳部分。',
      example: '/arena 按原话并发 3 路实现缓存键设计，跨厂商评审后嫁接最优解并验证。',
      template: '/arena <任务描述>，并发 <3> 路候选，跨厂商评审后选基线嫁接最优方案并验证。',
    },
    en: {
      title: 'Multi-CLI bakeoff with cross-vendor judge',
      when: 'Run N parallel attempts on a high-stakes design, score via cross-vendor judge, and graft the best parts.',
      example: '/arena this, 3 candidates. the cache key format is expensive to change later.',
      template: '/arena <task>, <3> candidates. compare proposals, graft the best parts, and verify.',
    },
  },
  {
    id: 'swarm',
    category: 'design',
    stage: 'L2',
    skill: '/swarm',
    zh: {
      title: '并行分片扫描 / 多路独立检查',
      when: '需要对多个目录、包或回归切片并行跑相同检查，汇总成一份报告。',
      example: '/swarm 对 packages/ 下每个包独立运行 check.sh，每包一个 worker，汇总成一份报告。',
      template: '/swarm 并行检查 <目标列表或目录>，每片独立验证 <检查项>，最后汇总一份报告。',
    },
    en: {
      title: 'Parallel slice sweep / coverage swarm',
      when: 'Fan out independent workers across packages, slices, or race checks and aggregate one report.',
      example: '/swarm check every package under packages/ against its check.sh. one worker per package. one report.',
      template: '/swarm check <targets> for <condition>. one worker per slice. one aggregated report.',
    },
  },
  {
    id: 'interrogate',
    category: 'design',
    stage: 'L2',
    skill: '/interrogate',
    zh: {
      title: '多模型对抗挑刺（只留实跑证明的问题）',
      when: '提 PR 或合并前让不同模型尝试攻破当前改动，凡没实跑证明的臆想直接剔除。',
      example: '/interrogate review this branch against main',
      template: '/interrogate review <this pr / current diff / branch>',
    },
    en: {
      title: 'Adversarial multi-model review',
      when: 'Have different models try to break your diff; keep only findings proven by an actual run.',
      example: '/interrogate review this pr.',
      template: '/interrogate review <this pr or diff>',
    },
  },
  {
    id: 'clean-pr',
    category: 'verify',
    stage: 'L2',
    skill: '/no-comments · /unslop · Open PR',
    zh: {
      title: '提交前去废话注释并拆成干净 PR',
      when: '功能做完准备送审：先用 Comment Sicko 剥离多余注释，去 AI 腔后整理小而有序的提交。',
      example: '/no-comments the diff，再用 /poteto-mode open the pr，小步有序提交并附验证证据。',
      template: '/no-comments <范围> 并清理多余实现，随后 /poteto-mode open the pr（小步提交 + 真实证据）。',
    },
    en: {
      title: 'Strip comments and open clean PR',
      when: 'Run Comment Sicko on the diff, unslop prose, and open a PR with small ordered commits and proof.',
      example: '/no-comments the diff, then /poteto-mode open the pr. small ordered commits, evidence in body.',
      template: '/no-comments <scope>, then /poteto-mode open the pr. small ordered commits, evidence in description.',
    },
  },
  {
    id: 'babysit-ship',
    category: 'verify',
    stage: 'L2',
    skill: '/poteto-mode · Babysit / Shipping',
    zh: {
      title: '盯 PR 变绿 / 逐个独立验真合栈',
      when: 'PR 已开不想人工刷 CI 和机器人评论；或绿灯栈准备合入前让独立验证器逐个把关。',
      example: '/poteto-mode babysit pr 123. get it green.',
      template: '/poteto-mode <babysit this pr. get it green | land the stack>',
    },
    en: {
      title: 'Babysit PR to green / land verified stack',
      when: 'Triage CI failures and review threads sceptically, or independently verify and merge a PR stack bottom-up.',
      example: '/poteto-mode babysit this pr. get it green.',
      template: '/poteto-mode <babysit this pr. get it green | land the stack>',
    },
  },
  {
    id: 'reflect-correct',
    category: 'verify',
    stage: 'L2',
    skill: '/reflect · /correct · /automate-me',
    zh: {
      title: '把反复踩的坑固化成规则/门禁',
      when: '发现自己在多次对话里重复纠正同一类错误，把教训固化进架构/类型/lint/测试/技能。',
      example: '/correct 挖掘最近提交和评审中 Agent 反复犯的错，把能用类型/lint/测试锁死的都固化。',
      template: '/<reflect 或 correct 或 automate-me> <补充范围或本次教训>',
    },
    en: {
      title: 'Encode repeated mistakes into guardrails',
      when: 'Mine recurring agent mistakes and fix them in architecture, types, lint, CI, tests, or skills.',
      example: '/correct',
      template: '/<reflect | correct | automate-me> <optional scope or lesson>',
    },
  },
]

const BUILTIN_MAP = new Map(BUILTIN_PROMPTS.map((item) => [item.id, item]))

export function resolvePromptsPath(home, explicitHome) {
  return join(dirname(resolveConfigPath(home, explicitHome)), 'prompts.json')
}

export function extractPlaceholders(template) {
  if (typeof template !== 'string' || !template) return []
  const seen = new Set()
  const out = []
  for (const match of template.matchAll(PLACEHOLDER_RE)) {
    const key = match[1].trim()
    if (key && !seen.has(key)) {
      seen.add(key)
      out.push(key)
    }
  }
  return out
}

export function fillTemplate(template, values = {}) {
  if (typeof template !== 'string') return ''
  return template.replace(PLACEHOLDER_RE, (full, rawKey) => {
    const key = rawKey.trim()
    const val = values?.[key]
    return typeof val === 'string' && val.trim().length > 0 ? val : full
  })
}

function emptyStore() {
  return { version: 1, overrides: {}, custom: [], deletedBuiltinIds: [], pinnedIds: [] }
}

function cleanString(value, field, { required = false } = {}) {
  if (value === undefined || value === null) {
    return required ? { error: `${field} is required` } : { value: '' }
  }
  if (typeof value !== 'string') return { error: `${field} must be a string` }
  const trimmed = value.trim()
  if (required && !trimmed) return { error: `${field} must not be empty` }
  if (trimmed.length > MAX_FIELD_LEN) return { error: `${field} exceeds ${MAX_FIELD_LEN} characters` }
  return { value: trimmed }
}

function validatePromptInput(input, { requireAll = true } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, code: 'invalid_config', message: 'Prompt item must be an object' }
  }
  const out = {}
  const title = cleanString(input.title, 'title', { required: requireAll })
  if (title.error) return { ok: false, code: 'invalid_config', message: title.error }
  if (input.title !== undefined) out.title = title.value

  const template = cleanString(input.template, 'template', { required: requireAll })
  if (template.error) return { ok: false, code: 'invalid_config', message: template.error }
  if (input.template !== undefined) out.template = template.value

  const when = cleanString(input.when, 'when')
  if (when.error) return { ok: false, code: 'invalid_config', message: when.error }
  if (input.when !== undefined) out.when = when.value

  const example = cleanString(input.example, 'example')
  if (example.error) return { ok: false, code: 'invalid_config', message: example.error }
  if (input.example !== undefined) out.example = example.value

  const skill = cleanString(input.skill, 'skill')
  if (skill.error) return { ok: false, code: 'invalid_config', message: skill.error }
  if (input.skill !== undefined) out.skill = skill.value

  if (input.category !== undefined) {
    if (typeof input.category !== 'string' || !CATEGORY_SET.has(input.category)) {
      return { ok: false, code: 'invalid_config', message: `Unsupported prompt category: ${String(input.category)}` }
    }
    out.category = input.category
  } else if (requireAll) {
    out.category = 'custom'
  }
  return { ok: true, value: out }
}

function writeAtomic(filePath, content, stopRoot) {
  if (hasSymlinkSegment(filePath, stopRoot)) {
    throw Object.assign(new Error(`Refusing to write through symlink: ${filePath}`), { code: 'EACCES' })
  }
  mkdirSync(dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  writeFileSync(tmpPath, content, 'utf8')
  try {
    renameSync(tmpPath, filePath)
  } catch (err) {
    try { unlinkSync(tmpPath) } catch {}
    throw err
  }
}

export function readPromptsStore({ home, explicitHome } = {}) {
  const filePath = resolvePromptsPath(home, explicitHome)
  if (!existsSync(filePath)) return { ok: true, path: filePath, store: emptyStore() }
  const st = lstatSync(filePath)
  if (st.isSymbolicLink()) {
    return { ok: false, code: 'io_error', message: `Refusing to read symlinked prompts file: ${filePath}` }
  }
  let parsed
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'))
  } catch (err) {
    return { ok: false, code: 'invalid_config', message: `Malformed prompts.json: ${err.message}` }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, code: 'invalid_config', message: 'prompts.json root must be an object' }
  }
  const store = emptyStore()
  // Every mutation rewrites the whole file, so an entry skipped here would be erased by the next save.
  const invalid = (where, message) => ({ ok: false, code: 'invalid_config', message: `prompts.json ${where}: ${message}` })
  const { overrides = {}, custom = [] } = parsed
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) return invalid('overrides', 'must be an object')
  if (!Array.isArray(custom)) return invalid('custom', 'must be an array')
  for (const [id, patch] of Object.entries(overrides)) {
    const checked = validatePromptInput(patch, { requireAll: false })
    if (!checked.ok) return invalid(`overrides.${id}`, checked.message)
    if (Object.keys(checked.value).length > 0) store.overrides[id] = checked.value
  }
  for (const [index, raw] of custom.entries()) {
    const id = typeof raw?.id === 'string' ? raw.id.trim() : ''
    if (!id || BUILTIN_MAP.has(id)) return invalid(`custom[${index}]`, 'id must be a non-empty string that is not a built-in id')
    const checked = validatePromptInput(raw, { requireAll: true })
    if (!checked.ok) return invalid(`custom[${index}] (${id})`, checked.message)
    store.custom.push({ id, ...checked.value })
  }
  if (Array.isArray(parsed.deletedBuiltinIds)) {
    store.deletedBuiltinIds = [...new Set(parsed.deletedBuiltinIds.filter((id) => typeof id === 'string' && BUILTIN_MAP.has(id)))]
  }
  if (Array.isArray(parsed.pinnedIds)) {
    store.pinnedIds = [...new Set(parsed.pinnedIds.filter((id) => typeof id === 'string' && id.trim().length > 0))]
  }
  return { ok: true, path: filePath, store }
}

function writePromptsStore(store, { home, explicitHome } = {}) {
  const root = resolveHome(home)
  const filePath = resolvePromptsPath(home, explicitHome)
  const stopRoot = !explicitHome && process.env.XDG_CONFIG_HOME ? dirname(filePath) : root
  writeAtomic(filePath, `${JSON.stringify(store, null, 2)}\n`, stopRoot)
  return filePath
}

export function listPrompts({ home, explicitHome, lang = 'zh' } = {}) {
  const read = readPromptsStore({ home, explicitHome })
  if (!read.ok) return read
  const { store, path } = read
  const loc = lang === 'en' ? 'en' : 'zh'
  const deleted = new Set(store.deletedBuiltinIds)
  const pinned = new Set(store.pinnedIds)
  const items = []

  for (const preset of BUILTIN_PROMPTS) {
    if (deleted.has(preset.id)) continue
    const base = preset[loc]
    const override = store.overrides[preset.id]
    const merged = {
      id: preset.id,
      category: override?.category ?? preset.category,
      stage: preset.stage,
      skill: override?.skill !== undefined ? override.skill : preset.skill,
      title: override?.title ?? base.title,
      when: override?.when !== undefined ? override.when : base.when,
      example: override?.example !== undefined ? override.example : base.example,
      template: override?.template ?? base.template,
      builtin: true,
      customized: Boolean(override && Object.keys(override).length > 0),
      pinned: pinned.has(preset.id),
    }
    items.push({ ...merged, placeholders: extractPlaceholders(merged.template) })
  }

  for (const custom of store.custom) {
    items.push({
      ...custom,
      builtin: false,
      customized: false,
      pinned: pinned.has(custom.id),
      placeholders: extractPlaceholders(custom.template),
    })
  }

  items.sort((a, b) => Number(b.pinned) - Number(a.pinned))

  return {
    ok: true,
    path,
    items,
    customCount: store.custom.length,
    overrideCount: Object.keys(store.overrides).length + store.deletedBuiltinIds.length,
  }
}

export function savePrompt({ home, explicitHome, item, lang = 'zh' } = {}) {
  const read = readPromptsStore({ home, explicitHome })
  if (!read.ok) return read
  const { store } = read
  const id = typeof item?.id === 'string' ? item.id.trim() : ''

  if (id && BUILTIN_MAP.has(id)) {
    const checked = validatePromptInput(item, { requireAll: true })
    if (!checked.ok) return checked
    const patch = {}
    for (const field of EDITABLE_FIELDS) {
      if (checked.value[field] !== undefined) patch[field] = checked.value[field]
    }
    store.overrides[id] = patch
    store.deletedBuiltinIds = store.deletedBuiltinIds.filter((x) => x !== id)
    writePromptsStore(store, { home, explicitHome })
    return { ...listPrompts({ home, explicitHome, lang }), savedId: id }
  }

  const checked = validatePromptInput(item, { requireAll: true })
  if (!checked.ok) return checked
  const nextId = id || `custom-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
  const existingIdx = store.custom.findIndex((c) => c.id === nextId)
  const entry = { id: nextId, ...checked.value }
  if (existingIdx >= 0) store.custom[existingIdx] = entry
  else store.custom.unshift(entry)
  writePromptsStore(store, { home, explicitHome })
  return { ...listPrompts({ home, explicitHome, lang }), savedId: nextId }
}

export function deletePrompt({ home, explicitHome, id, lang = 'zh' } = {}) {
  if (typeof id !== 'string' || !id.trim()) {
    return { ok: false, code: 'invalid_config', message: 'Prompt id is required' }
  }
  const read = readPromptsStore({ home, explicitHome })
  if (!read.ok) return read
  const { store } = read
  const target = id.trim()

  if (BUILTIN_MAP.has(target)) {
    delete store.overrides[target]
    if (!store.deletedBuiltinIds.includes(target)) store.deletedBuiltinIds.push(target)
  } else {
    store.custom = store.custom.filter((c) => c.id !== target)
  }
  store.pinnedIds = store.pinnedIds.filter((x) => x !== target)
  writePromptsStore(store, { home, explicitHome })
  return listPrompts({ home, explicitHome, lang })
}

export function togglePinPrompt({ home, explicitHome, id, lang = 'zh' } = {}) {
  if (typeof id !== 'string' || !id.trim()) {
    return { ok: false, code: 'invalid_config', message: 'Prompt id is required' }
  }
  const read = readPromptsStore({ home, explicitHome })
  if (!read.ok) return read
  const { store } = read
  const target = id.trim()
  if (store.pinnedIds.includes(target)) {
    store.pinnedIds = store.pinnedIds.filter((x) => x !== target)
  } else {
    store.pinnedIds.unshift(target)
  }
  writePromptsStore(store, { home, explicitHome })
  return listPrompts({ home, explicitHome, lang })
}

export function resetPrompts({ home, explicitHome, id, lang = 'zh' } = {}) {
  const read = readPromptsStore({ home, explicitHome })
  if (!read.ok) return read
  const { store } = read

  if (typeof id === 'string' && id.trim()) {
    const target = id.trim()
    delete store.overrides[target]
    store.deletedBuiltinIds = store.deletedBuiltinIds.filter((x) => x !== target)
  } else {
    store.overrides = {}
    store.deletedBuiltinIds = []
  }
  writePromptsStore(store, { home, explicitHome })
  return listPrompts({ home, explicitHome, lang })
}
