const aliases = (list) => list.split(', ')
const skill = (name, zh, en, keywords) => ({ name, zh, en, keywords: aliases(keywords) })
const group = (id, zh, en, items) => ({ id, zh, en, items })

export const skillGroups = [
  group('start', '起步与高频流程', 'Start & Core Workflows', [
    skill('poteto-mode', '描述任务和完成条件，让 Agent 选择流程。', 'Give the agent a goal and acceptance criteria to choose a workflow.',
      '开始任务, 开工, 选流程, 手册, start a task, playbook, workflow'),
    skill('pstack-autopilot', '按产品视角过滤低价值问题、先出卡片/HTML 报告/高保真预览再拍板（拒绝开盲盒），自主默认项四层留痕，经跨厂商盲审停在本地分支。', 'Product-angle triage, no-blind-box previews (cards, HTML reports, UI mockups), audited autonomous defaults, and cross-vendor blind review on a local branch.',
      '自动驾驶, 自动完成, 盲审, 项目机器人, 拒绝开盲盒, 决策预览, autopilot, blind review, project bot, no blind box, preview'),
    skill('poteto-help', '不确定用哪个技能时，按任务查找示例。', 'Find a skill and examples for the task at hand.',
      '帮助, 怎么用, 用哪个技能, 新手, help, which skill, getting started'),
    skill('create-verification-skill', '新项目缺少验收步骤时，生成可重复执行的验证技能。', 'Create a repeatable verification skill for a project that lacks one.',
      '建验证技能, 怎么验收, 自动验收, verify skill, acceptance checks, smoke test'),
  ]),
  group('understand', '需求澄清与代码理解', 'Requirements & Code Understanding', [
    skill('in-your-own-words', '动手前，让 Agent 复述需求，确认目标一致。', 'Check that the agent understands your goal before it starts.',
      '复述需求, 确认理解, 对齐需求, restate, confirm understanding, playback'),
    skill('sharpen', '需求太笼统时，细化提示词并保持原有范围。', 'Make a vague prompt more specific without expanding its scope.',
      '优化提示词, 写提示词, 细化需求, improve prompt, clarify, refine'),
    skill('reframe', '不知道专业术语时，用领域词汇重写需求。', 'Learn the domain terms for an idea and rewrite your brief.',
      '换个说法, 专业术语, 重写需求, rephrase, terminology, rewrite brief'),
    skill('how', '追踪陌生代码的执行路径。', 'Trace how unfamiliar code runs.',
      '看代码, 代码原理, 怎么实现的, 调用链, 读代码, how it works, explain code, call path'),
    skill('why', '查阅提交历史，解释当时的设计原因。', 'Use commit history to explain a design decision.',
      '为什么这么写, 历史原因, 设计原因, git history, blame, rationale'),
    skill('teach', '想理解设计取舍时，结合图解学习实现原理。', 'Walk through diagrams to understand a change and its tradeoffs.',
      '讲解, 教我, 图解, 学习, explain, learn, tutorial'),
    skill('bro', '上条回复术语太多时，换成通俗说法。', 'Restate the last reply in plain language.',
      '说人话, 看不懂, 太专业, 简单点, plain language, simplify, eli5'),
  ]),
  group('design', '架构设计、影响评估与多 Agent 协作', 'Architecture, Impact & Multi-Agent Work', [
    skill('architect', '跨模块开发前，先确定数据结构、接口和边界。', 'Design data structures and interfaces before changing several modules.',
      '架构, 设计接口, 数据结构, 模块边界, 技术方案, architecture, api design, system design'),
    skill('arena', '方案难取舍时，让多个模型独立实现并交叉评审。', 'Compare independent solutions with cross-model review.',
      '方案对比, 多模型比较, 擂台, 选方案, bakeoff, compare solutions, compare models'),
    skill('swarm', '任务能独立拆分时，分派并行执行并汇总结果。', 'Run independent parts of a task in parallel and combine the results.',
      '并行, 分头做, 多个代理, 批量检查, parallel, fan out, many agents'),
    skill('interrogate', '审查改动时，让多个模型找出能复现的问题。', 'Ask multiple reviewers to find reproducible bugs in a change.',
      '代码审查, 代码评审, 审代码, 审查PR, 挑刺, 找漏洞, code review, review pr, adversarial review, find bugs'),
    skill('blast-radius', '改动前，查清受影响的调用方和行为。', 'Identify affected callers and behavior before an edit.',
      '影响范围, 影响面, 会不会改坏, 风险评估, impact analysis, what could break, affected callers'),
    skill('figure-it-out', '现有手册不适用时，设计可审验的新流程。', 'Design a verifiable workflow when no playbook fits.',
      '复杂任务, 大任务, 没有合适流程, 迁移, complex task, large task, migration'),
    skill('statechart', '需要解释状态机或证明缺口时，画出违规路径。', 'Visualize state transitions, violations and gaps in a proof.',
      '状态机, 状态图, 流程图, state machine, state diagram, visualize states'),
  ]),
  group('verify', '开发、验证与性能核验', 'Development, Verification & Performance', [
    skill('control-ui', '操作网页、桌面窗口或移动设备，验证真实界面。', 'Verify a real web, desktop or mobile interaction.',
      '界面验证, 浏览器, 模拟器, browser, desktop, mobile'),
    skill('control-cli', '运行命令或操作终端，核对退出码和实际结果。', 'Verify batch commands and interactive terminal flows.',
      '命令行, 终端, terminal, cli, tui'),
    skill('tdd', '缺陷能用本地测试复现时，先写失败用例再修复。', 'Write a failing local test before fixing a reproducible bug.',
      '写测试, 单元测试, 测试先行, 先写测试, unit test, test first, red green'),
    skill('typescript-best-practices', '读写 TypeScript 时，检查类型设计和收窄方式。', 'Review type design and narrowing when editing TypeScript.',
      '类型, 类型报错, 写TypeScript, typescript, ts types, type error'),
    skill('benchmark-checklist', '报告性能数据前，核验瓶颈、误差和可重复性。', 'Check bottlenecks, noise and repeatability before reporting a speedup.',
      '跑分, 基准测试, 性能数据, 测性能, benchmark, measure performance, speedup'),
    skill('maintain-verification-skill', '应用行为变化后，实跑并更新项目验证技能。', 'Run and update project verification steps after the app changes.',
      '更新验证技能, 验收步骤过期, 验证失效, update verify skill, stale checks, refresh checks'),
    skill('create-formal-verification-skill', '测试难以覆盖竞态或重试时，为关键性质建立形式化验证。', 'Create a formal check for races or retries that tests rarely reach.',
      '形式化验证, 竞态, 并发问题, 重试, 死锁, formal verification, race condition, model checking, tla'),
    skill('maintain-formal-verification-skill', '实现变化后，更新形式化模型并重跑证明。', 'Update the formal model and rerun checks after implementation changes.',
      '更新形式化模型, 重跑证明, 模型过期, update formal model, rerun proof'),
  ]),
  group('cleanup', '代码清理与工程写作', 'Code Cleanup & Technical Writing', [
    skill('deslop', '提交前清理冗余代码，保持仓库原有风格。', 'Remove redundant code and match the project style before committing.',
      '清理代码, 删冗余代码, 代码太啰嗦, 整理代码, clean up code, remove slop, tidy'),
    skill('no-comments', '送审前，请独立审查者删除多余注释并标出临时修补。', 'Have a reviewer remove needless comments and flag workarounds.',
      '删注释, 注释太多, 清理注释, remove comments, strip comments'),
    skill('unslop', '润色文案时，删掉空话和生硬的套话。', 'Cut filler and formulaic language from a draft.',
      '润色, 改文案, 去AI味, 太像AI写的, 说重点, polish text, edit copy, remove filler'),
    skill('technical-writing', '撰写或审阅 README、设计文档和 PR 说明。', 'Write or review a README, design document or PR description.',
      '写文档, 改文档, 技术文档, 设计文档, 写PR说明, write docs, documentation, readme, design doc, pr description'),
    skill('no-prose', 'Agent 文档膨胀时，把能自动检查的规则写进代码。', 'Trim agent instructions by turning enforceable rules into checks.',
      '精简规则, 提示词太长, 规则太多, 精简AGENTS, trim agent docs, shorten instructions, agents md'),
  ]),
  group('handoff', '交接、复盘与体系进化', 'Handoff, Retrospectives & Improvements', [
    skill('ketchup', '离开一段时间后，查看进展和待决定事项。', 'Catch up on changes and pending decisions after a break.',
      '看进展, 我回来了, 错过了什么, 汇报, 总结, catch up, status update, what did i miss'),
    skill('ketchup-video', '想快速回顾进展时，生成带字幕的交接短视频。', 'Review progress in a short video with captions.',
      '进展视频, 录屏, 视频汇报, recap video, video summary'),
    skill('show-me-your-work', '长任务需要审验时，记录或查看决策日志。', 'Keep or inspect a decision log for a long task.',
      '决策日志, 审计, 做了什么, 留痕, decision log, audit trail, evidence'),
    skill('recall', '恢复旧任务时，从对话和项目现状找回上下文。', 'Recover context from past conversations and current project state.',
      '找回上下文, 之前做到哪, 回忆, 历史对话, restore context, past chats, remember'),
    skill('reflect', '任务结束后，提炼可复用的技能改进。', 'Turn lessons from a completed task into skill improvements.',
      '复盘, 总结经验, 改进技能, retrospective, lessons learned, retro'),
    skill('correct', '同类错误反复出现时，用仓库约束或测试阻止复发。', 'Prevent recurring mistakes with project rules or tests.',
      '老犯同样的错, 反复出错, 防止再犯, 加规则, recurring mistake, guardrail, add a rule'),
    skill('automate-me', '希望 Agent 遵循个人习惯时，从工作记录提炼专属模式。', 'Build a personal mode from recurring work habits.',
      '我的习惯, 个人偏好, 专属模式, my habits, personal mode, preferences'),
    skill('make-bot-ui', '为 Grok Bot 制作通过 Webhook 触发任务的界面。', 'Build a UI that wakes a Grok Bot through a webhook.',
      '做界面, 机器人界面, 网页按钮, bot ui, webhook, build a page'),
    skill('setup-pstack', '需要调整各角色的客户端和模型分配时，配置 Orca 路由。', 'Configure Orca routing to change the client or model for each role.',
      '配置, 设置, 换模型, 选模型, 路由, configure, settings, change model, routing'),
  ]),
]

export const principleGroups = [
  group('core', '核心', 'Core', [
    skill('principle-laziness-protocol', '改动范围扩大时，先找能解决问题的最小改法。', 'Find the smallest effective change when a patch starts to grow.',
      '最小改动, 改动太大, 别过度设计, smallest change, overengineering, yagni'),
    skill('principle-foundational-thinking', '写逻辑前，先选核心类型和数据结构。', 'Choose core types and data structures before writing logic.',
      '数据结构先行, 核心类型, 打基础, data structures first, core types'),
    skill('principle-redesign-from-first-principles', '加入新需求时，从基本约束重新推导设计。', 'Rethink the design around a new requirement.',
      '第一性原理, 重新设计, 从头设计, first principles, redesign'),
    skill('principle-attack-the-premise', '多次修复都失败时，直接验证共同假设。', 'Test a shared assumption when repeated fixes fail.',
      '修了又坏, 一直修不好, 质疑假设, fixes keep failing, wrong assumption'),
    skill('principle-subtract-before-you-add', '扩展功能前，先删除过时路径和重复校验。', 'Remove obsolete paths and duplicate checks before adding behavior.',
      '先删再加, 做减法, 删旧代码, delete first, remove dead code'),
    skill('principle-minimize-reader-load', '代码难追踪时，减少间接调用和隐藏状态。', 'Reduce hidden state and indirection in hard-to-follow code.',
      '代码难懂, 可读性, 太绕, readability, hard to read, indirection'),
    skill('principle-outcome-oriented-execution', '规划迁移时，围绕最终结构安排阶段。', 'Plan migration stages around the final architecture.',
      '迁移计划, 目标导向, 分阶段, migration plan, target architecture'),
    skill('principle-experience-first', '决定功能取舍时，优先保证用户体验。', 'Prioritize user experience when choosing feature scope.',
      '用户体验, 体验优先, 好用, user experience, ux'),
    skill('principle-exhaust-the-design-space', '交互或架构没有先例时，制作多个原型对比。', 'Compare prototypes for an unfamiliar interaction or design.',
      '多做几版, 探索方案, 没有先例, explore options, design alternatives'),
    skill('principle-build-the-lever', '任务复杂且需要复核时，制作能重跑的工具。', 'Build a reusable tool to perform or verify complex work.',
      '做工具, 写脚本, 自动化, build a tool, script it, codemod'),
  ]),
  group('architecture', '架构', 'Architecture', [
    skill('principle-model-the-domain', '分支判断反复出现时，用数据结构表达领域规则。', 'Model domain rules in data when conditionals repeat.',
      '领域建模, 太多判断, 状态建模, domain model, too many ifs'),
    skill('principle-boundary-discipline', '接入外部数据时，在系统边界统一校验。', 'Validate external inputs where they enter the system.',
      '输入校验, 边界校验, 错误处理, input validation, error handling'),
    skill('principle-type-system-discipline', '设计接口时，用类型排除非法状态。', 'Make invalid states unrepresentable when designing an API.',
      '类型设计, 非法状态, 类型安全, type safety, illegal states'),
    skill('principle-make-operations-idempotent', '操作可能重试时，确保重复执行得到同一结果。', 'Make retries converge on the same result.',
      '幂等, 重复执行, 重试安全, idempotent, safe retries'),
    skill('principle-migrate-callers-then-delete-legacy-apis', '替换接口时，同步迁移调用方并删除旧接口。', 'Migrate callers and remove the old API in the same change.',
      '删旧接口, 替换接口, 废弃接口, remove legacy api, deprecate api'),
    skill('principle-separate-before-serializing-shared-state', '并发写入冲突时，先尝试拆分共享状态。', 'Separate shared state before serializing concurrent writes.',
      '并发冲突, 共享状态, 加锁, shared state, locks, concurrent writes'),
  ]),
  group('verification', '验证', 'Verification', [
    skill('principle-prove-it-works', '宣布完成前，在真实产物上验证行为。', 'Check behavior on the actual artifact before declaring success.',
      '真的好了吗, 实测, 验收, 证明能用, verify, does it work, proof'),
    skill('principle-fix-root-causes', '排查故障时，追踪最早出错的位置并修复。', 'Trace a failure to its first incorrect step and fix it there.',
      '根因, 治标不治本, 根本原因, root cause, band aid fix'),
    skill('principle-sequence-verifiable-units', '拆分多步任务时，让每一步都能独立验证。', 'Split a multi-step task into independently verifiable changes.',
      '拆任务, 拆提交, 小步走, split work, small commits, incremental'),
    skill('principle-test-behavior-not-implementation', '编写测试时，断言用户能观察到的行为。', 'Assert observable behavior when writing tests.',
      '测行为, 测试太脆, 测试怎么写, brittle tests, test behavior'),
    skill('principle-explain-the-number', '采用测量结果前，查清限制因素和误差来源。', 'Identify limits and sources of error before trusting a measurement.',
      '数据可信吗, 解释数据, 测量误差, trust the metric, measurement error'),
  ]),
  group('delegation', '委派', 'Delegation', [
    skill('principle-guard-the-context-window', '资料过多时，分派阅读并只汇总关键结论。', 'Delegate bulk reading when context is limited.',
      '上下文太长, 上下文不够, 资料太多, context limit, token budget'),
    skill('principle-never-block-on-the-human', '遇到可逆决策时，先推进再说明选择。', 'Proceed with reversible decisions and explain them afterward.',
      '别老问我, 不要停下来问, 自己决定, stop asking, just do it'),
  ]),
  group('meta', '元规则', 'Meta', [
    skill('principle-encode-lessons-in-structure', '同一要求反复提醒时，将它写成自动检查。', 'Turn repeated instructions into automated checks.',
      '写成检查, 固化规则, 自动检查, lint rule, automate checks'),
  ]),
]

const example = (id, title, { merges = false, ...boundary }, body, prompt, keywords) =>
  ({ id, title, boundary, merges, body, prompt, keywords: aliases(keywords) })

export const exampleGroups = [
  group('daily', '日常任务', 'Daily work', [
    example('bug-fix',
      { zh: '修复缺陷', en: 'Fix a bug' },
      { zh: '先复现', en: 'repro first' },
      { zh: '先拿到失败复现，再修复并给出前后输出。', en: 'Get a failing repro, then fix it and show before and after output.' },
      {
        zh: '修复 <现象>。先复现，有本地单测就用 /tdd，给出修复前后的输出。',
        en: 'Fix <symptom>. Reproduce it first, use /tdd if a local test fits, and show before and after output.',
      },
      '修bug, 改bug, 报错, 出错了, 故障, 排错, 崩溃, bug fix, debug, error, crash, broken, regression'),
    example('feature',
      { zh: '新增功能', en: 'Add a feature' },
      { zh: '保留现有行为', en: 'preserves behavior' },
      { zh: '写清验收条件和不能变的行为。', en: 'State the acceptance criteria and what must not change.' },
      {
        zh: '新增 <功能>，验证 <验收条件>，保留 <现有行为>。',
        en: 'Add <feature>, verify <acceptance criteria> and preserve <existing behavior>.',
      },
      '加功能, 做功能, 开发, 新需求, new feature, build, implement'),
    example('refactor',
      { zh: '重构模块', en: 'Refactor' },
      { zh: '外部行为零变化', en: 'same behavior' },
      { zh: '先记录基线输出，改完用相同样例证明一致。', en: 'Record a baseline, then prove identical output on the same inputs.' },
      {
        zh: '重构 <模块>，外部行为零变化。先记录基线输出，改完用相同样例证明一致。',
        en: 'Refactor <module> with zero external behavior change. Record baseline output first, then prove the same inputs give identical output.',
      },
      '重构, 整理代码结构, 拆模块, 代码太乱, refactoring, restructure, clean architecture'),
    example('perf',
      { zh: '性能优化', en: 'Speed up a slow operation' },
      { zh: '先采样定位', en: 'profile first' },
      { zh: '先采样找到瓶颈，优化后用同一样例复测。', en: 'Profile first, fix the bottleneck and measure again.' },
      {
        zh: '<操作> 在 <样例> 上耗时 <时间>。先采样定位瓶颈，优化后用同一样例复测。',
        en: '<operation> takes <time> on <sample>. Profile it, fix the bottleneck and repeat the measurement.',
      },
      '慢, 太慢了, 卡, 卡顿, 耗时, 性能, 提速, slow, performance, perf issue, latency, optimize'),
    example('investigate',
      { zh: '只读调查 / 换题', en: 'Investigate' },
      { zh: '先不改代码', en: 'read-only' },
      { zh: '长会话换题时重新匹配流程，只给结论和依据。', en: 'Re-match the playbook for a new topic and report findings only.' },
      {
        zh: 'new task. 查清 <问题>，先不改代码。给出结论和代码依据。',
        en: 'new task. Figure out <question>. Do not change any code yet. Cite the code behind the answer.',
      },
      '新任务, 换个任务, 换话题, 调查, 排查, 查原因, 只读, new task, investigation, read only, switch task, find out'),
    example('prototype',
      { zh: '原型对比', en: 'Compare prototypes' },
      { zh: '不写生产代码', en: 'no production code' },
      { zh: '做两种可丢弃的方案，截图对比交互。', en: 'Build two throwaway versions and compare screenshots.' },
      {
        zh: 'prototype 两种 <功能> 方案，截图对比交互，先不写生产代码。',
        en: 'prototype two versions of <feature> and compare screenshots. Do not write production code yet.',
      },
      '做原型, 原型, 出方案, 试两版, 设计稿, mockup, ui options, design spike'),
  ]),
  group('pr', 'PR 与合并', 'Pull requests', [
    example('open-pr',
      { zh: '开 PR', en: 'Open a PR' },
      { zh: '附验证证据', en: 'with evidence' },
      { zh: '在说明里附上真实验证输出。', en: 'Put real verification output in the description.' },
      {
        zh: 'open the PR. 在说明里附上验证输出。',
        en: 'open the PR. Include verification output in the description.',
      },
      'PR, 提PR, 发PR, 创建PR, 提交代码, 拉取请求, pull request, create pr, submit pr'),
    example('babysit-pr',
      { zh: '跟进 PR', en: 'Follow up on a PR' },
      { zh: '不合并', en: 'no merge' },
      { zh: '处理检查失败和评审意见，到可合并为止。', en: 'Fix failing checks and review feedback until it is merge-ready.' },
      {
        zh: 'babysit this PR. 处理检查失败和评审意见，不要合并。',
        en: 'babysit this PR. Fix failing checks and address review feedback. Do not merge.',
      },
      'PR, 盯PR, 看PR, 检查失败, CI挂了, 评审意见, 不合并, babysit, fix ci, failing checks, review comments, check on pr, no merge'),
    example('land-stack',
      { zh: '合并队列', en: 'Merge a stack' },
      { zh: '独立验真后合并', en: 'merges verified only', merges: true },
      { zh: '从底部连续合并已验真的 PR，遇到不合格就停。', en: 'Independent verifier runs each PR. Merge from the bottom, stop at the first gap.' },
      {
        zh: 'land the stack. 每个 PR 先由未参与编写的独立验证者实跑通过。只从底部连续合并已验真的 PR，遇到第一个不合格的就停止。',
        en: 'land the stack. An independent verifier who did not write the code must run each PR and pass it first. Merge only the contiguous verified run from the bottom, and stop at the first PR that has not passed.',
      },
      'PR, 合并, 合并PR, 合代码, 上线, 发布, merge, merge pr, merge queue, ship, shipping, land'),
  ]),
  group('hands-off', '自治、交接与维护', 'Hands-off & upkeep', [
    example('overnight',
      { zh: '过夜运行', en: 'Run overnight' },
      { zh: '写清退出条件', en: 'with exit rules' },
      { zh: '由 figure-it-out 先规划再执行，记录决策，卡住就停。', en: 'Runs through figure-it-out, logs decisions and stops when stuck.' },
      {
        zh: 'I’m going to bed. 在新工作树完成 <目标>。done means <可判红绿的检查>。记录决策日志并保留验证输出。卡住 <N> 次就停下，写明原因。',
        en: 'I’m going to bed. Complete <goal> in a new worktree. Done means <pass/fail checks>. Keep a decision log and test output. If stuck after <N> tries, stop and write up why.',
      },
      '睡觉, 我要去睡了, 晚上跑, 挂机, 无人值守, 下班了, 长任务, going to bed, sleep, unattended, long run, autonomous run'),
    example('autopilot-stack',
      { zh: '自动推进队列', en: 'Autopilot a queue' },
      { zh: '不合并', en: 'no merge' },
      { zh: '批量执行任务队列，逐项独立验证，全部通过后由你合并。', en: 'Runs a batch of tasks, verifies each change independently and leaves merging to you.' },
      {
        zh: 'autopilot these changes, but do not merge. 逐项独立验证，无依赖的并行，有依赖的再堆叠。全部通过后交给我合并：<任务列表>',
        en: 'autopilot these changes, but do not merge. Verify each change independently. Run unrelated changes in parallel and stack only dependent ones. Once all pass, hand them to me to merge: <tasks>',
      },
      '不合并, 任务队列, 批量任务, 多个任务, 自动推进, autopilot, queue, batch, multiple tasks, no merge'),
    example('pause',
      { zh: '安全暂停', en: 'Pause safely' },
      { zh: '留恢复步骤', en: 'keeps resume notes' },
      { zh: '写下当前进度和恢复步骤，方便之后接手。', en: 'Record progress so a new session can resume.' },
      {
        zh: 'pause safely. 写下当前进度和恢复步骤。',
        en: 'pause safely. Record progress and how to resume.',
      },
      '暂停, 先停一下, 关机, 重启, 保存进度, pause, stop, checkpoint, save progress'),
    example('pickup',
      { zh: '接手分支', en: 'Take over a branch' },
      { zh: '续未完成工作', en: 'unfinished work' },
      { zh: '先读决策日志，从断点继续。', en: 'Read the decision log and continue from there.' },
      {
        zh: 'take over this branch. 先读决策日志，继续未完成的工作。',
        en: 'take over this branch. Read the decision log and continue unfinished work.',
      },
      '换会话, 新会话, 接着做, 继续上次, 续接, 接手, 交接, resume, continue, new session, handoff, session pickup'),
    example('worktree-preview',
      { zh: '清理工作树', en: 'Preview worktree cleanup' },
      { zh: '仅预览，不删除', en: 'deletes nothing' },
      { zh: '只列出可清理的工作树和证据。', en: 'Lists removable worktrees with evidence and deletes nothing.' },
      {
        zh: 'Use the Worktree cleanup playbook. 仅列出已合并、干净、未占用的工作树与证据，不删除任何工作树或分支。',
        en: 'Use the Worktree cleanup playbook. Only list merged, clean and unused worktrees with evidence. Do not delete any worktree or branch.',
      },
      '清理工作树, 工作树, 删工作树, 清理磁盘, 空间不足, worktree cleanup, prune worktrees, clean up worktrees, disk space'),
  ]),
]

const normalize = (text) => text
  .toLowerCase()
  .replace(/['‘’]/g, '')
  .replace(/(\p{Script=Han})(?=[a-z0-9])|([a-z0-9])(?=\p{Script=Han})/gu, '$& ')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim()

const RANK = { exact: 0, alias: 1, title: 2, body: 3, group: 4, partial: 5 }

const entry = (kind, { id, zh, en }, item) => {
  const name = item.name ?? 'poteto-mode'
  const { title, boundary, merges = false, body = { zh: item.zh, en: item.en }, prompt } = item
  const names = [...(item.name ? [name] : []), ...item.keywords].map(normalize)
  const texts = (value) => value ? [normalize(value.zh), normalize(value.en)] : []
  const heading = title && { zh: title.zh + ' ' + boundary.zh, en: title.en + ' ' + boundary.en }
  return {
    id: item.id ?? name, kind, name, title, boundary, merges, body, prompt,
    group: { id: kind + '-' + id, zh, en },
    names,
    fields: [
      [RANK.alias, names],
      [RANK.title, texts(heading)],
      [RANK.body, [...texts(body), ...texts(prompt), ...(prompt ? [normalize(name)] : [])]],
      [RANK.group, texts({ zh, en })],
    ],
  }
}

const entries = [['example', exampleGroups], ['skill', skillGroups], ['principle', principleGroups]].flatMap(([kind, groups]) =>
  groups.flatMap((g) => g.items.map((item) => entry(kind, kind === 'principle' ? { ...g, zh: '原则 · ' + g.zh, en: 'Principles · ' + g.en } : g, item))))

const isLatin = (char) => char !== undefined && /[a-z0-9]/.test(char)

function atBoundary(text, term, wholeWord) {
  for (let at = text.indexOf(term); at !== -1; at = text.indexOf(term, at + 1)) {
    const starts = !isLatin(term[0]) || !isLatin(text[at - 1])
    if (starts && !(wholeWord && isLatin(text[at + term.length]))) return true
  }
  return false
}

function rankTerm({ names, fields }, term, wholeWord) {
  if (names.includes(term)) return RANK.exact
  const hit = fields.find(([, texts]) => texts.some((text) => atBoundary(text, term, wholeWord)))
  if (hit) return hit[0]
  return term.length > 2 && names.some((name) => name.includes(term)) ? RANK.partial : Infinity
}

function rankEntry(item, term, wholeWord) {
  const phrase = rankTerm(item, term, wholeWord)
  if (phrase < Infinity || !term.includes(' ')) return phrase
  return RANK.partial + Math.max(...term.split(' ').map((word) => rankTerm(item, word, wholeWord)))
}

function search(term) {
  const ranked = (wholeWord) => entries
    .map((item) => ({ item, rank: rankEntry(item, term, wholeWord) }))
    .filter(({ rank }) => rank < Infinity)
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item)
  const short = /^[a-z0-9]{1,2}$/.test(term) ? ranked(true) : []
  return short.length ? short : ranked(false)
}

export function quickStartIndex(query, lang, prefix, filter = 'all') {
  const term = normalize(query)
  const matches = term ? search(term) : entries
  const count = (kind) => matches.filter((match) => match.kind === kind).length
  const counts = { all: matches.length, example: count('example'), skill: count('skill'), principle: count('principle') }
  const rows = matches.filter(({ kind }) => filter === 'all' || filter === kind).map(({ id, kind, name, title, boundary, merges, body, prompt, group: source }) => {
    const args = prompt ? ' ' + prompt[lang].replace(/(^|\s)\/(?=[a-z])/g, (_, space) => space + prefix) : ''
    const code = prefix + name + args
    return {
      group: term ? { id: 'results', title: '' } : { id: source.id, title: source[lang] },
      item: { id, kind, code, title: title?.[lang] ?? code, boundary: boundary?.[lang] ?? '', merges, body: body[lang] },
    }
  })
  const groups = [...new Map(rows.map(({ group: shown }) => [shown.id, shown])).values()].map((shown) => ({
    ...shown, items: rows.filter((row) => row.group.id === shown.id).map((row) => row.item),
  }))
  return { groups, counts, searching: Boolean(term) }
}
