import { loadPlaywright, validateArgs } from './browser-launch.mjs'

export async function launchHeadlessShell({ args = [] } = {}) {
  validateArgs(args)
  const chromium = loadPlaywright()
  try {
    return await chromium.launch({ headless: true, args })
  } catch (cause) {
    throw new Error('Cannot start the headless shell. Run npx playwright install chromium for this Playwright version and check PLAYWRIGHT_BROWSERS_PATH.', { cause })
  }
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
