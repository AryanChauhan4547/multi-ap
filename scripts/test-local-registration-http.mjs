import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readdir, readFile, unlink } from 'node:fs/promises'
import { Pool } from 'pg'

const base = 'http://127.0.0.1:3217'
const url = process.env.TEST_DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_development' || !new URL(url).searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Local development TEST_DATABASE_URL required.')
const pool = new Pool({ connectionString: url })
const email = `registration-${randomBytes(8).toString('hex')}@example.invalid`
const password = randomBytes(24).toString('hex')
const jar = new Map()
let mailFile
async function request(path, options = {}) {
  const response = await fetch(base + path, { ...options, redirect: 'manual', headers: { origin: base, cookie: [...jar].map(([key, value]) => `${key}=${value}`).join('; '), ...options.headers } })
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0]
    const index = pair.indexOf('=')
    jar.set(pair.slice(0, index), pair.slice(index + 1))
  }
  return response
}
const post = (path, body) => request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
try {
  const page = await (await request('/auth/register')).text()
  assert.match(page, /Create an account/)
  assert.doesNotMatch(page, /Registration unavailable/)
  assert.equal((await post('/api/auth/register', { name: 'Local HTTP fixture', email, password })).status, 200)
  let message
  for (let attempt = 0; attempt < 30 && !message; attempt++) {
    for (const name of await readdir('.local/mail').catch(() => [])) {
      if (!name.endsWith('.json')) continue
      const value = JSON.parse(await readFile(`.local/mail/${name}`, 'utf8'))
      if (value.email === email) { message = value; mailFile = `.local/mail/${name}`; break }
    }
    if (!message) await new Promise((resolve) => setTimeout(resolve, 200))
  }
  assert.ok(message, 'Verification must actually reach the local inbox.')
  const link = new URL(message.text.match(/http:\/\/[^\s]+/)[0])
  const body = { email, token: link.searchParams.get('token') }
  assert.equal((await post('/api/auth/verify-email', body)).status, 200)
  assert.equal((await post('/api/auth/verify-email', body)).status, 400)
  const csrf = await (await request('/api/auth/csrf')).json()
  await request('/api/auth/callback/credentials', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ csrfToken: csrf.csrfToken, email, password, callbackUrl: `${base}/workspace` }) })
  const session = await (await request('/api/auth/session')).json()
  assert.equal(session.user.email, email)
  const workspace = await request('/workspace')
  assert.equal(workspace.status, 200)
  assert.match(await workspace.text(), /Your workspace is ready/)
  const chatPage = await request('/workspace/chat')
  assert.equal(chatPage.status, 200)
  const chatHtml = await chatPage.text()
  assert.match(chatHtml, /Write a draft/)
  assert.doesNotMatch(chatHtml.match(/<textarea[^>]*>/)?.[0] ?? '', /disabled/)
  assert.equal((await post('/api/chat', { prompt: 'Must not generate without access' })).status, 402)
  assert.equal((await request('/billing')).status, 200)
  assert.equal((await request('/admin')).status, 307)
  console.log('PASS: local HTTP signup, delivered verification, one-time token, credentials login, workspace access notice, and owner isolation')
} finally {
  await pool.query('DELETE FROM verification_tokens WHERE identifier=$1', [email])
  await pool.query('DELETE FROM users WHERE email=$1', [email])
  if (mailFile) await unlink(mailFile)
  await pool.end()
}
