const skill = (name, zh, en) => ({ name, zh, en })
const group = (id, zh, en, items) => ({ id, zh, en, items })

export const skillGroups = [
  group('start', '起步与高频流程', 'Start & Core Workflows', [
    skill('poteto-mode', '描述任务和完成条件，让 Agent 选择流程。', 'Give the agent a goal and acceptance criteria to choose a workflow.'),
    skill('pstack-autopilot', '让会话或项目 Bot 自动完成修改和跨厂商盲审，交付本地分支。', 'Run a task in chat or through a project Bot and stop at a verified local branch after cross-vendor blind review.'),
    skill('poteto-help', '不确定用哪个技能时，按任务查找示例。', 'Find a skill and examples for the task at hand.'),
    skill('create-verification-skill', '新项目缺少验收步骤时，生成可重复执行的验证技能。', 'Create a repeatable verification skill for a project that lacks one.'),
  ]),
  group('understand', '需求澄清与代码理解', 'Requirements & Code Understanding', [
    skill('in-your-own-words', '动手前，让 Agent 复述需求，确认目标一致。', 'Check that the agent understands your goal before it starts.'),
    skill('sharpen', '需求太笼统时，细化提示词并保持原有范围。', 'Make a vague prompt more specific without expanding its scope.'),
    skill('reframe', '不知道专业术语时，用领域词汇重写需求。', 'Learn the domain terms for an idea and rewrite your brief.'),
    skill('how', '追踪陌生代码的执行路径。', 'Trace how unfamiliar code runs.'),
    skill('why', '查阅提交历史，解释当时的设计原因。', 'Use commit history to explain a design decision.'),
    skill('teach', '想理解设计取舍时，结合图解学习实现原理。', 'Walk through diagrams to understand a change and its tradeoffs.'),
    skill('bro', '上条回复术语太多时，换成通俗说法。', 'Restate the last reply in plain language.'),
  ]),
  group('design', '架构设计、影响评估与多 Agent 协作', 'Architecture, Impact & Multi-Agent Work', [
    skill('architect', '跨模块开发前，先确定数据结构、接口和边界。', 'Design data structures and interfaces before changing several modules.'),
    skill('arena', '方案难取舍时，让多个模型独立实现并交叉评审。', 'Compare independent solutions with cross-model review.'),
    skill('swarm', '任务能独立拆分时，分派并行执行并汇总结果。', 'Run independent parts of a task in parallel and combine the results.'),
    skill('interrogate', '审查改动时，让多个模型找出能复现的问题。', 'Ask multiple reviewers to find reproducible bugs in a change.'),
    skill('blast-radius', '改动前，查清受影响的调用方和行为。', 'Identify affected callers and behavior before an edit.'),
    skill('figure-it-out', '现有手册不适用时，设计可审验的新流程。', 'Design a verifiable workflow when no playbook fits.'),
    skill('statechart', '需要解释状态机或证明缺口时，画出违规路径。', 'Visualize state transitions, violations and gaps in a proof.'),
  ]),
  group('verify', '开发、验证与性能核验', 'Development, Verification & Performance', [
    skill('tdd', '缺陷能用本地测试复现时，先写失败用例再修复。', 'Write a failing local test before fixing a reproducible bug.'),
    skill('typescript-best-practices', '读写 TypeScript 时，检查类型设计和收窄方式。', 'Review type design and narrowing when editing TypeScript.'),
    skill('benchmark-checklist', '报告性能数据前，核验瓶颈、误差和可重复性。', 'Check bottlenecks, noise and repeatability before reporting a speedup.'),
    skill('maintain-verification-skill', '应用行为变化后，实跑并更新项目验证技能。', 'Run and update project verification steps after the app changes.'),
    skill('create-formal-verification-skill', '测试难以覆盖竞态或重试时，为关键性质建立形式化验证。', 'Create a formal check for races or retries that tests rarely reach.'),
    skill('maintain-formal-verification-skill', '实现变化后，更新形式化模型并重跑证明。', 'Update the formal model and rerun checks after implementation changes.'),
  ]),
  group('cleanup', '代码清理与工程写作', 'Code Cleanup & Technical Writing', [
    skill('deslop', '提交前清理冗余代码，保持仓库原有风格。', 'Remove redundant code and match the project style before committing.'),
    skill('no-comments', '送审前，请独立审查者删除多余注释并标出临时修补。', 'Have a reviewer remove needless comments and flag workarounds.'),
    skill('unslop', '润色文案时，删掉空话和生硬的套话。', 'Cut filler and formulaic language from a draft.'),
    skill('technical-writing', '撰写或审阅 README、设计文档和 PR 说明。', 'Write or review a README, design document or PR description.'),
    skill('no-prose', 'Agent 文档膨胀时，把能自动检查的规则写进代码。', 'Trim agent instructions by turning enforceable rules into checks.'),
  ]),
  group('handoff', '交接、复盘与体系进化', 'Handoff, Retrospectives & Improvements', [
    skill('ketchup', '离开一段时间后，查看进展和待决定事项。', 'Catch up on changes and pending decisions after a break.'),
    skill('ketchup-video', '想快速回顾进展时，生成带字幕的交接短视频。', 'Review progress in a short video with captions.'),
    skill('show-me-your-work', '长任务需要审验时，记录或查看决策日志。', 'Keep or inspect a decision log for a long task.'),
    skill('recall', '恢复旧任务时，从对话和项目现状找回上下文。', 'Recover context from past conversations and current project state.'),
    skill('reflect', '任务结束后，提炼可复用的技能改进。', 'Turn lessons from a completed task into skill improvements.'),
    skill('correct', '同类错误反复出现时，用仓库约束或测试阻止复发。', 'Prevent recurring mistakes with project rules or tests.'),
    skill('automate-me', '希望 Agent 遵循个人习惯时，从工作记录提炼专属模式。', 'Build a personal mode from recurring work habits.'),
    skill('make-bot-ui', '为 Grok Bot 制作通过 Webhook 触发任务的界面。', 'Build a UI that wakes a Grok Bot through a webhook.'),
    skill('setup-pstack', '需要调整各角色的客户端和模型分配时，配置 Orca 路由。', 'Configure Orca routing to change the client or model for each role.'),
  ]),
]

export const principleGroups = [
  group('core', '核心', 'Core', [
    skill('principle-laziness-protocol', '改动范围扩大时，先找能解决问题的最小改法。', 'Find the smallest effective change when a patch starts to grow.'),
    skill('principle-foundational-thinking', '写逻辑前，先选核心类型和数据结构。', 'Choose core types and data structures before writing logic.'),
    skill('principle-redesign-from-first-principles', '加入新需求时，从基本约束重新推导设计。', 'Rethink the design around a new requirement.'),
    skill('principle-attack-the-premise', '多次修复都失败时，直接验证共同假设。', 'Test a shared assumption when repeated fixes fail.'),
    skill('principle-subtract-before-you-add', '扩展功能前，先删除过时路径和重复校验。', 'Remove obsolete paths and duplicate checks before adding behavior.'),
    skill('principle-minimize-reader-load', '代码难追踪时，减少间接调用和隐藏状态。', 'Reduce hidden state and indirection in hard-to-follow code.'),
    skill('principle-outcome-oriented-execution', '规划迁移时，围绕最终结构安排阶段。', 'Plan migration stages around the final architecture.'),
    skill('principle-experience-first', '决定功能取舍时，优先保证用户体验。', 'Prioritize user experience when choosing feature scope.'),
    skill('principle-exhaust-the-design-space', '交互或架构没有先例时，制作多个原型对比。', 'Compare prototypes for an unfamiliar interaction or design.'),
    skill('principle-build-the-lever', '任务复杂且需要复核时，制作能重跑的工具。', 'Build a reusable tool to perform or verify complex work.'),
  ]),
  group('architecture', '架构', 'Architecture', [
    skill('principle-model-the-domain', '分支判断反复出现时，用数据结构表达领域规则。', 'Model domain rules in data when conditionals repeat.'),
    skill('principle-boundary-discipline', '接入外部数据时，在系统边界统一校验。', 'Validate external inputs where they enter the system.'),
    skill('principle-type-system-discipline', '设计接口时，用类型排除非法状态。', 'Make invalid states unrepresentable when designing an API.'),
    skill('principle-make-operations-idempotent', '操作可能重试时，确保重复执行得到同一结果。', 'Make retries converge on the same result.'),
    skill('principle-migrate-callers-then-delete-legacy-apis', '替换接口时，同步迁移调用方并删除旧接口。', 'Migrate callers and remove the old API in the same change.'),
    skill('principle-separate-before-serializing-shared-state', '并发写入冲突时，先尝试拆分共享状态。', 'Separate shared state before serializing concurrent writes.'),
  ]),
  group('verification', '验证', 'Verification', [
    skill('principle-prove-it-works', '宣布完成前，在真实产物上验证行为。', 'Check behavior on the actual artifact before declaring success.'),
    skill('principle-fix-root-causes', '排查故障时，追踪最早出错的位置并修复。', 'Trace a failure to its first incorrect step and fix it there.'),
    skill('principle-sequence-verifiable-units', '拆分多步任务时，让每一步都能独立验证。', 'Split a multi-step task into independently verifiable changes.'),
    skill('principle-test-behavior-not-implementation', '编写测试时，断言用户能观察到的行为。', 'Assert observable behavior when writing tests.'),
    skill('principle-explain-the-number', '采用测量结果前，查清限制因素和误差来源。', 'Identify limits and sources of error before trusting a measurement.'),
  ]),
  group('delegation', '委派', 'Delegation', [
    skill('principle-guard-the-context-window', '资料过多时，分派阅读并只汇总关键结论。', 'Delegate bulk reading when context is limited.'),
    skill('principle-never-block-on-the-human', '遇到可逆决策时，先推进再说明选择。', 'Proceed with reversible decisions and explain them afterward.'),
  ]),
  group('meta', '元规则', 'Meta', [
    skill('principle-encode-lessons-in-structure', '同一要求反复提醒时，将它写成自动检查。', 'Turn repeated instructions into automated checks.'),
  ]),
]

const example = (zh, en, promptZh, promptEn) => ({ zh, en, prompt: { zh: promptZh, en: promptEn } })

const workflowExamples = [
  example('修复缺陷，先用测试复现。', 'Reproduce a bug with a failing test.',
    '修复 <现象>。先复现，有本地单测就用 /tdd，给出修复前后的输出。',
    'Fix <symptom>. Reproduce it first, use /tdd if a local test fits, and show before and after output.'),
  example('新增功能，明确验收条件。', 'Specify acceptance criteria for a feature.',
    '新增 <功能>，验证 <验收条件>，保留 <现有行为>。',
    'Add <feature>, verify <acceptance criteria> and preserve <existing behavior>.'),
  example('重构模块，保持行为一致。', 'Check behavior across a refactor.',
    '重构 <模块>，用相同样例对比改动前后的输出。',
    'Refactor <module>. Compare output on the same inputs before and after.'),
  example('性能采样，定位瓶颈。', 'Profile a slow operation.',
    '<操作> 在 <样例> 上耗时 <时间>。先采样定位瓶颈，优化后用同一样例复测。',
    '<operation> takes <time> on <sample>. Profile it, fix the bottleneck and repeat the measurement.'),
]

const advancedExamples = [
  example('过夜自治任务，保留决策日志。', 'Run overnight with a decision log.',
    'I’m going to bed. 在新工作树完成 <目标>。验收条件为 <条件>。记录决策并保留验证输出。',
    'I’m going to bed. Complete <goal> in a new worktree. Done means <checks>. Keep a decision log and test output.'),
  example('自动推进任务队列，保留人工合并。', 'Run a queue and leave merging to a human.',
    'autopilot these changes, but do not merge. 按顺序处理 <任务列表>，逐项验证。',
    'autopilot these changes, but do not merge. Process <tasks> in order and verify each change.'),
  example('安全暂停，记录恢复步骤。', 'Pause at a safe checkpoint.',
    'pause safely. 写下当前进度和恢复步骤。', 'pause safely. Record progress and how to resume.'),
  example('接手分支，延续已验证的进度。', 'Resume work on an existing branch.',
    'take over this branch. 先读决策日志，继续未完成的工作。', 'take over this branch. Read the decision log and continue unfinished work.'),
  example('原型对比，查看交互差异。', 'Compare design prototypes.',
    'prototype 两种 <功能> 方案，截图对比交互。', 'prototype two versions of <feature> and compare screenshots.'),
  example('开 PR，附验证证据。', 'Open a PR with verification evidence.',
    'open the PR. 在说明里附上验证输出。', 'open the PR. Include verification output in the description.'),
  example('跟进 PR 检查和评审。', 'Follow CI and review feedback on a PR.',
    'babysit this PR. 跟进检查失败和评审意见。', 'babysit this PR. Address failing checks and review feedback.'),
  example('合并已验证的 PR 队列。', 'Merge a verified PR stack.',
    'land the stack. 仅合并已获批准且检查通过的 PR。', 'land the stack. Merge only approved PRs with passing checks.'),
  example('清理已合并且闲置的工作树。', 'Clean up unused worktrees.',
    'prune the worktrees that are safe to prune. 保留活跃、有改动或未合并的工作树。',
    'prune the worktrees that are safe to prune. Keep active, dirty or unmerged worktrees.'),
]

const exampleSections = [
  group('daily', '日常流程示例', 'Daily examples', workflowExamples),
  group('advanced', '进阶流程示例', 'Advanced examples', advancedExamples),
]

const catalog = skillGroups.map(({ id, zh, en, items }) => ({
  id, zh, en,
  sections: [group('skills', '技能', 'Skills', items), ...(id === 'start' ? exampleSections : [])],
}))
catalog.push({ id: 'principles', zh: '可手动调用的工程原则', en: 'Engineering Principles', sections: principleGroups })

export function quickStartIndex(query, lang, prefix) {
  const term = query.trim().toLowerCase().replace(/^[$/]/, '')
  let skills = 0
  let examples = 0
  const groups = []
  for (const group of catalog) {
    const sections = []
    let count = 0
    for (const section of group.sections) {
      const items = []
      for (const item of section.items) {
        const name = item.prompt ? 'poteto-mode' : item.name
        const fields = [group.zh, group.en, section.zh, section.en, name, item.zh, item.en, item.prompt?.zh, item.prompt?.en]
        if (term && !fields.some((field) => field?.toLowerCase().includes(term))) continue
        const args = item.prompt ? ' ' + item.prompt[lang].replaceAll('/tdd', prefix + 'tdd') : ''
        items.push({ code: prefix + name + args, body: item[lang] })
        if (item.prompt) examples++
        else skills++
      }
      if (items.length) sections.push({ id: section.id, title: section[lang], items })
      count += items.length
    }
    if (count) groups.push({ id: group.id, title: group[lang], sections, count })
  }
  return { groups, skills, examples }
}
