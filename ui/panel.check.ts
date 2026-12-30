import { defineCheck } from 'orca/testing'

const agents = [
  { id: 'claude', name: 'Claude' },
  { id: 'codex', name: 'Codex' },
  { id: 'antigravity', name: 'Antigravity' },
  { id: 'opencode', name: 'OpenCode' },
]

const catalogs: Record<string, { id: string, label: string, isDefault: boolean, efforts: string[] }[]> = {
  claude: [
    { id: 'opus', label: 'Opus', isDefault: true, efforts: ['low', 'medium', 'high', 'xhigh'] },
    { id: 'fable', label: 'Fable', isDefault: false, efforts: ['low', 'medium', 'high', 'xhigh'] },
  ],
  codex: [
    { id: 'gpt-5.4', label: 'GPT-5.4', isDefault: true, efforts: ['low', 'medium', 'high', 'xhigh'] },
  ],
  antigravity: [
    { id: 'gemini-4-neon', label: 'Gemini 4 Neon', isDefault: false, efforts: ['low', 'medium', 'high', 'xhigh'] },
  ],
  opencode: [],
}

const agentModels = ({ agent }: { agent: string }) => ({
  ok: true as const,
  agent,
  models: catalogs[agent] ?? [],
})

const baseHosts = (installed: Record<string, boolean>) => [
  { id: 'codex' as const, installed: Boolean(installed.codex), skillsDir: '~/.agents/skills', agentsDir: '~/.codex/agents', fileCount: installed.codex ? 241 : 0 },
  { id: 'antigravity' as const, installed: Boolean(installed.antigravity), skillsDir: '~/.agents/skills', agentsDir: '~/.gemini/config/agents', fileCount: installed.antigravity ? 182 : 0 },
  { id: 'claude' as const, installed: Boolean(installed.claude), skillsDir: '~/.claude/skills', agentsDir: '~/.claude/agents', fileCount: installed.claude ? 182 : 0, grokNotice: true },
]

const openGuide = (input: { action?: string, section?: string }) => input.action === 'copy-command'
  ? { ok: true as const, copied: true as const }
  : { ok: true as const, url: 'http://127.0.0.1/' }

export default defineCheck({
  statusFailed: {
    requests: {
      status: { ok: false, code: 'io_error', message: 'config.json is unreadable' },
      'open-guide': openGuide,
    },
  },
  fresh: {
    requests: {
      status: () => ({
        ok: true,
        version: '0.7.1',
        agents,
        firstClassHosts: baseHosts({}),
        routing: {},
        legacy: { detected: false, paths: [] },
      }),
      'agent-models': agentModels,
      'open-guide': openGuide,
    },
  },
  codexOnly: {
    requests: {
      status: () => ({
        ok: true,
        version: '0.7.1',
        agents,
        firstClassHosts: baseHosts({ codex: true }),
        routing: {},
        legacy: { detected: false, paths: [] },
      }),
      'agent-models': agentModels,
      'open-guide': openGuide,
    },
  },
  normal: {
    requests: {
      status: () => ({
        ok: true,
        version: '0.7.1',
        agents,
        firstClassHosts: baseHosts({ codex: true, antigravity: true }),
        routing: {
          code: [
            { agent: 'claude', model: 'opus', effort: 'xhigh' },
            { agent: 'codex', model: 'gpt-5.4', effort: 'high' },
          ],
          reviewers: [{ agent: 'claude', model: 'opus' }, { agent: 'antigravity', model: 'gemini-4-neon' }],
        },
        legacy: { detected: false, paths: [] },
      }),
      'agent-models': agentModels,
      'open-guide': openGuide,
    },
  },
  routingError: {
    requests: {
      status: () => ({
        ok: true,
        version: '0.7.1',
        agents,
        firstClassHosts: baseHosts({ codex: true }),
        routing: {},
        routingError: 'Unsupported routing field: worker',
        legacy: { detected: false, paths: [] },
      }),
      'agent-models': agentModels,
      'open-guide': openGuide,
    },
  },
  legacy: {
    requests: {
      status: () => ({
        ok: true,
        version: '0.7.1',
        agents,
        firstClassHosts: baseHosts({}),
        routing: {},
        legacy: { detected: true, paths: ['~/.parkth1026-pstack-orca', '~/.pstack-orca'] },
      }),
      'agent-models': agentModels,
      'open-guide': openGuide,
    },
  },
  conflict: {
    requests: {
      status: () => ({
        ok: true,
        version: '0.7.1',
        agents,
        firstClassHosts: baseHosts({ codex: true }),
        routing: {},
        legacy: { detected: false, paths: [] },
      }),
      'agent-models': agentModels,
      'open-guide': openGuide,
      sync: () => ({
        ok: true,
        synced: ['codex'],
        writtenFiles: 1,
        skipped: [{ path: '~/.agents/skills/teach/SKILL.md', reason: 'existing_unmanaged_file' }],
      }),
    },
  },
})
