import { createInterface } from 'node:readline'
import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { encryptProviderCredential } from '../src/lib/providers/credential-crypto.ts'
import { FLAGSHIP_MODELS } from '../src/lib/flagship-models.ts'

const url = process.env.DATABASE_URL
const providerKey = process.env.CREDENTIAL_PROVIDER ?? 'deepseek'
if (!['deepseek', 'xai'].includes(providerKey)) throw new Error('Unsupported credential provider')
const selected = FLAGSHIP_MODELS.find((model) => model.key === providerKey)
if (!url || new URL(url).pathname !== '/omniai_development') throw new Error('Local development database required')
const input = createInterface({ input: process.stdin, terminal: false })
console.log('Waiting for credential on protected input; value will not be printed.')
const key = await new Promise((resolve) => input.once('line', (line) => { input.close(); resolve(line.trim()) }))
if (!key || key.length > 4096) throw new Error('Invalid credential input')
const endpoint = providerKey === 'deepseek' ? 'https://api.deepseek.com/models' : 'https://api.x.ai/v1/language-models'
const response = await fetch(endpoint, { headers: { authorization: `Bearer ${key}` }, redirect: 'error', signal: AbortSignal.timeout(15000) })
if (!response.ok) {
 const failure = await response.json().catch(() => ({}))
 // Classify privately: upstream text can contain the supplied secret and must not be printed.
 const description = JSON.stringify(failure)
 const category = /(?:incorrect|invalid|malformed|not valid).{0,40}(?:api.?key|token)|(?:api.?key).{0,40}(?:incorrect|invalid|malformed|not valid)/i.test(description) ? 'invalid_api_key' : 'provider_request_rejected'
 console.log(`${providerKey} credential check HTTP ${response.status}; category=${category}; existing stored credential unchanged.`)
 process.exit(1)
}
const catalogue = await response.json()
if (!(catalogue.data ?? catalogue.models)?.some((model) => model.id === selected.modelId)) throw new Error('Selected model was not returned by the provider')
const encrypted = encryptProviderCredential(key, process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY)
const pool = new Pool({ connectionString: url })
const client = await pool.connect()
try {
 await client.query('BEGIN')
 const provider = await client.query("UPDATE providers SET encrypted_credential=$1,status='CONFIGURED_UNVERIFIED',last_verified_at=NULL,updated_at=NOW() WHERE key=$2 RETURNING id", [encrypted,providerKey])
 if (provider.rowCount !== 1) throw new Error('Expected existing provider')
 await client.query("UPDATE ai_models SET status='CONFIGURED_UNVERIFIED',last_verified_at=NULL WHERE provider_id=$1 AND provider_model_id=$2", [provider.rows[0].id,selected.modelId])
 await client.query("INSERT INTO audit_logs(id,actor_id,action,target_type,target_id,metadata,created_at) SELECT $1,id,'PROVIDER_CREDENTIAL_UPDATED','provider',$2,'{}'::jsonb,NOW() FROM users WHERE email=$3 AND role='SUPER_ADMIN'", [randomUUID(),provider.rows[0].id,process.env.OWNER_EMAIL])
 await client.query('COMMIT')
 console.log(`${providerKey} catalogue authentication passed; credential saved encrypted and prior verification invalidated.`)
} catch(error) { await client.query('ROLLBACK'); throw error }
finally { client.release(); await pool.end() }
