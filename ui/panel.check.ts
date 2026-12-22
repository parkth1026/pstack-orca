import { defineCheck } from 'orca/testing'

const baseHosts = (installed: Record<string, boolean>) => [
  { id: 'codex', installed: Boolean(installed.codex), skillsDir: '~/.agents/skills', agentsDir: '~/.codex/agents', fileCount: installed.codex ? 236 : 0 },
  { id: 'antigravity', installed: Boolean(installed.antigravity), skillsDir: '~/.agents/skills', agentsDir: '~/.gemini/config/agents', fileCount: installed.antigravity ? 179 : 0 },
  { id: 'claude', installed: Boolean(installed.claude), skillsDir: '~/.claude/skills', agentsDir: '~/.claude/agents', fileCount: installed.claude ? 179 : 0, grokNotice: true },
]

export default defineCheck({
  normal: {
    requests: {
      status: () => ({
        ok: true,
        availableAgents: ['claude', 'codex', 'antigravity'],
        firstClassHosts: baseHosts({ codex: true, antigravity: true }),
        routing: { worker: 'current', reviewers: ['claude', 'antigravity'], judge: 'auto' },
        legacy: { detected: false, paths: [] },
      }),
    },
  },
  legacy: {
    requests: {
      status: () => ({
        ok: true,
        availableAgents: ['claude', 'codex', 'antigravity'],
        firstClassHosts: baseHosts({}),
        routing: { worker: 'current', reviewers: [], judge: 'auto' },
        legacy: { detected: true, paths: ['~/.parkth1026-pstack-orca', '~/.pstack-orca'] },
      }),
    },
  },
  conflict: {
    requests: {
      status: () => ({
        ok: true,
        availableAgents: ['claude', 'codex', 'antigravity'],
        firstClassHosts: baseHosts({ codex: true }),
        routing: { worker: 'current', reviewers: ['claude'], judge: 'auto' },
        legacy: { detected: false, paths: [] },
      }),
      sync: () => ({
        ok: true,
        synced: ['codex'],
        writtenFiles: 1,
        skipped: [{ path: '~/.agents/skills/teach/SKILL.md', reason: 'existing_unmanaged_file' }],
      }),
    },
  },
})
