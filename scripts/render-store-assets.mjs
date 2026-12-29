import assert from 'node:assert/strict'
import { execFileSync, execSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const manifest = JSON.parse(readFileSync(join(root, 'orca-plugin.json'), 'utf8'))
const preview = process.argv[2]
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || globalPlaywright())
const viewport = { width: 1600, height: 1000 }
const dataUrl = png => `data:image/png;base64,${png.toString('base64')}`
const images = []

function globalPlaywright() {
  const modules = execSync('npm root -g', { encoding: 'utf8' }).trim()
  const core = join(modules, 'playwright-core')
  return existsSync(core) ? core : join(modules, '@playwright', 'cli', 'node_modules', 'playwright-core')
}

function collect(entry, png, limitKB) {
  assert.match(entry.path, /^images\/[a-z-]+\.png$/)
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  const bytes = png.length
  assert.deepEqual([width, height], entry.path === manifest.icon ? [512, 512] : [1600, 1000], entry.path)
  assert(bytes <= limitKB * 1024, `${entry.path} exceeds ${limitKB} KB`)
  images.push({ ...entry, png, size: `${width} × ${height} · ${bytes} bytes` })
}

function capturePanel(theme, dir) {
  const scenario = theme === 'light' ? 'fresh' : 'normal'
  const out = join(dir, `${theme}.png`)
  let previous
  for (let attempt = 0; attempt < 4; attempt++) {
    const json = execFileSync(process.env.ORCA_CLI_COMMAND || 'orca', [
      'plugin', 'shot', '.', '--panel', 'pstack-setup', '--scenario', scenario,
      '--theme', theme, '--width', '640', '--out', out, '--json',
    ], { cwd: root, encoding: 'utf8' })
    const { result } = JSON.parse(json)
    assert(result.settled && result.themeApplied && result.theme === theme && !result.errors.length, json)
    const png = readFileSync(out)
    if (previous?.equals(png)) return dataUrl(png)
    previous = png
  }
  throw new Error(`Orca returned different frames for ${scenario}. Minimize Orca and retry.`)
}

async function panelImage(page, theme, dir) {
  const frame = page.locator(`#${theme}`)
  await frame.locator('img').evaluate(async (img, src) => {
    img.src = src
    await img.decode()
    if (img.naturalHeight < img.height || img.naturalWidth !== 640) throw new Error('Check Orca window size')
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const background = ctx.getImageData(0, 0, 1, 1).data[0]
    const dark = img.closest('section').id === 'dark'
    if (dark ? background > 60 : background < 230) throw new Error('Unexpected panel theme')
    const edge = ctx.getImageData(0, img.height - 3, img.width, 3).data
    if (edge.some((v, i) => i % 4 === 0 && Math.abs(v - background) > 12)) {
      throw new Error('Panel content reaches the capture edge. Check the crop in store-art.html.')
    }
  }, capturePanel(theme, dir))
  return frame.screenshot()
}

async function guideImage(browser, theme) {
  const light = theme === 'light'
  const page = await browser.newPage({
    colorScheme: theme, reducedMotion: 'reduce',
    viewport: light ? { width: 1424, height: 890 } : viewport,
    deviceScaleFactor: light ? 1600 / 1424 : 1,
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
body{max-width:1760px;margin:auto;padding:24px;color:#141413;background:#faf9f5;font:16px/1.5 "Segoe UI Variable Text","PingFang SC","Microsoft YaHei",sans-serif}
h1{font:40px Georgia,SimSun,"Noto Serif CJK SC",serif}
main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}
figure{margin:0;overflow:hidden;background:#fff;border:1px solid #e6e3d8;border-radius:16px;box-shadow:0 1px 2px #1f1e1d0a}
figure:first-child{display:grid;grid-template-rows:1fr auto}
button{display:block;width:100%;padding:0;border:0;cursor:zoom-in}
button:focus-visible{outline:3px solid #af5131;outline-offset:-4px}
button img{display:block;width:100%}
figcaption{padding:16px 20px;font-weight:600}
small{display:block;margin-top:6px;font:14px "Cascadia Mono","SF Mono",Consolas,monospace;color:#5e5d59}
article{display:grid;grid-template-columns:1fr 2fr;min-height:360px;background:#f3f1ea}
div{display:grid;justify-items:center;align-content:center}
div:last-child{grid-area:1/2/3/3;background:#faf9f5}
.dark{background:#262624}.dark small{color:#c3c1b8}
dialog{padding:0;border:0;cursor:zoom-out}dialog::backdrop{background:#141413d9}dialog img{display:block}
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

const browser = await chromium.launch({
  channel: process.env.GUIDE_BROWSER_CHANNEL || 'chrome',
  args: ['--disable-gpu', '--force-color-profile=srgb'],
})
const dir = mkdtempSync(join(tmpdir(), 'pstack-store-'))
try {
  const page = await browser.newPage({ viewport })
  await page.goto(new URL('store-art.html', import.meta.url).href)
  collect({ path: manifest.icon }, await page.locator('#icon').screenshot({ omitBackground: true }), 256)
  collect(manifest.cover, await page.locator('#cover').screenshot(), 1024)
  for (const shot of manifest.screenshots) {
    const png = shot.path.startsWith('images/setup-')
      ? await panelImage(page, shot.theme, dir)
      : await guideImage(browser, shot.theme)
    collect(shot, png, 1536)
  }
  assert(images.reduce((sum, image) => sum + image.png.length, 0) <= 8 * 1024 * 1024)
  mkdirSync(join(root, 'images'), { recursive: true })
  for (const { path, png, size } of images) {
    writeFileSync(join(root, path), png)
    console.log(path, size)
  }
  if (preview) writeFileSync(preview, gallery(images))
} finally {
  rmSync(dir, { recursive: true, force: true })
  await browser.close()
}
