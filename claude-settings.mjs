import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { checkDir, digest, planChange, readOptional } from './deployment.mjs'

export const market = 'pstack-orca-private'
export const pluginId = 'pstack-orca@' + market
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const samePath = (value, path) => typeof value === 'string' && isAbsolute(value) && !relative(value, path)
const local = (entry, root) => entry?.source?.source === 'directory' && samePath(entry.source.path, root)

function document(path, changes) {
  checkDir(dirname(path))
  const before = readOptional(path)
  let original = ''
  let data = {}
  if (before) {
    try {
      original = new TextDecoder('utf-8', { fatal: true }).decode(before)
      data = JSON.parse(original)
    } catch {
      throw Error('Invalid JSON in ' + path)
    }
    if (!record(data)) throw Error('Expected an object in ' + path)
  }
  function save(remove = false) {
    const newline = original.includes('\r\n') ? '\r\n' : '\n'
    const indent = original.match(/\n([ \t]+)"/)?.[1] ?? (original.includes('\n') || !original ? 2 : 0)
    const suffix = !original || original.endsWith('\n') ? newline : ''
    const text = JSON.stringify(data, null, indent).replaceAll('\n', newline) + suffix
    planChange(changes, path, remove ? null : text, before ? digest(before) : undefined)
  }
  return { data, save, exists: !!before }
}

function checkIndexes(dir, root, action, owned, changes) {
  const plugins = join(dir, 'plugins')
  const cache = join(plugins, 'cache', market, 'pstack-orca')
  checkDir(dirname(cache))
  const known = document(join(plugins, 'known_marketplaces.json'), changes)
  const installed = document(join(plugins, 'installed_plugins.json'), changes)
  const entry = known.data[market]
  const records = installed.data.plugins?.[pluginId]
  if (entry && (!local(entry, root) || !samePath(entry.installLocation, root)))
    throw Error('Conflicting Claude marketplace ' + market + ' in ' + plugins)
  if (records && (!entry || !Array.isArray(records) || records.length !== 1 ||
      records[0]?.scope !== 'user' || typeof records[0].installPath !== 'string' ||
      !samePath(dirname(records[0].installPath), cache)))
    throw Error('Conflicting Claude registration ' + pluginId + ' in ' + plugins)
  if (action === 'uninstall') {
    if (records && owned.includes('registration')) {
      delete installed.data.plugins[pluginId]
      installed.save()
    }
    if (entry && owned.includes('index')) {
      delete known.data[market]
      known.save()
    }
  }
}

export function planClaudeSettings(home, root, action, prior = []) {
  const dir = resolve(home, '.claude')
  const path = join(dir, 'settings.json')
  const changes = []
  const owned = [...prior]
  const { data, save } = document(path, changes)
  const wasRegistered = local(data.extraKnownMarketplaces?.[market], root) && data.enabledPlugins?.[pluginId] === true
  const fields = [
    ['extraKnownMarketplaces', market],
    ['enabledPlugins', pluginId],
  ]
  let changed = false
  for (const [section, key] of fields) {
    if (section in data && !record(data[section])) throw Error('Invalid ' + section + ' in ' + path)
    const current = data[section]?.[key]
    if (current !== undefined && !(key === market ? local(current, root) : typeof current === 'boolean'))
      throw Error('Conflicting ' + key + ' in ' + path)
    if (action === 'uninstall' && owned.includes(key) && current !== undefined && current !== false) {
      delete data[section][key]
      if (owned.includes(section) && !Object.keys(data[section]).length) delete data[section]
      changed = true
    }
  }
  if (changed) save(owned.includes('file') && !Object.keys(data).length)
  if (action !== 'uninstall' || prior.length) checkIndexes(dir, root, action, owned, changes)
  const registered = !!data.extraKnownMarketplaces?.[market] && data.enabledPlugins?.[pluginId] === true
  return { path, changes, owned, registered, wasRegistered }
}

export function claudeStartup(home, root) {
  try {
    const { registered } = planClaudeSettings(home, root, 'status')
    return { registered }
  } catch (error) {
    return { registered: false, error: error.message }
  }
}
