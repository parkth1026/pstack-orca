import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { openGuidePage } from './guide-dom.mjs'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const PAGES = ['ui/panel.html', 'guide/index.html']
const RETIRED = /af5131|d97757|e8957a|e39474|9f4628|9c4527|faf9f5|f3f1ea|f0eee6|262624|30302e|393836|georgia|songti|simsun|(?<!sans-)\bserif\b/i

const channels = (hex) => {
  const digits = hex.slice(1)
  return (digits.length === 3 ? [...digits].map((digit) => digit + digit) : digits.match(/../g)).map((pair) => parseInt(pair, 16))
}
const luminance = (color) => {
  const [r, g, b] = color.map((channel) => channel / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (...colors) => {
  const [low, high] = colors.map((color) => luminance(channels(color))).sort((a, b) => a - b)
  return (high + 0.05) / (low + 0.05)
}

function palettes(html) {
  const pairs = [...html.matchAll(/--([\w-]+):\s*light-dark\((#\w+),\s*(#\w+)\)/g)]
  return { light: Object.fromEntries(pairs.map(([, name, light]) => [name, light])), dark: Object.fromEntries(pairs.map(([, name, , dark]) => [name, dark])) }
}

test('no page or store artwork keeps a color or serif font of the retired theme', () => {
  for (const path of ['ui/template.html', 'guide/template.html', 'scripts/store-art.html', 'scripts/store-panels.html']) assert.doesNotMatch(read(path), RETIRED, path)
  for (const path of PAGES) assert.doesNotMatch(read(path).match(/^[\s\S]*?<\/style>/)[0], RETIRED, path)
  assert.doesNotMatch(read('scripts/render-store-assets.mjs'), RETIRED)
})

test('the panel and the guide share one palette', () => {
  const [panel, guide] = PAGES.map((path) => palettes(read(path).replace(/#fff\b/g, '#ffffff')))
  for (const theme of ['light', 'dark']) {
    for (const [name, color] of Object.entries(panel[theme])) assert.equal(guide[theme][name], color, `${theme} ${name}`)
  }
  assert.deepEqual([panel.light.bg, panel.dark.bg, panel.light.accent, panel.dark.accent], ['#f8f9fb', '#101014', '#0369a1', '#38bdf8'])
})

test('text colors reach 4.5:1 on every surface they can sit on', () => {
  for (const path of PAGES) {
    for (const [theme, colors] of Object.entries(palettes(read(path)))) {
      const surfaces = ['bg', 'surface', 'surface-2', 'select', 'sidebar', 'card'].filter((name) => colors[name])
      const pairs = ['text', 'text-2', 'text-3', 'accent-text', 'warn', 'danger'].flatMap((ink) => surfaces.map((surface) => [ink, surface]))
      pairs.push(['accent-ink', 'accent'], ['accent-text', 'accent-soft'], ['ok', 'bg'], ['ok', 'surface'])
      for (const ink of ['ok', 'warn']) if (colors[`${ink}-soft`]) pairs.push([ink, `${ink}-soft`])
      for (const [ink, surface] of pairs) {
        const ratio = contrast(colors[ink], colors[surface])
        assert.ok(ratio >= 4.5, `${path} ${theme}: ${ink} on ${surface} is ${ratio.toFixed(2)}`)
      }
    }
  }
})

test('no step in the guide diagrams uses the warning color', async () => {
  const page = await openGuidePage({ language: 'en' })
  const steps = page.byId('diagramGrid').querySelectorAll('g')
  assert.ok(steps.some((step) => step.textContent.includes('Log a row')))
  assert.deepEqual(steps.filter((step) => step.classList.contains('warn')).map((step) => step.textContent), [])
})
