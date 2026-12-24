import assert from 'node:assert/strict'
import { get } from 'node:http'
import test from 'node:test'
import { startGuideServer } from '../scripts/guide-server.mjs'

test('guide-server serves index with injected token, serves allowlisted assets, and rejects unauthenticated API calls', async (t) => {
  const dispatches = []
  const srv = await startGuideServer({
    onTargets: async () => ({ ok: true, workspace: { displayName: 'demo' }, terminals: [{ id: 't1', title: 'Codex' }], chats: [], agents: [] }),
    onPrompts: async (input) => ({ ok: true, action: input.action, items: [] }),
    onDispatch: async (input) => {
      dispatches.push(input)
      return { ok: true, mode: input.mode, detail: 'ok' }
    },
  })
  t.after(() => srv.close())

  const htmlRes = await fetch(srv.url)
  assert.equal(htmlRes.status, 200)
  const html = await htmlRes.text()
  assert.ok(html.includes(srv.token))
  assert.ok(html.includes('pstack Visual Guide'))

  const dataRes = await fetch(`${srv.url}generated/data.js`)
  assert.equal(dataRes.status, 200)
  assert.ok((await dataRes.text()).includes('PSTACK_GUIDE_DATA'))

  const imgRes = await fetch(`${srv.url}generated/assets/router.jpg`)
  assert.equal(imgRes.status, 200)
  assert.equal(imgRes.headers.get('content-type'), 'image/jpeg')

  const traversal = await fetch(`${srv.url}generated/assets/..%2F..%2Fpackage.json`)
  assert.equal(traversal.status, 400)

  const forbidden = await fetch(`${srv.url}api/targets`)
  assert.equal(forbidden.status, 403)

  const badOrigin = await fetch(`${srv.url}api/dispatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Pstack-Token': srv.token, Origin: 'https://evil.example' },
    body: JSON.stringify({ mode: 'copy', text: 'hi' }),
  })
  assert.equal(badOrigin.status, 403)
  assert.equal(dispatches.length, 0)

  const targetsRes = await fetch(`${srv.url}api/targets`, {
    headers: { 'X-Pstack-Token': srv.token },
  })
  assert.equal(targetsRes.status, 200)
  assert.equal((await targetsRes.json()).terminals[0].id, 't1')

  const sendRes = await fetch(`${srv.url}api/dispatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Pstack-Token': srv.token },
    body: JSON.stringify({ mode: 'fill-terminal', targetId: 't1', text: '/poteto-mode fix bug' }),
  })
  assert.equal(sendRes.status, 200)
  assert.equal(dispatches[0].text, '/poteto-mode fix bug')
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
