import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const disableFeatures = '--disable-features='

function findCore() {
  if (process.env.PLAYWRIGHT_CORE) return resolve(process.env.PLAYWRIGHT_CORE)
  try {
    return dirname(require.resolve('playwright-core/package.json'))
  } catch {
    const modules = execSync('npm root -g', { encoding: 'utf8' }).trim()
    const core = join(modules, 'playwright-core')
    return existsSync(core) ? core : join(modules, '@playwright', 'cli', 'node_modules', 'playwright-core')
  }
}

export async function launchOptions(chromium, channel, args = []) {
  if (args.some(arg => arg.startsWith('--disable-features') || arg.startsWith('--enable-features'))) {
    throw new Error('Only the browser launcher may set Chromium features')
  }
  const options = { headless: true }
  if (args.length) options.args = args
  if (!channel) return options
  if (!['chrome', 'msedge', 'chromium'].includes(channel)) throw new Error('Unsupported GUIDE_BROWSER_CHANNEL')
  options.channel = channel

  // Playwright filters ignoreDefaultArgs by exact string. Chromium honors only the last feature switch.
  let switches
  try {
    const browserType = chromium._connection.toImpl(chromium)
    const defaults = await browserType.defaultArgs(options, false, '')
    switches = defaults.filter(arg => arg.startsWith(disableFeatures))
  } catch (cause) {
    throw new Error('Cannot read Playwright defaults for the Autofill guard. Unset GUIDE_BROWSER_CHANNEL.', { cause })
  }
  if (switches.length !== 1 || !switches[0].slice(disableFeatures.length).trim()) {
    throw new Error('Autofill guard requires one Playwright feature list. Unset GUIDE_BROWSER_CHANNEL.')
  }
  const features = new Set(switches[0].slice(disableFeatures.length).split(','))
  features.add('AutofillAiWalletPrivatePasses')
  features.add('AutofillAmbientAutofill')
  const merged = disableFeatures + [...features].join(',')
  if (merged === switches[0]) return options
  options.ignoreDefaultArgs = switches
  options.args = [...args, merged]
  return options
}

export function loadPlaywright() {
  const core = findCore()
  if (!existsSync(join(core, 'package.json'))) {
    console.error('playwright-core not found. Set PLAYWRIGHT_CORE to its package folder. Browser checks were NOT run.')
    process.exit(2)
  }
  const { chromium } = require(core)
  async function launchBrowser(args) {
    const options = await launchOptions(chromium, process.env.GUIDE_BROWSER_CHANNEL, args)
    try {
      return await chromium.launch(options)
    } catch (cause) {
      if (options.channel) throw cause
      throw new Error('Cannot start the headless shell. Run npx playwright install chromium for this Playwright version and check PLAYWRIGHT_BROWSERS_PATH.', { cause })
    }
  }
  return { core, launchBrowser }
}
