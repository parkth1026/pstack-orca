import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const rules = { cursor: 'pstack-models.mdc', claude: 'pstack-models.md' }

export function officialRules(home, labels, budgets) {
  const fields = Object.fromEntries(['budget', ...labels].map(label => [label, {}]))
  const warnings = []
  const hash = createHash('sha256')
  for (const [source, file] of Object.entries(rules)) {
    try {
      const base = join(home, '.' + source)
      const folder = join(base, 'rules')
      const path = join(folder, file)
      if (![base, folder].every(dir => lstatSync(dir).isDirectory())) throw Error('unsafe directory')
      const stat = lstatSync(path)
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > 65536) throw Error('unsafe file')
      const bytes = readFileSync(path)
      hash.update(source).update(bytes)
      const lines = new TextDecoder('utf-8', {fatal:true}).decode(bytes).split(/\r?\n/)
      if (lines[0]?.trim() === '---') {
        const end = lines.findIndex((line, i) => i && line.trim() === '---')
        if (end < 1) throw Error('invalid header')
        lines.splice(0, end + 1)
      }
      const seen = new Set()
      for (let line of lines) {
        line = line.trim()
        if (line.startsWith('# budget:')) line = line.slice(2)
        else if (!line || line.startsWith('#')) continue
        const index = line.indexOf(':')
        const label = line.slice(0, index)
        if (index < 1 || !Object.hasOwn(fields, label)) continue
        const value = line.slice(index + 1).trim()
        if (seen.has(label)) {
          delete fields[label][source]
          warnings.push(source + ' ' + label + ': duplicate field')
          continue
        }
        seen.add(label)
        if (label === 'budget') {
          const budget = value.split(' ')[0]
          if (!Object.hasOwn(budgets, budget) || value !== budget + ' (' + budgets[budget] + ')') {
            warnings.push(source + ' budget: invalid')
            continue
          }
          fields[label][source] = budget
        } else if (/^[\w./:+,-]+(?:[ \t]+[\w./:+,-]+)*$/.test(value) && value.length <= 1024) {
          fields[label][source] = value
        } else warnings.push(source + ' ' + label + ': invalid model list')
      }
    } catch (error) {
      if (error.code !== 'ENOENT') warnings.push(source + ': unsafe or unreadable rule')
    }
  }
  return { fields, warnings, revision: hash.digest('hex') }
}

export function mapModel(source, value, catalog) {
  if (value === 'auto' || value === 'inherit-parent') return value
  const family = source === 'claude' && /^(opus|sonnet|haiku|fable) (low|medium|high|xhigh)$/.exec(value)
  const slug = /^([\w./:+-]+?)-(low|medium|high|xhigh)(-fast)?$/.exec(value)
  const id = slug ? slug[1] : value
  const effort = family ? family[2] : slug?.[2]
  const matches = []
  for (const agent of catalog.targets) {
    if (family && agent !== 'claude') continue
    const models = catalog.models(agent)
    const exact = models.filter(m => m.id === id)
    const candidates = family
      ? models.filter(m => m.id.startsWith('claude-' + family[1] + '-'))
      : exact
    for (const model of candidates) {
      if (effort && !model.efforts?.some(e => e.value === effort)) continue
      matches.push([agent, model.id, effort].filter(Boolean).join(' '))
    }
  }
  if (matches.length > 1) throw Error(value + ' ambiguous: ' + matches.join(', '))
  if (!matches.length) throw Error(value + ' unavailable')
  return matches[0]
}
