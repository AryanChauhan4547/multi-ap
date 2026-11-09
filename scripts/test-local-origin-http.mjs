// Real authenticated local HTTP regression; no inference calls or user cookies.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { hash } from 'bcryptjs'
import { Pool } from 'pg'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl || new URL(databaseUrl).pathname !== '/omniai_development') throw new Error('Local development database required')
const pool = new Pool({ connectionString: databaseUrl })
const userId = randomUUID(), planId = randomUUID(), email = `origin-${userId}@example.invalid`, password = randomUUID()
try {
  await pool.query('INSERT INTO users(id,email,password_hash,email_verified,updated_at) VALUES($1,$2,$3,NOW(),NOW())', [userId, email, await hash(password, 12)])
  await pool.query('INSERT INTO subscription_plans(id,key,name,monthly_token_allowance,feature_entitlements,updated_at) VALUES($1,$2,$3,$4,$5::jsonb,NOW())', [planId, `origin-${userId}`, 'Local origin regression fixture', '100000', JSON.stringify({ features: ['chat'], modelIds: ['freellmapi:qwen3.5-397b'] })])
  await pool.query("INSERT INTO subscriptions(id,user_id,plan_id,status,current_period_ends_at,updated_at) VALUES($1,$2,$3,'ACTIVE',NOW()+INTERVAL '1 hour',NOW())", [randomUUID(), userId, planId])
  for (const base of ['http://localhost:3217', 'http://127.0.0.1:3217']) {
    const jar = new Map()
    async function request(path, options = {}) {
      const response = await fetch(base + path, { ...options, redirect: 'manual', headers: { origin: base, cookie: [...jar].map(([k,v]) => `${k}=${v}`).join('; '), ...options.headers } })
      for (const cookie of response.headers.getSetCookie()) { const pair = cookie.split(';')[0], at = pair.indexOf('='); jar.set(pair.slice(0,at), pair.slice(at+1)) }
      return response
    }
    const csrf = await (await request('/api/auth/csrf')).json()
    await request('/api/auth/callback/credentials', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ csrfToken: csrf.csrfToken, email, password, callbackUrl: base + '/workspace/chat' }) })
    const recommend = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'hi', profile: 'INTELLIGENCE', maxOutputTokens: 2048 }) }
    const good = await request('/api/models/recommend', recommend)
    assert.equal(good.status, 200, `${base}: ${await good.clone().text()}`)
    assert.ok((await good.json()).recommendation, 'Auto Mode must return a model recommendation')
    for (const origin of ['https://attacker.example', 'http://localhost:3218', 'null']) {
      const rejected = await request('/api/models/recommend', { ...recommend, headers: { ...recommend.headers, origin } })
      assert.equal(rejected.status, 403)
      assert.equal((await rejected.json()).error, 'Request origin rejected.')
    }
    for (const path of ['/api/chat', '/api/chat/pause']) {
      const validated = await request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
      assert.equal(validated.status, 400, `${path} must pass origin validation and reject the deliberately invalid payload`)
      const blocked = await request(path, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://attacker.example' }, body: '{}' })
      assert.equal(blocked.status, 403)
    }
    console.log(`PASS: ${base} authenticated Auto Mode, chat/pause origin acceptance, and foreign/wrong-port/null origin rejection`)
  }
} finally {
  await pool.query('DELETE FROM users WHERE id=$1', [userId])
  await pool.query('DELETE FROM subscription_plans WHERE id=$1', [planId])
  await pool.end()
}
