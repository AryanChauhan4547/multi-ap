import assert from 'node:assert/strict'
import { Pool } from 'pg'

const url = process.env.TEST_DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_integration' || !new URL(url).searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Isolated TEST_DATABASE_URL required.')
const pool = new Pool({ connectionString: url, max: 1 })
const client = await pool.connect()
try {
  await client.query('BEGIN')
  for (const [sql, parameters, code] of [
    ['INSERT INTO guest_sessions (id,token_hash,ip_hash,expires_at) VALUES ($1,$2,$3,NOW())', ['invalid-hash', 'raw-token', 'raw-ip'], '23514'],
    ['INSERT INTO guest_sessions (id,token_hash,ip_hash,expires_at,request_count) VALUES ($1,$2,$3,NOW(),-1)', ['negative-count', 'a'.repeat(64), 'b'.repeat(64)], '23514'],
    ['INSERT INTO guest_policies (id,settings,updated_at) VALUES ($1,$2,NOW())', ['other-policy', '{}'], '23514'],
  ]) {
    await client.query('SAVEPOINT invalid_input')
    await assert.rejects(client.query(sql, parameters), (error) => error.code === code)
    await client.query('ROLLBACK TO SAVEPOINT invalid_input')
  }
  await client.query('INSERT INTO guest_sessions (id,token_hash,ip_hash,expires_at) VALUES ($1,$2,$3,NOW()+INTERVAL \'1 hour\')', ['fixture-session', 'a'.repeat(64), 'b'.repeat(64)])
  const row = (await client.query('SELECT blocked, request_count FROM guest_sessions WHERE id=$1', ['fixture-session'])).rows[0]
  assert.equal(row.blocked, false)
  assert.equal(row.request_count, 0)
  console.log('PASS: real PostgreSQL guest hash, nonnegative-count, singleton constraints and session defaults')
} finally {
  await client.query('ROLLBACK')
  client.release()
  await pool.end()
}
