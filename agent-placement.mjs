import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { executionMode } from './runtime/execution.mjs'
const AGENT_NAMES = ['poteto-agent', 'comment-sicko']
const forward = (p) => p.split('\\').join('/')

function parseFrontmatter(raw) {
  const text = raw.replace(/\r\n/g, '\n')
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!match) throw Error('Agent frontmatter missing')
  const fields = {}
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!kv || /^[|>]/.test(kv[2])) throw Error('Unsupported agent frontmatter: ' + line)
    const key = kv[1]
    const val = kv[2].trim().replace(/^["']|["']$/g, '')
    fields[key] = val
  }
  return { fields, body: match[2].trim() }
}

function buildRoleBody(name, body, pstackRoot, host) {
  const root = forward(pstackRoot)
  const standalone = executionMode(host, {})
  const adapter = standalone.endsWith('-native')
    ? `the adapter returned by the check (${standalone} uses \`${root}/docs/harness/${host}.md\` only). In that native mode verify the parent entry, host and release against the brief. Stop on mismatch. Never delegate or run the parent playbook`
    : '`' + root + '/docs/harness/orca.md`'
  const check = `Expected host: ${host}. Stop on unknown or different host. Run \`node "${root}/runtime/check.mjs" ${host} role:${name}\` from the task directory. Stop on failure. Read ${adapter}`
  if (name === 'poteto-agent') {
    return [
      `${check}. Verify poteto-mode with \`node "${root}/runtime/check.mjs" ${host} poteto-mode\`, then read \`${root}/skills/poteto-mode/SKILL.md\` in full before acting.`,
      '',
      body,
    ].join('\n')
  }
  return [
    `${check}.`,
    '',
    body,
  ].join('\n')
}

function yamlString(str) {
  return JSON.stringify(String(str ?? ''))
}

function renderForHost(hostId, name, fields, body, pstackRoot) {
  const desc = fields.description || `pstack ${name} role`
  const roleBody = buildRoleBody(name, body, pstackRoot, hostId)
  if (hostId === 'claude') {
    return {
      file: `${name}.md`,
      content: ['---', `name: ${name}`, `description: ${yamlString(desc)}`, '---', '', roleBody, ''].join('\n'),
    }
  }
  if (hostId === 'codex') {
    return {
      file: `${name}.toml`,
      content: [
        `name = ${JSON.stringify(name)}`,
        `description = ${JSON.stringify(desc)}`,
        `developer_instructions = ${JSON.stringify(roleBody)}`,
        '',
      ].join('\n'),
    }
  }
  if (hostId === 'antigravity') {
    const lines = [
      '---',
      'name: ' + name,
      'description: ' + yamlString(desc),
      'mainAgent: true',
      'subagent: true',
      'tools: [read_file, run_command, manage_task, edit_file, write_file]',
      '---',
      '',
      roleBody,
      '',
    ]
    return { file: name + '.md', content: lines.join('\n') }
  }
  if (hostId === 'omp') {
    const lines = ['---', `name: ${name}`, `description: ${yamlString(desc)}`]
    lines.push('---', '', roleBody, '')
    return { file: `${name}.md`, content: lines.join('\n') }
  }
  if (hostId === 'zcode') {
    return {
      file: `${name}.md`,
      content: [
        '---',
        `name: ${yamlString(name)}`,
        `description: ${yamlString(desc)}`,
        'injectAgentsMd: true',
        '---',
        '',
        roleBody,
        '',
      ].join('\n'),
    }
  }
  return null
}

export function roleFiles(agent, tree, releaseRoot) {
  const files = {}
  for (const name of AGENT_NAMES) {
    const { fields, body } = parseFrontmatter(readFileSync(join(tree, 'agents', name + '.md'), 'utf8'))
    if (fields.name !== name || !fields.description || !body) throw Error('Invalid role: ' + name)
    const role = renderForHost(agent, name, fields, body, releaseRoot)
    files['agents/' + role.file] = role.content
  }
  return files
}
