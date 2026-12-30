function maskFences(markdown) {
  let fence
  return markdown.split('\n').map(line => {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence) {
      if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = null
    } else {
      if (!marker || (marker[1][0] === '`' && marker[2].includes('`'))) return line
      fence = marker[1]
    }
    return ' '.repeat(line.length)
  }).join('\n')
}

function destinationEnd(text, start) {
  let depth = 0
  let end = start
  for (; end < text.length; end++) {
    const char = text[end]
    if (/\s/.test(char)) break
    if (char === '\\' && end + 1 < text.length) end++
    else if (char === '(') depth++
    else if (char === ')') {
      if (!depth) break
      depth--
    }
  }
  return end
}

export function destinations(markdown) {
  const text = maskFences(markdown)
  const tokens = /\\[\\`\]<>]|(`+)|<a\s+[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))|\]\(\s*|^ {0,3}\[(?:\\.|[^\]\\\n])+\]:\s*/gim
  const title = /\s+(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^()\\])*\))/y
  const links = []
  let match
  while ((match = tokens.exec(text))) {
    const [token, ticks, double, single, bare] = match
    if (token.startsWith('\\')) continue
    if (ticks) {
      const runs = /`+|\n[ \t]*\n/g
      runs.lastIndex = tokens.lastIndex
      let run
      while ((run = runs.exec(text))) {
        if (run[0].startsWith('\n')) break
        if (run[0] === ticks) {
          tokens.lastIndex = runs.lastIndex
          break
        }
      }
      continue
    }
    const html = double ?? single ?? bare
    let start = tokens.lastIndex
    let end
    if (html !== undefined) {
      end = start - (bare === undefined ? 1 : 0)
      start = end - html.length
    } else if (text[start] === '<') {
      const angle = /^<((?:\\.|[^<>\\\n])*)>/.exec(text.slice(start))
      if (!angle) continue
      start++
      end = start + angle[1].length
    } else {
      end = destinationEnd(text, start)
    }
    if (end > start) links.push({ start, end, href: text.slice(start, end).replace(/\\([!-/:-@[-`{-~])/g, '$1') })
    if (html === undefined) {
      tokens.lastIndex = text[tokens.lastIndex] === '<' ? end + 1 : end
      title.lastIndex = tokens.lastIndex
      if (title.test(text)) tokens.lastIndex = title.lastIndex
    }
  }
  return links
}

export function rewriteLinks(markdown, rewrite) {
  let output = ''
  let offset = 0
  for (const { start, end, href } of destinations(markdown)) {
    const replacement = rewrite(href)
    if (replacement === href) continue
    output += markdown.slice(offset, start) + replacement
    offset = end
  }
  return output + markdown.slice(offset)
}
