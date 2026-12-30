import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { launchOptions } from '../scripts/browser-launch.mjs'

test('only the shared launcher may start Chromium or select a browser executable', () => {
  const cwd = join(import.meta.dirname, '..')
  const files = execFileSync('git', ['ls-files', '-z'], { cwd, encoding: 'utf8' }).split('\0')
  const unsafe = [
    /\b(?:launch|launchPersistentContext|launchServer)\s*['"]?\s*\]?\s*\(/g,
    /\b(?:chrome|msedge)\.exe\b/gi,
    /\bexecutablePath['"]?\s*:/g,
    /\bchannel['"]?\s*:\s*['"\x60](?:chrome|msedge|chromium)\b/gi,
  ]
  const violations = []
  for (const file of files) {
    if (!/\.(?:[cm]?[jt]sx?|json)$/i.test(file)) continue
    let source = readFileSync(join(cwd, file), 'utf8')
    if (file === 'scripts/browser.mjs') source = source.replace(/chromium\.launch\(\{ headless: true, args \}\)/, '')
    for (const rule of unsafe) {
      for (const match of source.matchAll(rule)) {
        violations.push(file + ':' + source.slice(0, match.index).split('\n').length)
      }
    }
    if (file.endsWith('.playwright/cli.config.json') && /"args"\s*:/.test(source)) violations.push(file)
  }
  assert.deepEqual(violations, [])
})

test('default launch uses the bundled headless shell, including store screenshots', async () => {
  assert.deepEqual(await launchOptions(), { headless: true })
  const args = ['--disable-gpu', '--force-color-profile=srgb']
  assert.deepEqual(await launchOptions(null, '', args), { headless: true, args })
})

function chromiumWith(defaults) {
  const browserType = { defaultArgs: ({ args = [] }) => [...defaults, ...args] }
  return { _connection: { toImpl: () => browserType } }
}

test('explicit channels preserve every default and send exactly one guarded switch', async () => {
  const guards = ['AutofillAiWalletPrivatePasses', 'AutofillAmbientAutofill']
  for (const channel of ['chrome', 'msedge', 'chromium']) {
    for (const features of [['First', 'NewInThisVersion'], ['Second', ...guards]]) {
      const defaults = ['--headless', '--disable-features=' + features.join(',')]
      const chromium = chromiumWith(defaults)
      const options = await launchOptions(chromium, channel, ['--disable-gpu'])
      assert.equal(options.channel, channel)
      const args = [...defaults, ...options.args]
      const effective = args.filter(arg => !options.ignoreDefaultArgs?.includes(arg))
      assert.deepEqual(effective.filter(arg => !arg.startsWith('--disable-features=')), ['--headless', '--disable-gpu'])
      assert.deepEqual(effective.filter(arg => arg.startsWith('--disable-features=')), [
        '--disable-features=' + [...new Set([...features, ...guards])].join(','),
      ])
    }
  }
})

test('rejects unknown channels, feature overrides and missing or ambiguous defaults', async () => {
  await assert.rejects(launchOptions(null, 'other'), /GUIDE_BROWSER_CHANNEL/)
  await assert.rejects(launchOptions(null, 'chrome', ['--disable-features=X']), /features/)
  const invalid = [null, chromiumWith([]), chromiumWith(['--disable-features=']), chromiumWith(['--disable-features=A', '--disable-features=B'])]
  for (const chromium of invalid) {
    await assert.rejects(launchOptions(chromium, 'chrome'), /Autofill guard/)
  }
})
