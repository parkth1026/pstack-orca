import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { launchHeadlessShell } from '../scripts/browser.mjs'

test('browser checks start the bundled headless shell and never an installed browser', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pstack-playwright-'))
  const previous = process.env.PLAYWRIGHT_CORE
  t.after(() => {
    if (previous === undefined) delete process.env.PLAYWRIGHT_CORE
    else process.env.PLAYWRIGHT_CORE = previous
    rmSync(dir, { recursive: true, force: true })
  })
  writeFileSync(join(dir, 'package.json'), '{"main":"index.js"}')
  writeFileSync(join(dir, 'index.js'), 'exports.chromium = { launch: async (options) => options }')
  process.env.PLAYWRIGHT_CORE = dir
  const args = ['--disable-gpu']
  assert.deepEqual(await launchHeadlessShell({ args, channel: 'chrome', executablePath: 'chrome.exe' }), { headless: true, args })
})

test('scripts/browser.mjs is the only place that launches a browser', () => {
  const root = join(import.meta.dirname, '..')
  const files = execFileSync('git', ['ls-files', '*.mjs', '*.js', '*.ts', ':!tree'], { cwd: root, encoding: 'utf8' }).trim().split('\n')
  const launchers = files.filter((file) => file !== 'test/browser.test.mjs' && /chromium\s*\.\s*(?:launch|connect)|(?:chrome|msedge)\.exe/.test(readFileSync(join(root, file), 'utf8')))
  assert.deepEqual(launchers, ['scripts/browser.mjs'])
})
