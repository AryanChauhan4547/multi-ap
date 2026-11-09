import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'
import { compare, hash } from 'bcryptjs'
import { readdir } from 'node:fs/promises'

const url = process.env.TEST_DATABASE_URL
if (!url) throw new Error('Set TEST_DATABASE_URL to a fresh isolated omniai_integration database.')
const parsed = new URL(url)
if (parsed.pathname !== '/omniai_integration' || !parsed.searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) {
  throw new Error('Refusing to run outside the isolated local integration database.')
}
const pool = new Pool({ connectionString: url, max: 2 })
const root = fileURLToPath(new URL('../', import.meta.url))
const owner = 'integration-owner@example.invalid'
function bootstrap(email) {
  return spawnSync(process.execPath, ['scripts/bootstrap-owner.mjs'], {
    cwd: root, env: { ...process.env, DATABASE_URL: url, OWNER_EMAIL: email }, encoding: 'utf8', timeout: 15_000,
  })
}
try {
  assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name, 'omniai_integration')
  assert.equal(Number((await pool.query('SELECT count(*) AS count FROM users')).rows[0].count), 0, 'Use a fresh test database; existing data is never deleted.')
  const migrations = await pool.query('SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL')
  const expectedMigrations = (await readdir(new URL('../prisma/migrations/', import.meta.url), { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
  assert.deepEqual(migrations.rows.map((row) => row.migration_name).sort(), expectedMigrations)
  await pool.query('SELECT u.id, v.pending_password_hash, r.estimated_input_tokens, r.conversation_id, r.user_message_id FROM users u CROSS JOIN verification_tokens v CROSS JOIN usage_reservations r LIMIT 0')
  console.log('PASS: all repository migrations and readiness schema query')

  const passwordHash = await hash('integration-only-password', 12)
  await pool.query('INSERT INTO users (id,email,password_hash,updated_at) VALUES ($1,$2,$3,NOW())', ['integration-owner', owner, passwordHash])
  assert.notEqual(bootstrap(owner).status, 0)
  assert.equal((await pool.query('SELECT role FROM users WHERE id=$1', ['integration-owner'])).rows[0].role, 'USER')
  console.log('PASS: bootstrap rejects unverified identity')

  await pool.query('UPDATE users SET email_verified=NOW() WHERE id=$1', ['integration-owner'])
  assert.equal(bootstrap(owner).status, 0)
  const persisted = (await pool.query('SELECT role,billing_exempt,is_active,password_hash FROM users WHERE id=$1', ['integration-owner'])).rows[0]
  assert.equal(persisted.role, 'SUPER_ADMIN')
  assert.equal(persisted.billing_exempt, true)
  assert.equal(persisted.is_active, true)
  assert.equal(await compare('integration-only-password', persisted.password_hash), true)
  assert.equal(await compare('incorrect-password', persisted.password_hash), false)
  console.log('PASS: verified owner promotion, exemption, and persisted bcrypt credential')

  await pool.query('INSERT INTO users (id,email,email_verified,updated_at) VALUES ($1,$2,NOW(),NOW())', ['integration-other', 'integration-other@example.invalid'])
  assert.notEqual(bootstrap('integration-other@example.invalid').status, 0)
  assert.equal(Number((await pool.query("SELECT count(*) AS count FROM users WHERE role='SUPER_ADMIN'")).rows[0].count), 1)
  assert.equal((await pool.query("SELECT count(*) AS count FROM audit_logs WHERE action='OWNER_BOOTSTRAPPED'")).rows[0].count, '1')
  console.log('PASS: second owner refused and promotion audit persisted')

  await assert.rejects(pool.query('INSERT INTO users (id,email,updated_at) VALUES ($1,$2,NOW())', ['duplicate-owner', owner.toUpperCase()]), (error) => error.code === '23505')
  console.log('PASS: case-insensitive email uniqueness')
} finally {
  await pool.end()
}
