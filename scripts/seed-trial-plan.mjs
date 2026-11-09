import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'

const databaseUrl = process.env.DATABASE_URL
const trialDays = Number(process.env.TRIAL_DURATION_DAYS)
const allowance = process.env.TRIAL_TOKEN_ALLOWANCE
const modelKeys = (process.env.TRIAL_MODEL_IDS ?? '').split(',').map((value) => value.trim()).filter(Boolean)

if (!databaseUrl) throw new Error('DATABASE_URL is required.')
if (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 90) {
  throw new Error('Set TRIAL_DURATION_DAYS to an integer from 1 through 90.')
}
if (!allowance || !/^\d+$/.test(allowance) || BigInt(allowance) < 1n) {
  throw new Error('Set TRIAL_TOKEN_ALLOWANCE to a positive integer.')
}
if (modelKeys.length === 0) throw new Error('Set TRIAL_MODEL_IDS to configured provider:model identifiers.')

const pool = new Pool({ connectionString: databaseUrl, max: 1 })
const client = await pool.connect()

try {
  await client.query('BEGIN')
  const available = await client.query(
    `SELECT p.key || ':' || m.provider_model_id AS model_key
       FROM ai_models m JOIN providers p ON p.id = m.provider_id
      WHERE p.status = 'OPERATIONAL' AND m.status = 'OPERATIONAL'
        AND p.key || ':' || m.provider_model_id = ANY($1::text[])
      FOR SHARE OF p, m`,
    [modelKeys],
  )
  const enabled = new Set(available.rows.map((row) => row.model_key))
  const missing = modelKeys.filter((key) => !enabled.has(key))
  if (missing.length) throw new Error(`Trial model IDs must be operational in the registry: ${missing.join(', ')}`)

  const entitlements = JSON.stringify({ features: ['chat'], modelIds: modelKeys })
  await client.query(
    `INSERT INTO subscription_plans
       (id, key, name, description, currency, trial_days, monthly_token_allowance, feature_entitlements, is_active, created_at, updated_at)
     VALUES ($1, 'free-trial', 'Free Trial', 'Limited trial access configured by the owner.', 'INR', $2, $3, $4::jsonb, TRUE, NOW(), NOW())
     ON CONFLICT (key) DO UPDATE SET
       trial_days = EXCLUDED.trial_days,
       monthly_token_allowance = EXCLUDED.monthly_token_allowance,
       feature_entitlements = EXCLUDED.feature_entitlements,
       is_active = TRUE,
       updated_at = NOW()`,
    [randomUUID(), trialDays, allowance, entitlements],
  )
  await client.query('COMMIT')
  console.log(`Configured free trial: ${trialDays} days, allowance ${allowance}, ${modelKeys.length} operational model(s).`)
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
  await pool.end()
}
