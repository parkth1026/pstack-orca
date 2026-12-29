import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { get } from 'node:http'
import test from 'node:test'
import { startGuideServer } from '../scripts/guide-server.mjs'

test('both loopback paths return the exact offline bytes with no injected configuration', async (t) => {
  const srv = await startGuideServer()
  t.after(() => srv.close())
  assert.equal(srv.url, `http://127.0.0.1:${srv.port}/`)
  const html = readFileSync(new URL('../guide/index.html', import.meta.url))
  assert.doesNotMatch(html.toString(), /pstack-host-config|__PSTACK_GUIDE_TOKEN__|\bfetch\(|createHostAdapter/)
  for (const path of ['', 'index.html']) {
    for (const method of ['GET', 'HEAD']) {
      const res = await fetch(srv.url + path, { method })
      assert.equal(res.status, 200)
      assert.equal(res.headers.get('content-type'), 'text/html; charset=utf-8')
      assert.equal(res.headers.get('cache-control'), 'no-store')
      assert.equal(Number(res.headers.get('content-length')), html.length)
      assert.deepEqual(Buffer.from(await res.arrayBuffer()), method === 'HEAD' ? Buffer.alloc(0) : html)
    }
    assert.equal((await fetch(srv.url + path, { method: 'POST' })).status, 405)
  }
})

test('only the page is public: the template and the removed multi-file paths return 404', async (t) => {
  const srv = await startGuideServer()
  t.after(() => srv.close())
  const privatePaths = [
    'template.html', 'chapters-zh/README.md', 'api/targets', 'api/prompts?lang=en', 'api/dispatch',
    'generated/data.js', 'generated/assets/router.jpg', 'generated/assets/logo.png',
    'generated/assets/..%2F..%2Ftemplate.html', '..%2Fmain.mjs',
  ]
  for (const path of privatePaths) {
    for (const method of ['GET', 'HEAD', 'POST']) assert.equal((await fetch(srv.url + path, { method })).status, 404, path)
  }
})

test('guide-server refuses requests addressed to another host', async (t) => {
  const srv = await startGuideServer()
  t.after(() => srv.close())
  const request = (path, host) => new Promise((resolve, reject) => {
    get({ host: '127.0.0.1', port: srv.port, path, agent: false, headers: { Host: host } }, (res) => {
      let body = ''
      res.on('data', (chunk) => { body += chunk })
      res.on('end', () => resolve({ status: res.statusCode, body }))
    }).on('error', reject)
  })

  assert.equal((await request('/', `127.0.0.1:${srv.port}`)).status, 200)
  const page = await request('/', `evil.example:${srv.port}`)
  assert.equal(page.status, 403)
  assert.equal(page.body, '')
  assert.equal((await request('/api/targets', `evil.example:${srv.port}`)).status, 403)
})
