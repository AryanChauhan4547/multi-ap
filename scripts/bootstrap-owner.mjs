import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'

const databaseUrl = process.env.DATABASE_URL
const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase()

if (!databaseUrl) throw new Error('DATABASE_URL is required.')
if (!ownerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
  throw new Error('Set OWNER_EMAIL to the verified owner account address.')
}

const pool = new Pool({ connectionString: databaseUrl, max: 1 })
const client = await pool.connect()

try {
  await client.query('BEGIN')

  // Serialize bootstrap attempts even when they target different account rows.
  // Row locks alone cannot protect the "no other Super Admin exists" predicate.
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended('omniai-owner-bootstrap', 0))")

  const ownerResult = await client.query(
    'SELECT id, email, email_verified, role FROM users WHERE lower(email) = $1 FOR UPDATE',
    [ownerEmail],
  )
  const owner = ownerResult.rows[0]
  if (!owner) throw new Error('No account exists for OWNER_EMAIL. Sign in with the verified OAuth/email flow first.')
  if (!owner.email_verified) throw new Error('The OWNER_EMAIL account is not verified; owner promotion was refused.')

  const otherOwner = await client.query(
    'SELECT id FROM users WHERE role = \'SUPER_ADMIN\' AND id <> $1 LIMIT 1 FOR UPDATE',
    [owner.id],
  )
  if (otherOwner.rowCount) throw new Error('A different Super Admin already exists. Refusing to replace the configured owner.')

  await client.query(
    'UPDATE users SET role = \'SUPER_ADMIN\', billing_exempt = TRUE, is_active = TRUE, updated_at = NOW() WHERE id = $1',
    [owner.id],
  )
  await client.query(
    'INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6::jsonb, NOW())',
    [randomUUID(), owner.id, 'OWNER_BOOTSTRAPPED', 'user', owner.id, JSON.stringify({ configuredOwnerEmail: ownerEmail })],
  )

  await client.query('COMMIT')
  console.log(`Owner account bootstrapped: ${ownerEmail}`)
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
  await pool.end()
}
