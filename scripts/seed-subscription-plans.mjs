import { randomUUID } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { Pool } from 'pg'

function loadEnvIfNeeded() {
  if (process.env.DATABASE_URL) return
  for (const file of ['.env.local', '.env']) {
    const fullPath = resolve(process.cwd(), file)
    if (!existsSync(fullPath)) continue
    const lines = readFileSync(fullPath, 'utf8').split(/\r?\n/)
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eq = trimmed.indexOf('=')
      if (eq === -1) continue
      const key = trimmed.slice(0, eq).trim()
      let val = trimmed.slice(eq + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      if (!(key in process.env)) process.env[key] = val
    }
    if (process.env.DATABASE_URL) return
  }
}

loadEnvIfNeeded()

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required.')

const pool = new Pool({ connectionString: databaseUrl, max: 1 })
const client = await pool.connect()

try {
  await client.query('BEGIN')

  const available = await client.query(
    `SELECT p.key || ':' || m.provider_model_id AS model_key
       FROM ai_models m
       JOIN providers p ON p.id = m.provider_id
      WHERE p.status = 'OPERATIONAL' AND m.status = 'OPERATIONAL'
      ORDER BY p.key ASC, m.provider_model_id ASC`,
  )
  const operationalModelIds = available.rows.map((row) => row.model_key)

  const plans = [
    {
      key: 'free',
      name: 'Free',
      description: 'Core Chat, Auto model selection, Deep Research & Image Search with 1,000,000 monthly tokens.',
      currency: 'INR',
      monthlyPriceMinor: 0,
      yearlyPriceMinor: 0,
      monthlyTokenAllowance: '1000000',
      features: ['chat', 'image'],
      modelIds: operationalModelIds,
    },
    {
      key: 'plus',
      name: 'Plus',
      description: '2x higher usage: Chat, Compare Models, Deep Research, Image Studio & Workflows.',
      currency: 'INR',
      monthlyPriceMinor: 39900, // ₹399 / mo
      yearlyPriceMinor: 383000, // ~₹319 / mo billed yearly (20% off)
      monthlyTokenAllowance: '10000000',
      features: ['chat', 'compare', 'research', 'image', 'workflows'],
      modelIds: operationalModelIds,
    },
    {
      key: 'pro',
      name: 'Pro',
      description: '4x higher usage: Priority inference, Coding IDE, Projects, Knowledge Base & Media Studio.',
      currency: 'INR',
      monthlyPriceMinor: 195000, // ₹1,950 / mo
      yearlyPriceMinor: 1872000, // ~₹1,560 / mo billed yearly (20% off)
      monthlyTokenAllowance: '35000000',
      features: ['chat', 'compare', 'research', 'image', 'workflows', 'coding', 'projects', 'knowledge'],
      modelIds: operationalModelIds,
    },
    {
      key: 'ultra',
      name: 'Ultra',
      description: 'Highest usage limits: Maximum reasoning effort, Data Lab, Agents & all flagship/local models.',
      currency: 'INR',
      monthlyPriceMinor: 650000, // ₹6,500 / mo
      yearlyPriceMinor: 6240000, // ~₹5,200 / mo billed yearly (20% off)
      monthlyTokenAllowance: '150000000',
      features: ['chat', 'compare', 'research', 'image', 'workflows', 'coding', 'projects', 'knowledge', 'data-lab', 'agents'],
      modelIds: operationalModelIds,
    },
  ]

  for (const plan of plans) {
    const entitlements = JSON.stringify({
      features: plan.features,
      modelIds: plan.modelIds,
    })

    await client.query(
      `INSERT INTO subscription_plans
         (id, key, name, description, currency, monthly_price_minor, yearly_price_minor, trial_days, monthly_token_allowance, feature_entitlements, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8, $9::jsonb, TRUE, NOW(), NOW())
       ON CONFLICT (key) DO UPDATE SET
         name = EXCLUDED.name,
         description = EXCLUDED.description,
         currency = EXCLUDED.currency,
         monthly_price_minor = EXCLUDED.monthly_price_minor,
         yearly_price_minor = EXCLUDED.yearly_price_minor,
         trial_days = 0,
         monthly_token_allowance = EXCLUDED.monthly_token_allowance,
         feature_entitlements = EXCLUDED.feature_entitlements,
         is_active = TRUE,
         updated_at = NOW()`,
      [
        randomUUID(),
        plan.key,
        plan.name,
        plan.description,
        plan.currency,
        plan.monthlyPriceMinor,
        plan.yearlyPriceMinor,
        plan.monthlyTokenAllowance,
        entitlements,
      ],
    )
  }

  // Archive duplicate free-trial plan so only one Free plan is active
  await client.query(
    `UPDATE subscription_plans SET is_active = FALSE, updated_at = NOW() WHERE key = 'free-trial'`
  )

  await client.query('COMMIT')
  console.log(`Upserted ${plans.length} subscription plans (free, plus, pro, ultra) with ${operationalModelIds.length} operational model(s).`)
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
  await pool.end()
}
