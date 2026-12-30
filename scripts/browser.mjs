import { execSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { join } from 'node:path'

export function launchChrome(options) {
  const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim()
  const candidates = [process.env.PLAYWRIGHT_CORE, join(globalRoot, 'playwright-core'), join(globalRoot, '@playwright', 'cli', 'node_modules', 'playwright-core')].filter(Boolean)
  for (const dir of candidates) {
    let playwright
    try {
      playwright = createRequire(join(dir, 'package.json'))(dir)
    } catch {
      continue
    }
    return playwright.chromium.launch({ channel: process.env.GUIDE_BROWSER_CHANNEL || 'chrome', ...options })
  }
  console.error('playwright-core not found. Set PLAYWRIGHT_CORE to its package folder. Browser checks were NOT run.')
  process.exit(2)
}

export async function runChecks(browser, checks, only) {
  const started = Date.now()
  const queue = Object.entries(checks).filter(([name]) => !only || name.includes(only))
  const total = queue.length
  if (!total) throw new Error(`No check matches '${only}'`)
  let failed = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length > 0) {
      const [name, check] = queue.shift()
      const cleanups = []
      try {
        await check({ after: (fn) => cleanups.push(fn) })
        console.log(`PASS ${name}`)
      } catch (err) {
        failed += 1
        console.log(`FAIL ${name}\n${err.stack}`)
      } finally {
        for (const cleanup of cleanups) await cleanup()
      }
    }
  }))
  console.log(`${total - failed}/${total} passed in Chromium ${browser.version()}, ${((Date.now() - started) / 1000).toFixed(1)}s`)
  return failed
}
