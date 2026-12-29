import { defineCheck } from 'orca/testing'

const sampleItems = [
  {
    id: 'overnight-task',
    category: 'hands-off',
    stage: 'L3',
    skill: '/poteto-mode · Autonomous run',
    title: 'L3 Overnight contract (all 4 guardrails)',
    when: 'Isolated worktree + pass/fail checks + commit permission + decision log.',
    example: '/poteto-mode im going to bed. migrate parser in a fresh worktree off main. done means all fixtures pass.',
    template: '/poteto-mode im going to bed. <goal> in a fresh worktree off <base>. done means <checks>.',
    builtin: true,
    customized: false,
    pinned: true,
    placeholders: ['goal', 'base', 'checks'],
  },
  {
    id: 'bug-fix',
    category: 'daily',
    stage: 'L1',
    skill: '/poteto-mode · Bug fix',
    title: 'Bug fix (repro first + real proof)',
    when: 'Force a failing reproduction before editing.',
    example: '/poteto-mode export writes duplicate rows. repro first, then fix and verify.',
    template: '/poteto-mode <symptom>. repro first, then fix and verify.',
    builtin: true,
    customized: false,
    pinned: false,
    placeholders: ['symptom'],
  },
]

const sampleTargets = {
  ok: true,
  workspace: { id: 'ws-1', displayName: 'pstack-orca-dev', branch: 'main' },
  terminals: [{ id: 'term-1', title: 'Codex CLI', agent: 'codex', state: 'waiting' }],
  chats: [{ id: 'orca_session_id:chat-1', title: 'OMP Chat', agent: 'omp', state: 'idle' }],
  agents: [{ id: 'codex', name: 'Codex' }, { id: 'claude', name: 'Claude' }],
}

export default defineCheck({
  normal: {
    requests: {
      prompts: () => ({ ok: true, items: sampleItems, customCount: 0, overrideCount: 0 }),
      targets: () => sampleTargets,
      dispatch: ({ mode }: { mode: string }) => ({ ok: true, mode, detail: 'Filled into terminal input' }),
      'open-guide': () => ({ ok: true, url: 'http://127.0.0.1:4321/#autonomy', reused: false }),
    },
  },
  noTargets: {
    requests: {
      prompts: () => ({ ok: true, items: sampleItems, customCount: 0, overrideCount: 0 }),
      targets: () => ({ ok: true, workspace: null, terminals: [], chats: [], agents: [] }),
    },
  },
  targetsFailed: {
    requests: {
      prompts: () => ({ ok: true, items: sampleItems, customCount: 0, overrideCount: 0 }),
      targets: () => ({ ok: false, code: 'io_error', message: 'agents.list unavailable: Orca is down' }),
    },
  },
})
