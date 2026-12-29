import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'

const GUIDE = new URL('../guide/index.html', import.meta.url)

export async function startGuideServer() {
  const html = readFileSync(GUIDE)
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    if (req.headers.host !== authority) return res.writeHead(403).end()
    if (req.url !== '/' && req.url !== '/index.html') return res.writeHead(404).end()
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': html.length })
    res.end(req.method === 'HEAD' ? undefined : html)
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })

  const { port } = server.address()
  const authority = `127.0.0.1:${port}`
  return {
    port,
    url: `http://${authority}/`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}
