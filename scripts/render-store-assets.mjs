import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { fakeHost, openPanel } from '../test/panel-fixture.mjs'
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
const approvedCoverRGB = '3d778a223c0f245cc2d08277ae1d764d3afaac298dd0350765f12820bd85c477'
const viewport = { width: 1600, height: 1000 }
const dataUrl = png => `data:image/png;base64,${png.toString('base64')}`
const images = []

const PANEL_WIDTH = { light: 420, dark: 450 }
const CLEARANCE = 6
const CANVAS = { light: '#f8f9fb', dark: '#101014' }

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

async function renderCoverUntilApprovedRGB() {
  let digest
  for (let attempt = 0; attempt < 20; attempt++) {
    const browser = await launchHeadlessShell({ args: ['--enable-gpu'] })
    try {
      const page = await browser.newPage({ viewport, deviceScaleFactor: 2, offline: true })
      await page.goto(new URL('store-art.html', import.meta.url).href)
      const rgb = downsample(await page.screenshot())
      digest = createHash('sha256').update(rgb).digest('hex')
      if (digest === approvedCoverRGB) {
        return PNG.sync.write({ ...viewport, data: rgb }, { inputColorType: 2, colorType: 2, deflateStrategy: 0 })
      }
    } finally {
      await browser.close()
    }
  }
  throw new Error(`Cover RGB hash ${digest} differs from approval. Check Chrome, fonts and store-art.html.`)
}

async function stableFrame(page) {
  let previous = await page.screenshot()
  for (let attempt = 0; attempt < 4; attempt++) {
    const png = await page.screenshot()
    if (png.equals(previous)) return png
    previous = png
  }
  throw new Error('The panel kept changing between captures')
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

async function capturePanel(browser, theme, { width, height, scale }) {
  const light = theme === 'light'
  const host = fakeHost(light ? {} : {
    routing: {
      code: [{ agent: 'claude', model: 'opus', effort: 'high' }, { agent: 'codex', model: 'gpt-5.4', effort: 'high' }],
      reviewers: [{ agent: 'claude', model: 'fable', effort: 'high' }, { agent: 'antigravity', model: 'gemini-4-neon', effort: 'high' }],
    },
  })
  const { ui, page, problems, close } = await openPanel(browser, { host, theme, width, height, scale })
  if (light) await ui.getByRole('option', { name: 'Fix a bug' }).waitFor()
  else {
    await ui.getByRole('tab', { name: 'Setup' }).click()
    await ui.getByText('Primary: Claude · Opus · high').waitFor()
    await ui.getByText('Antigravity · Gemini 4 Neon · high').waitFor()
  }
  const last = ui.locator(light ? '#copy' : '#role-judge')
  if (!light) {
    const { bottom, clipBottom } = await visibleBounds(last)
    await ui.locator('#setup').evaluate((el, distance) => { el.scrollTop += distance }, Math.ceil(bottom - clipBottom + CLEARANCE))
    const [head, first] = await ui.locator('#roles-head, #single h3').evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })))
    assert(first.top >= head.bottom, 'The dark panel hides Single roles under its header')
  }
  await page.mouse.move(0, 0)
  const png = await stableFrame(page)
  const { top, bottom, clipBottom } = await visibleBounds(last)
  assert(top >= 0 && bottom <= clipBottom - CLEARANCE, `The ${theme} panel content ends at ${bottom}px, less than ${CLEARANCE}px above the visible edge at ${clipBottom}px`)
  assert.deepEqual(problems, [])
  await close()
  return png
}

async function panelImage(browser, page, theme) {
  const section = page.locator(`#${theme}`)
  const img = section.locator('figure img')
  const [width, height] = await img.evaluate((el) => [el.width, el.height])
  const scale = width / PANEL_WIDTH[theme]
  const capture = await capturePanel(browser, theme, { width: PANEL_WIDTH[theme], height: height / scale, scale })
  const { corner, edge } = await readPixels(page, capture, Math.floor(CLEARANCE * scale))
  assert.equal(corner, CANVAS[theme], `The ${theme} panel has the wrong canvas color`)
  assert.equal(edge.length, 1, `The ${theme} panel content reaches the bottom capture edge`)
  await img.evaluate(async (el, src) => {
    el.src = src
    await el.decode()
    if (el.naturalWidth !== el.width || el.naturalHeight !== el.height) throw new Error('The panel capture does not match its frame in store-panels.html')
  }, dataUrl(capture))
  const png = await section.screenshot()
  assert.equal((await readPixels(page, png, 1)).corner, CANVAS[theme], `The ${theme} store image has the wrong canvas color`)
  return png
}

async function guideImage(browser, theme) {
  const light = theme === 'light'
  const page = await browser.newPage({
    colorScheme: theme, reducedMotion: 'reduce',
    viewport: light ? { width: 1472, height: 920 } : viewport,
    deviceScaleFactor: light ? 1600 / 1472 : 1,
  })
  const url = pathToFileURL(join(root, 'guide/index.html'))
  url.hash = light ? 'autonomy?lang=zh' : 'diagrams?lang=en'
  await page.goto(url.href)
  await page.locator(`#theme-${theme}`).click()
  await page.mouse.move(0, 0)
  await page.evaluate(() => window.scrollBy(0, -8))
  const cards = page.locator(light ? '#ladderGrid > *' : '#diagramGrid > *')
  const [bottom, next] = await cards.evaluateAll(([, last, next]) =>
    [last.getBoundingClientRect().bottom, next.getBoundingClientRect().top])
  const { height } = page.viewportSize()
  assert(bottom <= height && next >= height, `Check the ${theme} guide viewport`)
  return page.screenshot()
}

function gallery([icon, cover, ...shots]) {
  const escape = s => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
  const card = image => `<figure>
    <button><img src="${dataUrl(image.png)}" alt="${escape(image.alt)}"></button>
    <figcaption>${escape(image.caption || 'Cover')}<small>${image.path} · ${image.size}</small></figcaption>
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

async function captureScreenshots() {
  const browser = await launchHeadlessShell({ args: ['--disable-gpu', '--force-color-profile=srgb'] })
  try {
    const page = await browser.newPage({ viewport })
    await page.goto(new URL('store-panels.html', import.meta.url).href)
    for (const shot of manifest.screenshots) {
      const png = shot.path.startsWith('images/setup-')
        ? await panelImage(browser, page, shot.theme)
        : await guideImage(browser, shot.theme)
      collect(shot, 1536, png)
    }
  } finally {
    await browser.close()
  }
}

collect({ path: manifest.icon }, 256)
if (shotsOnly) {
  const { data } = collect(manifest.cover, 1024)
  const rgb = data.filter((_, i) => i % 4 !== 3)
  assert.equal(createHash('sha256').update(rgb).digest('hex'), approvedCoverRGB, 'Unapproved cover pixels')
} else {
  collect(manifest.cover, 1024, await renderCoverUntilApprovedRGB())
}
if (values.screenshots || shotsOnly) {
  await captureScreenshots()
} else {
  for (const shot of manifest.screenshots) collect(shot, 1536)
}

assert(images.reduce((sum, image) => sum + image.png.length, 0) <= 8 * 1024 * 1024)
for (const { path, png, size, write } of images) {
  if (write) writeFileAtomic(join(root, path), png)
  console.log(path, size)
}
if (preview) writeFileSync(preview, gallery(images))
