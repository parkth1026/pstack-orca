import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { HOST_CONFIG_SLOT, startGuideServer } from '../scripts/guide-server.mjs'

test('the served page carries the token in its host slot only, and the file on disk has none', async (t) => {
  const srv = await startGuideServer()
  t.after(() => srv.close())
  for (const path of ['', 'index.html']) {
    const res = await fetch(`${srv.url}${path}`)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), 'text/html; charset=utf-8')
    assert.equal(res.headers.get('cache-control'), 'no-store')
    const html = await res.text()
    assert.equal(html.split(srv.token).length, 2)
    assert.deepEqual(JSON.parse(/id="pstack-host-config">(.*?)<\/script>/.exec(html)[1]), { token: srv.token })
    assert.equal(html.replace(JSON.stringify({ token: srv.token }), 'null').includes(HOST_CONFIG_SLOT), true)
  }
  const head = await fetch(srv.url, { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(await head.text(), '')
  assert.equal((await fetch(srv.url, { method: 'POST' })).status, 405)
})

test('only the page is public: the template and the removed multi-file paths return 404', async (t) => {
  const srv = await startGuideServer()
  t.after(() => srv.close())
  for (const path of ['template.html', 'generated/data.js', 'generated/assets/router.jpg', 'generated/assets/logo.png', 'generated/assets/..%2F..%2Ftemplate.html', '..%2Fmain.mjs']) {
    assert.equal((await fetch(`${srv.url}${path}`)).status, 404, path)
  }
})

test('a page without exactly one host slot is refused instead of served without Orca access', async (t) => {
  const guideDir = mkdtempSync(join(tmpdir(), 'pstack-guide-slot-'))
  const srv = await startGuideServer({ guideDir })
  t.after(async () => {
    await srv.close()
    rmSync(guideDir, { recursive: true, force: true })
  })
  const page = (body) => writeFileSync(join(guideDir, 'index.html'), `<html><head></head><body>${body}</body></html>`)
  assert.equal((await fetch(srv.url)).status, 404)
  const filled = HOST_CONFIG_SLOT.replace('null', '{"token":"x"}')
  for (const body of ['', HOST_CONFIG_SLOT.repeat(2), filled, HOST_CONFIG_SLOT + filled]) {
    page(body)
    for (const method of ['GET', 'HEAD']) assert.equal((await fetch(srv.url, { method })).status, 500, body)
    const text = await (await fetch(srv.url)).text()
    assert.match(text, /exactly one host config slot/)
    assert.equal(text.includes(srv.token), false)
  }
  page(HOST_CONFIG_SLOT)
  assert.equal((await fetch(srv.url)).status, 200)
})

test('the API needs the token and a same-origin caller', async (t) => {
  const dispatches = []
  const srv = await startGuideServer({
    onTargets: async () => ({ ok: true, terminals: [{ id: 't1', title: 'Codex' }] }),
    onDispatch: async (input) => {
      dispatches.push(input)
      return { ok: true }
    },
  })
  t.after(() => srv.close())
  const token = { 'X-Pstack-Token': srv.token }
  const send = (headers) => fetch(`${srv.url}api/dispatch`, { method: 'POST', headers, body: JSON.stringify({ mode: 'copy', text: 'hi' }) })

  assert.equal((await fetch(`${srv.url}api/targets`)).status, 403)
  assert.equal((await send({})).status, 403)
  assert.equal((await send({ ...token, Origin: 'https://evil.example' })).status, 403)
  assert.deepEqual(dispatches, [])

  const targets = await fetch(`${srv.url}api/targets`, { headers: token })
  assert.equal(targets.headers.get('cache-control'), 'no-store')
  assert.equal((await targets.json()).terminals[0].id, 't1')
  assert.equal((await send(token)).status, 200)
  assert.equal((await send({ ...token, Origin: new URL(srv.url).origin })).status, 200)
  assert.deepEqual(dispatches, [{ mode: 'copy', text: 'hi' }, { mode: 'copy', text: 'hi' }])
})

test('guide-server refuses requests addressed to another host so DNS rebinding cannot read the token', async (t) => {
  const srv = await startGuideServer()
  t.after(() => srv.close())
  const request = (path, host) => new Promise((resolve, reject) => {
    get({ host: '127.0.0.1', port: srv.port, path, agent: false, headers: { Host: host, 'X-Pstack-Token': srv.token } }, (res) => {
      let body = ''
      res.on('data', (chunk) => { body += chunk })
      res.on('end', () => resolve({ status: res.statusCode, body }))
    }).on('error', reject)
  })

  assert.equal((await request('/', `127.0.0.1:${srv.port}`)).status, 200)
  const page = await request('/', `evil.example:${srv.port}`)
  assert.equal(page.status, 403)
  assert.equal(page.body.includes(srv.token), false)
  assert.equal((await request('/api/targets', `evil.example:${srv.port}`)).status, 403)
})
