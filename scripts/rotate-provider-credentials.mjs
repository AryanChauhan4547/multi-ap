import { Pool } from 'pg'
import { decryptProviderCredential, encryptProviderCredential } from '../src/lib/providers/credential-crypto.ts'

const databaseUrl = process.env.DATABASE_URL
const oldKey = process.env.OLD_PROVIDER_CREDENTIAL_ENCRYPTION_KEY
const newKey = process.env.NEW_PROVIDER_CREDENTIAL_ENCRYPTION_KEY

if (!databaseUrl) throw new Error('DATABASE_URL is required.')
if (!oldKey || !newKey) throw new Error('Set OLD_PROVIDER_CREDENTIAL_ENCRYPTION_KEY and NEW_PROVIDER_CREDENTIAL_ENCRYPTION_KEY.')
if (oldKey === newKey) throw new Error('The new provider credential encryption key must differ from the old key.')

const pool = new Pool({ connectionString: databaseUrl, max: 1 })
const client = await pool.connect()

try {
  await client.query('BEGIN')
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended('omniai-provider-credential-key-rotation', 0))")
  const { rows } = await client.query('SELECT id, encrypted_credential FROM providers WHERE encrypted_credential IS NOT NULL ORDER BY id FOR UPDATE')

  // Decrypt and validate the entire set before changing any row.
  const rotated = rows.map(({ id, encrypted_credential }) => {
    const plaintext = decryptProviderCredential(encrypted_credential, oldKey)
    return { id, encrypted: encryptProviderCredential(plaintext, newKey) }
  })
  for (const { id, encrypted } of rotated) {
    await client.query('UPDATE providers SET encrypted_credential = $1, updated_at = NOW() WHERE id = $2', [encrypted, id])
  }
  await client.query('COMMIT')
  console.log(`Re-encrypted ${rotated.length} stored provider credential(s). No credential values were logged.`)
} catch (error) {
  await client.query('ROLLBACK')
  if (error instanceof Error && error.message.startsWith('PROVIDER_CREDENTIAL_')) {
    throw new Error('Rotation aborted: an existing credential could not be decrypted with the supplied old key. No rows were changed.')
  }
  throw error
} finally {
  client.release()
  await pool.end()
}
