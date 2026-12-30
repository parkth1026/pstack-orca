import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { exampleGroups, quickStartIndex } from '../ui/catalog.mjs'
import { blanksLeft, cleanFill, composeCommand } from '../ui/command.mjs'
import {
  addReviewerSlot, addSeat, addSlotBackup, allSeatsOf, evaluatePreset, moveSeatUp, moveSlotSeatUp, removeSeat, removeSlotSeat, replaceSeat, replaceSlotSeat, reviewerSlotsOf, seatProblem, seatsOf, withReviewerSlots, withSeats,
} from '../ui/routing.mjs'
import { strings } from '../ui/strings.mjs'

const examples = exampleGroups.flatMap((group) => group.items)
const items = (query, lang, prefix = '/', filter = 'all') => quickStartIndex(query, lang, prefix, filter).groups.flatMap((group) => group.items)
const titles = (query, lang, filter) => items(query, lang, '/', filter).map((item) => item.title)
const codeOf = (id, lang) => items('', lang).find((item) => item.id === id).code

test('the catalog covers every skill in the tree and 14 examples, in both languages and prefixes', () => {
  const skills = new URL('../tree/skills/', import.meta.url)
  const names = readdirSync(skills).filter((name) => existsSync(new URL(name + '/SKILL.md', skills))).sort()
  assert.equal(names.length, 64)
  assert.equal(names.filter((name) => name.startsWith('principle-')).length, 24)
  for (const lang of ['en', 'zh']) {
    for (const prefix of ['/', '$']) {
      const all = items('', lang, prefix)
      assert.equal(new Set(all.map((item) => item.id)).size, 78)
      assert.deepEqual(all.filter((item) => item.kind !== 'example').map((item) => item.code).sort(), names.map((name) => prefix + name))
      assert.ok(all.every((item) => item.kind !== 'principle' || item.id.startsWith('principle-')))
      const prompts = all.filter((item) => item.kind === 'example')
      assert.equal(prompts.length, 14)
      assert.ok(prompts.every((item) => item.code.startsWith(prefix + 'poteto-mode ')))
      const other = prefix === '/' ? /(^|\s)\$[a-z]/ : /(^|\s)\/[a-z]/
      assert.ok(all.every((item) => !other.test(item.code)))
      assert.ok(prompts[0].code.includes(prefix + 'tdd'))
    }
  }
})

test('every example states a short boundary beside a bare title, and only land-stack merges', () => {
  for (const lang of ['zh', 'en']) {
    const rows = items('', lang, '/', 'example')
    for (const { id, title, boundary } of rows) {
      assert.ok(boundary.length > 0 && boundary.length <= 20, `${lang} ${id}: ${boundary}`)
      assert.doesNotMatch(title, /[()（）]/)
    }
    assert.deepEqual(rows.filter((item) => item.merges).map((item) => item.id), ['land-stack'])
    assert.ok(items('', lang).filter((item) => item.kind !== 'example').every((item) => item.boundary === '' && !item.merges))
  }
  assert.equal(items('', 'zh').find((item) => item.id === 'land-stack').boundary, '独立验真后合并')
  assert.equal(items('', 'en').find((item) => item.id === 'land-stack').boundary, 'merges verified only')
})

test('category filters narrow the list while the counts keep every hit', () => {
  assert.deepEqual(quickStartIndex('', 'en', '/').counts, { all: 78, example: 14, skill: 40, principle: 24 })
  assert.equal(titles('', 'en', 'principle').length, 24)
  assert.deepEqual(quickStartIndex('修bug', 'en', '/', 'principle').counts, { all: 2, example: 1, skill: 1, principle: 0 })
  assert.deepEqual(titles('修bug', 'en', 'principle'), [])
  assert.deepEqual(titles('修bug', 'en'), ['Fix a bug', '/tdd'])
  assert.deepEqual(titles('nothing-matches-this', 'en'), [])
})

test('spoken queries find the intended entry first', () => {
  const cases = [
    ['修bug', '修复缺陷'], ['修 bug', '修复缺陷'], ['bug fix', '修复缺陷'], ['bug-fix', '修复缺陷'], ['慢', '性能优化'],
    ['睡觉', '过夜运行'], ['im going to bed', '过夜运行'], ["I'm going to bed", '过夜运行'], ['I’m going to bed', '过夜运行'],
    ['写文档', '/technical-writing'], ['换会话', '接手分支'], ['代码审查', '/interrogate'], ['清理工作树', '清理工作树'],
    ['new task', '只读调查 / 换题'], ['新任务', '只读调查 / 换题'], [' /DeSLoP ', '/deslop'], ['$principle-model-the-domain', '/principle-model-the-domain'],
    ['how', '/how'], ['trace how', '/how'], ['合并', '合并队列'],
  ]
  for (const [query, first] of cases) assert.equal(titles(query, 'zh')[0], first, query)
  assert.deepEqual(titles('不合并', 'zh'), ['跟进 PR', '自动推进队列'])
  for (const query of ['pr', 'PR', 'Pr ']) {
    assert.deepEqual(titles(query, 'zh').slice(0, 3), ['开 PR', '跟进 PR', '合并队列'])
    assert.ok(titles(query, 'zh').every((title) => !title.startsWith('/principle-')))
  }
  assert.deepEqual(titles('执行路径', 'zh'), ['/how'])
  assert.deepEqual(titles('Requirements & Code', 'zh'), ['/in-your-own-words', '/sharpen', '/reframe', '/how', '/why', '/teach', '/bro'])
  assert.deepEqual(titles('委派', 'zh'), ['/principle-guard-the-context-window', '/principle-never-block-on-the-human'])
})

test('a title and its boundary are searchable as one phrase', () => {
  assert.equal(titles('修复缺陷（先复现）', 'zh')[0], '修复缺陷')
  assert.equal(titles('fix a bug (repro first)', 'en')[0], 'Fix a bug')
  assert.equal(titles('verified only', 'en')[0], 'Merge a stack')
})

test('equally ranked results keep catalog order: tasks, then skills, then principles', () => {
  assert.deepEqual(titles('autopilot', 'en'), ['Autopilot a queue', '/pstack-autopilot'])
})

test('examples keep the limits their playbooks set', () => {
  const prompt = (id, lang) => {
    const item = examples.find((entry) => entry.id === id)
    assert.ok(item, id)
    return item.prompt[lang]
  }
  const rules = [
    ['land-stack', [/^land the stack\./, /未参与编写的独立验证者实跑通过/, /底部连续/, /第一个不合格的就停止/], [/^land the stack\./, /did not write the code must run/, /contiguous verified run from the bottom/, /stop at the first PR/]],
    ['autopilot-stack', [/^autopilot these changes, but do not merge\./, /逐项独立验证/, /无依赖的并行/, /交给我合并/], [/^autopilot these changes, but do not merge\./, /independently/, /in parallel/, /hand them to me to merge/]],
    ['overnight', [/going to bed/, /done means/, /决策日志/, /卡住/], [/going to bed/, /Done means/, /decision log/, /stuck/]],
    ['investigate', [/^new task\./, /先不改代码/], [/^new task\./, /Do not change any code/]],
    ['refactor', [/外部行为零变化/], [/zero external behavior change/]],
    ['babysit-pr', [/^babysit this PR\./, /检查失败和评审意见/, /不要合并/], [/^babysit this PR\./, /failing checks/, /Do not merge/]],
    ['worktree-preview', [/仅列出/, /不删除任何工作树或分支/], [/Only list/, /Do not delete any worktree or branch/]],
  ]
  for (const [id, zh, en] of rules) {
    for (const rule of zh) assert.match(prompt(id, 'zh'), rule)
    for (const rule of en) assert.match(prompt(id, 'en'), rule)
  }
  const landStack = examples.find((entry) => entry.id === 'land-stack')
  assert.match(landStack.body.en, /^Independent verifier /)
  assert.equal(/按顺序|in order/.test(prompt('autopilot-stack', 'zh') + prompt('autopilot-stack', 'en')), false)
})

test('commands take their blanks in the order each language uses', () => {
  const zh = codeOf('perf', 'zh')
  const en = codeOf('perf', 'en')
  assert.equal(composeCommand(zh), zh)
  assert.equal(composeCommand(en), en)
  assert.equal(composeCommand(zh, ['构建', '大仓', '90 秒']), '/poteto-mode 构建 在 大仓 上耗时 90 秒。先采样定位瓶颈，优化后用同一样例复测。')
  assert.equal(composeCommand(en, ['The build', '90 seconds', 'the big repo']), '/poteto-mode The build takes 90 seconds on the big repo. Profile it, fix the bottleneck and repeat the measurement.')
  assert.deepEqual([blanksLeft(zh), blanksLeft(en), blanksLeft(zh, ['构建']), blanksLeft(en, ['a', 'b', 'c'])], [3, 3, 2, 0])
})

test('empty blanks keep their placeholder, and fills become one line of plain text', () => {
  const code = '/poteto-mode Fix <symptom>. Run <pass/fail checks>.'
  assert.equal(composeCommand(code, ['  ', undefined]), code)
  assert.equal(blanksLeft(code, [' \n ']), 2)
  assert.equal(composeCommand(code, [' login\r\n  fails\u00a0twice ', "$& <x> '$1"]), "/poteto-mode Fix login fails twice. Run $& <x> '$1.")
  assert.equal(blanksLeft(code, ['<symptom>', 'x']), 0)
  assert.equal(cleanFill('a\u2028b\n\nc'), 'a b c')
})

test('a command without blanks takes optional trailing text that never counts as unfilled', () => {
  assert.equal(composeCommand('$how'), '$how')
  assert.equal(composeCommand('$how', ['  ']), '$how')
  assert.equal(composeCommand('$how', [' the cache works ']), '$how the cache works')
  assert.equal(blanksLeft('$how'), 0)
})

const efforts = ['low', 'medium', 'high', 'xhigh']
const lookup = (catalogs, installed = Object.keys(catalogs)) => ({
  isInstalled: (id) => installed.includes(id),
  modelsOf: (id) => catalogs[id]?.map(([model, levels = efforts]) => ({ id: model, efforts: levels })) ?? null,
})
const full = lookup({ claude: [['opus'], ['fable']], antigravity: [['gemini-4-neon']] })
const claude = (model, effort) => ({ agent: 'claude', model, effort })
const gemini = (effort) => ({ agent: 'antigravity', model: 'gemini-4-neon', effort })

test('presets lower every effort by one step per tier', () => {
  assert.deepEqual(evaluatePreset('large', full).routing, {
    code: claude('opus', 'xhigh'),
    judgment: claude('opus', 'xhigh'),
    swarm: claude('opus', 'high'),
    reviewers: [claude('fable', 'high'), claude('opus', 'high'), gemini('xhigh')],
    judge: [claude('opus', 'high'), gemini('xhigh')],
  })
  assert.deepEqual(evaluatePreset('medium', full).routing, {
    code: claude('opus', 'high'),
    judgment: claude('opus', 'high'),
    swarm: claude('opus', 'medium'),
    reviewers: [claude('fable', 'medium'), claude('opus', 'medium'), gemini('high')],
    judge: [claude('opus', 'medium'), gemini('high')],
  })
  assert.deepEqual(evaluatePreset('small', full).routing, {
    code: claude('opus', 'medium'),
    judgment: claude('opus', 'medium'),
    swarm: claude('opus', 'low'),
    reviewers: [claude('fable', 'low'), claude('opus', 'low'), gemini('medium')],
    judge: [claude('opus', 'low'), gemini('medium')],
  })
})

test('presets skip missing models and clamp efforts the model does not offer', () => {
  const result = evaluatePreset('large', lookup({ claude: [['opus', ['low', 'medium', 'high']]], antigravity: [['gemini-4-neon', ['high']]] }))
  assert.deepEqual(result.routing, {
    code: claude('opus', 'high'),
    judgment: claude('opus', 'high'),
    swarm: claude('opus', 'high'),
    reviewers: [claude('opus', 'high'), gemini('high')],
    judge: [claude('opus', 'high'), gemini('high')],
  })
  assert.deepEqual(result.rows.reviewers.map((row) => row.skip), ['model-gone', '', ''])
  assert.deepEqual([result.skippedAny, result.empty, result.missingAgents], [true, false, []])
  const noEffort = evaluatePreset('small', lookup({ claude: [['opus', ['xhigh']], ['fable', []]], antigravity: [['gemini-4-neon']] }))
  assert.deepEqual(noEffort.routing.code, { agent: 'claude', model: 'opus' })
})

test('presets report missing CLIs and treat an unread catalog as usable', () => {
  const noGemini = evaluatePreset('large', lookup({ claude: [['opus'], ['fable']] }))
  assert.deepEqual(noGemini.missingAgents, ['antigravity'])
  assert.deepEqual(noGemini.routing.judge, [claude('opus', 'high')])
  assert.deepEqual(noGemini.rows.judge.map((row) => row.skip), ['', 'not-installed'])
  const none = evaluatePreset('large', lookup({ codex: [['gpt-5.4']] }))
  assert.deepEqual([none.empty, none.routing, none.missingAgents], [true, {}, ['claude', 'antigravity']])
  assert.equal(evaluatePreset('large', lookup({}, ['claude', 'antigravity'])).skippedAny, false)
})

test('a seat problem names the missing CLI or model, but not a catalog that is still unknown', () => {
  assert.equal(seatProblem({ agent: 'codex' }, full), 'not-installed')
  assert.equal(seatProblem({ agent: 'claude', model: 'gone' }, full), 'model-gone')
  assert.equal(seatProblem({ agent: 'claude' }, full), '')
  assert.equal(seatProblem({ agent: 'claude', model: 'gone' }, lookup({}, ['claude'])), '')
})

test('seat edits keep one seat bare for single roles, a list for panel roles, and never touch their input', () => {
  const opus = claude('opus', 'xhigh')
  const start = Object.freeze({ code: opus, judge: Object.freeze([{ agent: 'claude' }]) })
  assert.deepEqual(seatsOf(start, 'code'), [opus])
  assert.deepEqual(seatsOf(start, 'swarm'), [])

  const two = addSeat(start, 'code', { agent: 'codex' })
  assert.deepEqual(two.code, [opus, { agent: 'codex' }])
  const moved = moveSeatUp(two, 'code', 1)
  assert.deepEqual(moved.code, [{ agent: 'codex' }, opus])
  assert.deepEqual(removeSeat(moved, 'code', 0).code, opus)
  assert.deepEqual(replaceSeat(moved, 'code', 0, { agent: 'claude' }).code, [{ agent: 'claude' }, opus])
  assert.deepEqual(replaceSeat({}, 'swarm', 0, { agent: 'codex' }), { swarm: { agent: 'codex' } })
  assert.deepEqual(replaceSeat(start, 'judge', 0, { agent: 'codex' }).judge, [{ agent: 'codex' }])
  assert.deepEqual(withSeats(start, 'code', []), { judge: [{ agent: 'claude' }] })
  assert.deepEqual(removeSeat({ judge: [{ agent: 'claude' }] }, 'judge', 0), {})
})

test('seat edits that no longer apply return the same routing, so nothing is saved', () => {
  const routing = { code: { agent: 'claude' } }
  assert.equal(moveSeatUp(routing, 'code', 0), routing)
  assert.equal(moveSeatUp(routing, 'code', 1), routing)
  assert.equal(removeSeat(routing, 'code', 1), routing)
  assert.equal(removeSeat(routing, 'swarm', 0), routing)
  assert.equal(addSlotBackup(routing, 0, { agent: 'codex' }), routing)
  assert.equal(replaceSlotSeat(routing, 0, 0, { agent: 'codex' }), routing)
  assert.equal(moveSlotSeatUp(routing, 0, 0), routing)
  assert.equal(removeSlotSeat(routing, 0, 0), routing)
})

test('reviewer slot edits build, reorder, canonicalize, and delete per-slot fallback chains immutably', () => {
  const start = Object.freeze({ judge: Object.freeze([{ agent: 'codex' }]) })
  assert.deepEqual(reviewerSlotsOf(start), [])

  const oneSlot = addReviewerSlot(start, { agent: 'codex' })
  assert.deepEqual(oneSlot.reviewers, [{ agent: 'codex' }])

  const twoSlots = addReviewerSlot(oneSlot, { agent: 'antigravity' })
  assert.deepEqual(twoSlots.reviewers, [{ agent: 'codex' }, { agent: 'antigravity' }])

  const withBackup = addSlotBackup(twoSlots, 1, { agent: 'claude' })
  assert.deepEqual(withBackup.reviewers, [
    { agent: 'codex' },
    [{ agent: 'antigravity' }, { agent: 'claude' }],
  ])
  assert.deepEqual(allSeatsOf(withBackup, 'reviewers'), [
    { agent: 'codex' },
    { agent: 'antigravity' },
    { agent: 'claude' },
  ])

  const editedBackup = replaceSlotSeat(withBackup, 1, 1, { agent: 'claude', model: 'opus', effort: 'high' })
  assert.deepEqual(editedBackup.reviewers[1], [
    { agent: 'antigravity' },
    { agent: 'claude', model: 'opus', effort: 'high' },
  ])

  const moved = moveSlotSeatUp(editedBackup, 1, 1)
  assert.deepEqual(moved.reviewers[1], [
    { agent: 'claude', model: 'opus', effort: 'high' },
    { agent: 'antigravity' },
  ])
  assert.equal(moveSlotSeatUp(moved, 1, 0), moved)

  const promoted = removeSlotSeat(moved, 1, 0)
  assert.deepEqual(promoted.reviewers, [{ agent: 'codex' }, { agent: 'antigravity' }])

  const emptied = removeSlotSeat(removeSlotSeat(promoted, 1, 0), 0, 0)
  assert.deepEqual(emptied, { judge: [{ agent: 'codex' }] })
  assert.deepEqual(withReviewerSlots(start, [[], []]), { judge: [{ agent: 'codex' }] })
})

test('both languages define the same strings', () => {
  const keys = (value, path = '') => (value && typeof value === 'object' ? Object.keys(value).flatMap((key) => keys(value[key], `${path}.${key}`)) : [`${path}:${typeof value}`])
  assert.deepEqual(keys(strings.en), keys(strings.zh))
})
