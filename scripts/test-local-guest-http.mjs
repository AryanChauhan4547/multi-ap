// Live anonymous model generation on the local app, then actual Auth.js conversion.
// Uses a private fixture cookie jar, not browser cookies; the real request consumes anonymous allowance.
import assert from 'node:assert/strict'
import http from 'node:http'
import { Readable } from 'node:stream'
import { randomUUID } from 'node:crypto'
import { hash } from 'bcryptjs'
import { Pool } from 'pg'
const url = new URL(process.env.DATABASE_URL || 'http://invalid')
if (url.pathname !== '/omniai_development' || !url.searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Local development database required')
const pool = new Pool({ connectionString: url.toString() }), jar = new Map(), accounts = []
const base = 'http://localhost:3217'
async function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port: options.backend ? 3216 : 3217, localAddress: '127.0.0.1', path, method: options.method ?? 'GET', headers: { host: options.backend ? 'localhost:3216' : 'localhost:3217', origin: base, cookie: [...jar].map(([key, value]) => `${key}=${value}`).join('; '), ...options.headers }, timeout: 260000 }, (res) => {
      const headers = new Headers()
      for (const [key, value] of Object.entries(res.headers)) { if (Array.isArray(value)) value.forEach((item) => headers.append(key, item)); else if (value !== undefined) headers.set(key, value) }
      for (const cookie of res.headers['set-cookie'] ?? []) { const pair = cookie.split(';')[0], at = pair.indexOf('='); jar.set(pair.slice(0, at), pair.slice(at + 1)) }
      resolve(new Response(Readable.toWeb(res), { status: res.statusCode, headers }))
    })
    req.on('error', reject); req.on('timeout', () => req.destroy(new Error('LOCAL_HTTP_TIMEOUT')))
    req.end(options.body)
  })
}
async function login(account) {
  const csrf = await (await request('/api/auth/csrf')).json()
  await request('/api/auth/callback/credentials', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ csrfToken: csrf.csrfToken, email: account.email, password: account.password, callbackUrl: base + '/guest' }).toString() })
}
try {
  const page = await request('/guest'); assert.equal(page.status, 200); assert.match(await page.text(), /Try without login/)
  assert.equal((await request('/api/guest/models')).status, 401)
  const session = await request('/api/guest/session', { method: 'POST' })
  assert.equal(session.status, 200, await session.clone().text())
  const flags = session.headers.get('set-cookie')
  assert.match(flags, /__Host-omniai-guest=/); assert.match(flags, /HttpOnly/i); assert.match(flags, /Secure/i); assert.match(flags, /SameSite=strict/i); assert.doesNotMatch(flags, /Domain=/i)
  assert.equal((await session.json()).generationAvailable, true)
  const cookie = jar.get('__Host-omniai-guest')
  assert.equal((await request('/api/guest/session', { method: 'POST' })).status, 200)
  assert.equal(jar.get('__Host-omniai-guest'), cookie, 'Existing session must be reused')
  const modelsResponse = await request('/api/guest/models'), models = (await modelsResponse.json()).models
  assert.equal(models.length, 1)
  const before = await (await request('/api/guest/history')).json()
  const spoofed = await request('/api/guest/history', { headers: { 'x-real-ip': '203.0.113.99', 'x-forwarded-for': '203.0.113.99', 'x-omniai-client-ip': '203.0.113.99', 'x-omniai-proxy-signature': 'fake' } })
  assert.equal(spoofed.status, 200, 'Ingress must replace spoofed network headers with the real peer')
  assert.equal((await request('/api/guest/history', { backend: true, headers: { 'x-real-ip': '127.0.0.2', 'x-forwarded-for': '127.0.0.2' } })).status, 503, 'Direct backend headers cannot authenticate a network identity')
  assert.equal((await request('/api/guest/chat', { method: 'POST', headers: { origin: 'https://attacker.invalid', 'content-type': 'application/json' }, body: '{}' })).status, 403)
  assert.equal((await request('/api/guest/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ modelId: models[0].id, requestId: randomUUID(), prompt: 'fixture', maxOutputTokens: 99999 }) })).status, 400)
  console.log('PASS: real guest issuance/reuse, secure cookie flags, model/history reads, spoof replacement and direct-backend denial')
  const generated = await request('/api/guest/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ modelId: models[0].id, requestId: randomUUID(), prompt: 'Reply with exactly: OmniAI guest verification succeeded.' }) })
  assert.equal(generated.status, 200, await generated.clone().text())
  const text = await generated.text(), frames = text.split('\n\n').filter((part) => part.startsWith('data: ')).map((part) => JSON.parse(part.slice(6)))
  assert.ok(frames.some((frame) => frame.type === 'done'), text); assert.ok(!frames.some((frame) => frame.type === 'error'), text)
  const output = frames.filter((frame) => frame.type === 'delta').map((frame) => frame.text).join('')
  assert.ok(output.trim(), 'Real model output is required')
  const history = await (await request('/api/guest/history')).json()
  assert.equal(history.remainingRequests, before.remainingRequests - 1)
  const turn = history.messages.at(-1); assert.equal(turn.responseText, output); assert.equal(turn.success, true)
  assert.equal((await request('/api/guest/convert', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401)
  for (let index = 0; index < 2; index++) {
    const account = { id: randomUUID(), email: `${randomUUID()}@example.invalid`, password: randomUUID() }; accounts.push(account)
    await pool.query('INSERT INTO users(id,email,password_hash,email_verified,updated_at) VALUES($1,$2,$3,NOW(),NOW())', [account.id, account.email, await hash(account.password, 12)])
  }
  await login(accounts[0])
  const imported = await request('/api/guest/convert', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  assert.equal(imported.status, 200, await imported.clone().text())
  const importedBody = await imported.json(); assert.ok(importedBody.conversationIds.length)
  const id = importedBody.conversationIds.at(-1)
  const saved = await request(`/api/conversations?id=${id}`); assert.equal(saved.status, 200)
  assert.ok((await saved.json()).conversation.messages.some((message) => message.role === 'ASSISTANT' && message.content === output))
  const replay = await request('/api/guest/convert', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); assert.equal(replay.status, 200); assert.equal((await replay.json()).alreadyImported, true)
  assert.equal((await request('/api/guest/history')).status, 401)
  await login(accounts[1])
  assert.equal((await request('/api/guest/convert', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 401)
  assert.equal((await request(`/api/conversations?id=${id}`)).status, 404)
  console.log('PASS: real anonymous Qwen response persisted, server allowance decremented, Auth.js conversion/replay and cross-account rejection; anonymous accounting retained')
} finally {
  // Remove only synthetic verified accounts and their imported fixture conversations.
  // Retain the real anonymous request/cost ledger; scheduled expiry clears its text.
  await pool.query("DELETE FROM audit_logs WHERE actor_id = ANY($1::text[]) AND action='GUEST_HISTORY_IMPORTED'", [accounts.map((account) => account.id)])
  await pool.query('DELETE FROM users WHERE id = ANY($1::text[])', [accounts.map((account) => account.id)])
  await pool.end()
}
