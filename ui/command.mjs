export const MAX_COMMAND = 1024

const split = (code) => code.split(/<([^>]+)>/)

export const commandParts = (code) => split(code).map((text, i) => (i % 2 ? { blank: (i - 1) / 2, name: text } : { text }))

export const cleanFill = (text) => text.replace(/\s*[\r\n\u2028\u2029]+\s*/g, ' ').replace(/\u00a0/g, ' ')

const filled = (fills, i) => cleanFill(fills[i] ?? '').trim()

export function composeCommand(code, fills = []) {
  const parts = split(code)
  if (parts.length === 1) return [code, filled(fills, 0)].filter(Boolean).join(' ')
  return parts.map((text, i) => (i % 2 ? filled(fills, (i - 1) / 2) || `<${text}>` : text)).join('')
}

export const blanksLeft = (code, fills = []) => commandParts(code).filter(({ blank }) => blank !== undefined && !filled(fills, blank)).length
