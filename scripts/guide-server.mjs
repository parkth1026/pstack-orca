import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_GUIDE_DIR = join(REPO_ROOT, 'guide')
const ASSET_NAME_RE = /^[a-z0-9-]+\.(?:jpg|png)$/
const MAX_BODY_BYTES = 64 * 1024

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (chunks.length === 0) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }))
      }
    })
    req.on('error', reject)
  })
}

export async function startGuideServer({
  guideDir = DEFAULT_GUIDE_DIR,
  onTargets = async () => ({ ok: true, workspace: null, terminals: [], chats: [], agents: [] }),
  onPrompts = async () => ({ ok: false, code: 'unavailable', message: 'Prompts handler unavailable' }),
  onDispatch = async () => ({ ok: false, code: 'unavailable', message: 'Dispatch handler unavailable' }),
} = {}) {
  const token = randomBytes(24).toString('hex')
  let port = 0

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://127.0.0.1:${port || 80}`)
      const path = url.pathname

      // The page embeds the API token, so a DNS-rebound hostname must not be able to read it.
      if (req.headers.host !== `127.0.0.1:${port}`) {
        return sendJson(res, 403, { ok: false, code: 'forbidden', message: 'Unexpected Host header' })
      }

      if (path.startsWith('/api/')) {
        const origin = req.headers.origin
        const expectedOrigin = `http://127.0.0.1:${port}`
        if (req.headers['x-pstack-token'] !== token || (origin && origin !== expectedOrigin)) {
          return sendJson(res, 403, { ok: false, code: 'forbidden', message: 'Invalid local guide token' })
        }
        if (path === '/api/targets' && req.method === 'GET') {
          return sendJson(res, 200, await onTargets())
        }
        if (path === '/api/prompts' && req.method === 'GET') {
          const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'zh'
          return sendJson(res, 200, await onPrompts({ action: 'list', lang }))
        }
        if (path === '/api/prompts' && req.method === 'POST') {
          const body = await readJsonBody(req)
          return sendJson(res, 200, await onPrompts(body))
        }
        if (path === '/api/dispatch' && req.method === 'POST') {
          const body = await readJsonBody(req)
          return sendJson(res, 200, await onDispatch(body))
        }
        return sendJson(res, 404, { ok: false, code: 'not_found', message: 'Unknown API route' })
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405)
        res.end()
        return
      }

      if (path === '/' || path === '/index.html') {
        const htmlPath = join(guideDir, 'index.html')
        if (!existsSync(htmlPath)) {
          res.writeHead(404)
          res.end('Guide index.html not found')
          return
        }
        const raw = readFileSync(htmlPath, 'utf8')
        const injected = raw.replace('</head>', `<script>window.__PSTACK_GUIDE_TOKEN__=${JSON.stringify(token)};</script>\n</head>`)
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        })
        res.end(req.method === 'HEAD' ? undefined : injected)
        return
      }

      if (path === '/generated/data.js') {
        const dataPath = join(guideDir, 'generated', 'data.js')
        if (!existsSync(dataPath)) {
          res.writeHead(404)
          res.end()
          return
        }
        const buf = readFileSync(dataPath)
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(req.method === 'HEAD' ? undefined : buf)
        return
      }

      if (path.startsWith('/generated/assets/')) {
        const fileName = path.slice('/generated/assets/'.length)
        if (!ASSET_NAME_RE.test(fileName)) {
          res.writeHead(400)
          res.end()
          return
        }
        const assetPath = join(guideDir, 'generated', 'assets', fileName)
        if (!existsSync(assetPath)) {
          res.writeHead(404)
          res.end()
          return
        }
        const mime = fileName.endsWith('.png') ? 'image/png' : 'image/jpeg'
        const buf = readFileSync(assetPath)
        res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'public, max-age=3600' })
        res.end(req.method === 'HEAD' ? undefined : buf)
        return
      }

      res.writeHead(404)
      res.end('Not found')
    } catch (err) {
      sendJson(res, err?.status || 500, { ok: false, code: 'io_error', message: err?.message || String(err) })
    }
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })

  const addr = server.address()
  port = typeof addr === 'object' && addr ? addr.port : 0
  const baseUrl = `http://127.0.0.1:${port}`

  return {
    port,
    token,
    url: `${baseUrl}/`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}
