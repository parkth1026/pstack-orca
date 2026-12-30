import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { AGENTS, fakeHost, openPanel } from '../test/panel-fixture.mjs'
import { launchHeadlessShell } from './browser.mjs'
import { findCore } from './browser-launch.mjs'
import { writeFileAtomic } from './user-files.mjs'

const root = resolve(import.meta.dirname, '..')
const manifest = JSON.parse(readFileSync(join(root, 'orca-plugin.json'), 'utf8'))
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { screenshots: { type: 'boolean' }, 'screenshots-only': { type: 'boolean' } },
})
const shotsOnly = values['screenshots-only']
assert(!(shotsOnly && values.screenshots), 'Choose either --screenshots or --screenshots-only')
const [preview] = positionals
assert(positionals.length <= 1 && (!preview || preview.endsWith('.html')), 'Expected an optional HTML preview file')
const require = createRequire(import.meta.url)
const core = findCore()
const { PNG } = require(join(core, 'lib/utilsBundle.js'))
const approvedCoverRGB = '22a09f8480464617cf560f360a9ee92449fa66797599fcebe344743b82cfd4a8'
const viewport = { width: 1600, height: 1000 }
const dataUrl = png => `data:image/png;base64,${png.toString('base64')}`
const images = []

const CSS_WIDTH = { install: 420, roles: 602, tasks: 420, search: 470, diagrams: 1220, prompts: 1100 }
const CLEARANCE = 6
const CANVAS = '#101014'

function collect(entry, limitKB, generated) {
  assert.match(entry.path, /^images\/[a-z-]+\.png$/)
  assert(!images.some(image => image.path === entry.path), 'Duplicate store image path')
  const png = generated ?? readFileSync(join(root, entry.path))
  const bytes = png.length
  assert(bytes <= limitKB * 1024, `${entry.path} exceeds ${limitKB} KiB`)
  const decoded = PNG.sync.read(png)
  const { width, height } = decoded
  assert.deepEqual([width, height], entry.path === manifest.icon ? [512, 512] : [1600, 1000], entry.path)
  images.push({ ...entry, png, write: !!generated, size: `${width} × ${height} · ${bytes} bytes` })
  return decoded
}

function downsample(png) {
  const { width, height, data } = PNG.sync.read(png)
  assert.equal(width, viewport.width * 2)
  assert.equal(height, viewport.height * 2)
  const stride = width * 4
  const rgb = Buffer.alloc(viewport.width * viewport.height * 3)
  let out = 0
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      for (let c = 0; c < 3; c++) {
        const i = y * stride + x * 4 + c
        rgb[out++] = (data[i] + data[i + 4] + data[i + stride] + data[i + stride + 4]) >> 2
      }
    }
  }
  return rgb
}

async function renderCover(browser) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2, offline: true })
  await page.goto(new URL('store-art.html', import.meta.url).href)
  assert.doesNotMatch(await page.locator('main').innerText(), /\p{Nd}/u)
  const rgb = downsample(await page.screenshot())
  await page.close()
  return PNG.sync.write({ ...viewport, data: rgb }, { inputColorType: 2, colorType: 2, deflateStrategy: 0 })
}

async function stableFrame(page) {
  let previous = await page.screenshot()
  for (let attempt = 0; attempt < 4; attempt++) {
    const png = await page.screenshot()
    if (png.equals(previous)) return png
    previous = png
  }
  throw new Error('The page kept changing between captures')
}

const readPixels = (page, png, edgeRows) => page.evaluate(async ([src, rows]) => {
  const img = new Image()
  img.src = src
  await img.decode()
  const canvas = new OffscreenCanvas(img.width, img.height)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const colors = (...area) => {
    const { data } = ctx.getImageData(...area)
    const found = new Set()
    for (let i = 0; i < data.length; i += 4) found.add('#' + [...data.subarray(i, i + 3)].map((channel) => channel.toString(16).padStart(2, '0')).join(''))
    return [...found]
  }
  return { corner: colors(0, 0, 1, 1)[0], edge: colors(0, img.height - rows, img.width, rows) }
}, [dataUrl(png), edgeRows])

const visibleBounds = (locator) => locator.evaluate((el) => {
  const { top, bottom } = el.getBoundingClientRect()
  let clipBottom = innerHeight
  for (let box = el.parentElement; box; box = box.parentElement) {
    if (getComputedStyle(box).overflowY === 'visible') continue
    clipBottom = Math.min(clipBottom, box.getBoundingClientRect().top + box.clientTop + box.clientHeight)
  }
  return { top, bottom, clipBottom }
})

async function capturePanel(browser, theme, view, size) {
  const host = fakeHost({
    agents: AGENTS.filter(agent => agent.id !== 'opencode'),
    installed: view === 'install' ? [] : ['claude', 'codex', 'antigravity'],
    routing: {
      code: [{ agent: 'claude' }, { agent: 'codex' }],
      judge: [{ agent: 'codex' }, { agent: 'antigravity' }],
    },
  })
  const { ui, page, problems, close } = await openPanel(browser, {
    host, theme, ...size, file: join(root, 'ui/panel.html'),
  })
  let last
  if (view === 'tasks' || view === 'search') {
    const bug = ui.getByRole('option', { name: 'Fix a bug', selected: true })
    await bug.waitFor()
    if (view === 'search') {
      await ui.locator('#q').fill('fix a bug')
      assert.equal(await ui.getByRole('option').first().getAttribute('id'), await bug.getAttribute('id'))
      const request = ui.getByRole('textbox', { name: 'symptom' })
      await request.fill('duplicate notifications after a retry')
      await request.blur()
      const prompt = ui.locator('.slip')
      assert(await prompt.evaluate(el => el.scrollHeight <= el.clientHeight), 'The assembled prompt is clipped')
      assert.equal(await prompt.textContent(),
        '/poteto-mode Fix duplicate notifications after a retry. Reproduce it first, use /tdd if a local test fits, and show before and after output.')
    } else {
      const row = await visibleBounds(ui.locator('#o-prototype'))
      assert(row.bottom <= row.clipBottom, 'The last Daily work task is cut off')
    }
    last = ui.locator('#copy')
  } else {
    await ui.getByRole('tab', { name: 'Setup' }).click()
    await ui.locator('#install .sec small').evaluate(el => { el.style.display = 'none' })
    if (view === 'install') {
      last = ui.locator('#install')
      await last.getByRole('button', { name: 'Install detected CLIs' }).waitFor()
    } else {
      assert.equal(await ui.locator('#install .yes').count(), 3)
      await ui.getByText('Primary: Claude · Use Orca settings').waitFor()
      await ui.getByText('Backup 1: Codex · Use Orca settings').waitFor()
      last = ui.locator('#role-judge')
      await last.getByText('Codex · Use Orca settings').waitFor()
      await last.getByText('Antigravity · Use Orca settings').waitFor()
      const { bottom, clipBottom } = await visibleBounds(last)
      await ui.locator('#setup').evaluate((el, distance) => { el.scrollTop += distance }, Math.ceil(bottom - clipBottom + CLEARANCE))
      const head = await visibleBounds(ui.locator('#roles-head'))
      const intro = await visibleBounds(ui.locator('#roles-intro'))
      assert(head.bottom <= intro.top, 'Role Overrides obscures the intro')
    }
  }
  await ui.locator('#lang').evaluate(el => { el.style.display = 'none' })
  assert.doesNotMatch(await ui.locator('body').innerText(), /\p{Script=Han}|pstack v\d|GPT-\d/iu)
  await page.mouse.move(0, 0)
  const png = await stableFrame(page)
  const { top, bottom, clipBottom } = await visibleBounds(last)
  assert(top >= 0 && bottom <= clipBottom - CLEARANCE, `Check the bottom of the ${view} panel`)
  assert.deepEqual(problems, [])
  await close()
  return png
}

async function captureGuide(browser, theme, view, { width, height, scale }) {
  const prompts = view === 'prompts'
  const page = await browser.newPage({
    colorScheme: theme, reducedMotion: 'reduce', offline: true,
    viewport: { width, height }, deviceScaleFactor: scale,
  })
  const url = pathToFileURL(join(root, 'guide/index.html'))
  url.hash = `${view}?lang=en`
  await page.goto(url.href)
  await page.locator(`#theme-${theme}`).click()
  await page.locator('#langBtn, #versionLabel').evaluateAll(els => els.forEach(el => { el.style.display = 'none' }))
  const cards = page.locator(prompts ? '#promptGrid > *' : '#diagramGrid > *')
  const first = cards.first()
  if (prompts) {
    await page.locator('#promptSearch').fill('Verify one change')
    assert.equal(await cards.count(), 1)
    assert.equal(await first.getAttribute('data-prompt'), 'pstack-autopilot')
    const inputs = first.locator('input')
    const fields = ['main', 'fix duplicate notifications', 'notification retries', 'the retry test', 'one notification per order']
    for (const [i, value] of fields.entries()) await inputs.nth(i).fill(value)
    await inputs.last().blur()
    assert(await inputs.evaluateAll(els => els.every(el => el.scrollWidth <= el.clientWidth)), 'A handoff field is clipped')
    assert.match(await first.locator('pre').innerText(), /After cross-vendor blind review, .*Do not push or merge\.$/)
    await first.getByRole('button', { name: 'Copy' }).waitFor()
  } else {
    await page.getByText('How /poteto-mode picks a playbook').waitFor()
  }
  await page.mouse.move(0, 0)
  if (prompts) await page.locator('#prompts').evaluate(el => el.scrollIntoView())
  else await first.evaluate(card => window.scrollBy(0, card.getBoundingClientRect().bottom + 9 - innerHeight))
  for (const link of await page.locator('#chapterNav a').all()) {
    const { top, bottom, clipBottom } = await visibleBounds(link)
    assert(top >= clipBottom || bottom <= clipBottom, 'The last visible chapter is cut off')
  }
  assert.doesNotMatch(await page.locator('#side').innerText(), /\p{Script=Han}/u)
  assert.doesNotMatch(await page.locator('#' + view).innerText(), /\p{Script=Han}/u)
  const { top, bottom } = await visibleBounds(first)
  assert(top >= 0 && bottom <= height - CLEARANCE, `Check the ${view} viewport`)
  if (!prompts) assert((await visibleBounds(cards.nth(1))).top >= height, 'The next diagram is visible')
  const png = await stableFrame(page)
  assert.equal(await page.locator('#nav [aria-current]').getAttribute('id'), 'nav-' + view)
  await page.close()
  return png
}

async function framedImage(browser, page, { path, theme }) {
  assert.equal(theme, 'dark')
  const section = page.locator('#' + basename(path, '.png'))
  assert.doesNotMatch(await section.innerText(), /\p{Script=Han}|\p{Nd}/u)
  const guide = await section.evaluate(el => el.classList.contains('guide'))
  const captureView = guide ? captureGuide : capturePanel
  for (const img of await section.locator('figure img').all()) {
    const { id, width, height } = await img.evaluate(el => ({ id: el.id, width: el.width, height: el.height }))
    const cssWidth = CSS_WIDTH[id]
    const scale = width / cssWidth
    const size = { width: cssWidth, height: Math.round(height / scale), scale }
    const capture = await captureView(browser, theme, id, size)
    if (!guide) {
      const { corner, edge } = await readPixels(page, capture, Math.floor(CLEARANCE * scale))
      assert.equal(corner, CANVAS, `The ${id} panel has the wrong canvas color`)
      assert.equal(edge.length, 1, `The ${id} panel content reaches the bottom capture edge`)
    }
    await img.evaluate(async (el, src) => {
      el.src = src
      await el.decode()
      if (el.naturalWidth !== el.width || el.naturalHeight !== el.height) throw new Error('Capture does not match its frame in store-panels.html')
    }, dataUrl(capture))
  }
  const png = await section.screenshot()
  assert.equal((await readPixels(page, png, 1)).corner, CANVAS, `${path} has the wrong canvas color`)
  return png
}

function gallery([icon, cover, ...shots]) {
  const escape = s => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
  const card = image => `<figure>
    <button><img src="${dataUrl(image.png)}" alt="${escape(image.alt)}"></button>
    <figcaption>${escape(image.alt)}<small>${image.path} · ${image.size}</small></figcaption>
  </figure>`
  const sample = (px, theme) => `<div class="${theme}"><img width="${px}" src="${dataUrl(icon.png)}" alt="pstack"><small>${px} px · ${theme}</small></div>`
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>pstack for Orca · Store images</title>
<style>
body{max-width:1760px;margin:auto;padding:24px;color:#101014;background:#f8f9fb;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
h1{font-size:40px;font-weight:600;letter-spacing:-.03em}
main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}
figure{margin:0;overflow:hidden;background:#fff;border:1px solid #e2e5ec;border-radius:16px}
figure:first-child{display:grid;grid-template-rows:1fr auto}
button{display:block;width:100%;padding:0;border:0;cursor:zoom-in}
button:focus-visible{outline:3px solid #0369a1;outline-offset:-4px}
button img{display:block;width:100%}
figcaption{padding:16px 20px;font-weight:600}
small{display:block;margin-top:6px;font:14px ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;color:#464a57}
article{display:grid;grid-template-columns:1fr 2fr;min-height:360px;background:#f0f2f6}
div{display:grid;justify-items:center;align-content:center}
div:last-child{grid-area:1/2/3/3;background:#f8f9fb}
.dark{background:#101014}.dark small{color:#c2c2cb}
dialog{padding:0;border:0;cursor:zoom-out}dialog::backdrop{background:#101014d9}dialog img{display:block}
@media(max-width:900px){main{grid-template-columns:100%}}
@media(max-width:460px){article{display:flex;flex-wrap:wrap}div{flex:auto;padding:12px}}
</style>
<h1>pstack for Orca</h1><p>Select the cover or a screenshot to see it at full size. Press Esc to close.</p>
<main><figure><article>${sample(48, 'light')}${sample(48, 'dark')}${sample(256, 'light')}</article>
<figcaption>Plugin icon<small>${icon.path} · ${icon.size}</small></figcaption></figure>
${[cover, ...shots].map(card).join('\n')}</main>
<dialog aria-label="Full size image"></dialog>
<script>
const dialog = document.querySelector('dialog')
for (const button of document.querySelectorAll('button')) button.onclick = () => {
  dialog.replaceChildren(button.firstChild.cloneNode())
  dialog.showModal()
}
dialog.onclick = () => dialog.close()
</script></html>`
}

collect({ path: manifest.icon }, 256)
const browser = await launchHeadlessShell({ args: ['--disable-gpu', '--force-color-profile=srgb'] })
try {
  const { data } = collect(manifest.cover, 1024, shotsOnly ? undefined : await renderCover(browser))
  const rgb = data.filter((_, i) => i % 4 !== 3)
  assert.equal(createHash('sha256').update(rgb).digest('hex'), approvedCoverRGB, 'Unapproved cover pixels')
  const page = await browser.newPage({ viewport, offline: true })
  await page.goto(new URL('store-panels.html', import.meta.url).href)
  for (const shot of manifest.screenshots) collect(shot, 1536, await framedImage(browser, page, shot))
} finally {
  await browser.close()
}

assert(images.reduce((sum, image) => sum + image.png.length, 0) <= 8 * 1024 * 1024)
for (const { path, png, size, write } of images) {
  if (write) writeFileAtomic(join(root, path), png)
  console.log(path, size)
}
if (preview) writeFileSync(preview, gallery(images))
