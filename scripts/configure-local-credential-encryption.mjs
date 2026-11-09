import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile, appendFile, chmod } from 'node:fs/promises'
import { Pool } from 'pg'
import { encryptProviderCredential, decryptProviderCredential } from '../src/lib/providers/credential-crypto.ts'

const url = process.env.DATABASE_URL
if (!url || new URL(url).pathname !== '/omniai_development' || !new URL(url).searchParams.get('host')?.startsWith('/private/tmp/omniai-pg-test.')) throw new Error('Local development database required.')
const pool = new Pool({ connectionString: url, max: 1 })
const client = await pool.connect()
try {
 const configuration = await readFile('.env.local', 'utf8')
 let key = process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY
 if (!key) {
  if (/^\s*(?:export\s+)?PROVIDER_CREDENTIAL_ENCRYPTION_KEY\s*=/m.test(configuration)) throw new Error('An encryption-key entry exists; refusing to overwrite it.')
  const existing = await client.query('SELECT count(*) FROM providers WHERE encrypted_credential IS NOT NULL')
  if (Number(existing.rows[0].count) !== 0) throw new Error('Stored encrypted credentials exist; restore the original encryption key before continuing.')
  key = randomBytes(32).toString('base64')
  await chmod('.env.local', 0o600)
  await appendFile('.env.local', `\nPROVIDER_CREDENTIAL_ENCRYPTION_KEY=${key}\n`, { mode: 0o600 })
  console.log('Generated and saved private local encryption key; value withheld.')
 }
 const plaintext = `fixture-${randomUUID()}`
 const encrypted = encryptProviderCredential(plaintext, key)
 await client.query('BEGIN')
 try {
  const id = randomUUID()
  await client.query('INSERT INTO providers (id,key,name,encrypted_credential,updated_at) VALUES ($1,$2,$3,$4,NOW())', [id,`fixture-${id}`,'Encryption fixture',encrypted])
  const row = (await client.query('SELECT encrypted_credential FROM providers WHERE id=$1',[id])).rows[0]
  assert.notEqual(row.encrypted_credential, plaintext)
  assert.equal(decryptProviderCredential(row.encrypted_credential, key), plaintext)
 } finally { await client.query('ROLLBACK') }
 console.log('PASS: encrypted credential PostgreSQL round-trip; fixture rolled back; no real provider key stored.')
} finally { client.release(); await pool.end() }
