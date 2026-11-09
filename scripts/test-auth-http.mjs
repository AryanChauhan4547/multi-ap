import assert from 'node:assert/strict'
import { Pool } from 'pg'

const url = process.env.TEST_DATABASE_URL
const base = 'http://127.0.0.1:3218'
if (!url || !new URL(url).searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.') || new URL(url).pathname !== '/omniai_integration') throw new Error('Isolated TEST_DATABASE_URL required.')
const pool = new Pool({ connectionString: url, max: 1 })
function browser() {
  const cookies = new Map()
  return async (path, options = {}) => {
    const response = await fetch(base + path, {
      ...options, redirect: 'manual', headers: { origin: base, cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join('; '), ...options.headers },
    })
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0]
      const at = pair.indexOf('=')
      cookies.set(pair.slice(0, at), pair.slice(at + 1))
    }
    return response
  }
}
async function login(client, password) {
  const csrf = await (await client('/api/auth/csrf')).json()
  return client('/api/auth/callback/credentials', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ csrfToken: csrf.csrfToken, email: 'integration-owner@example.invalid', password, callbackUrl: `${base}/workspace` }),
  })
}
try {
  assert.equal((await fetch(`${base}/api/health`)).status, 200)
  const invalid = browser()
  await login(invalid, 'incorrect-password')
  assert.ok(!(await (await invalid('/api/auth/session')).json())?.user)
  console.log('PASS: real HTTP login rejects incorrect password')
  const client = browser()
  await login(client, 'integration-only-password')
  assert.equal((await (await client('/api/auth/session')).json()).user.id, 'integration-owner')
  assert.equal((await client('/admin')).status, 200)
  assert.equal((await client('/workspace')).status, 200)
  console.log('PASS: real HTTP login, session refresh, owner admin/workspace access')
  const csrf = await (await client('/api/auth/csrf')).json()
  await client('/api/auth/signout', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ csrfToken: csrf.csrfToken }) })
  assert.ok(!(await (await client('/api/auth/session')).json())?.user)
  console.log('PASS: logout clears the authenticated session')
  await login(client, 'integration-only-password')
  assert.equal((await (await client('/api/auth/session')).json()).user.id, 'integration-owner')
  await pool.query('UPDATE users SET session_version=session_version+1 WHERE id=$1', ['integration-owner'])
  assert.ok(!(await (await client('/api/auth/session')).json())?.user)
  assert.equal((await client('/admin')).status, 307)
  console.log('PASS: persisted session revocation removes protected access')
} finally { await pool.end() }
