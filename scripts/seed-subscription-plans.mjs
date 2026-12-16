import { randomUUID } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { Pool } from 'pg'

function loadEnvIfNeeded() {
  if (process.env.DATABASE_URL && process.env.OWNER_EMAIL) return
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
  }
}

loadEnvIfNeeded()

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required.')

const FREE_MODEL_ALLOWLIST = new Set([
  'gemini:gemini-3.5-flash-lite',
  'gemini:gemini-3.1-flash-lite',
  'gemini:gemini-flash-lite-latest',
  'gemini:gemini-flash-latest',
  'gemini:gemma-4-26b-a4b-it',
  'groq:openai/gpt-oss-20b',
  'groq:openai/gpt-oss-safeguard-20b',
  'openrouter:liquid/lfm-3-1.7b:free',
  'openrouter:openrouter/free',
  'cohere:command-r7b-12-2024',
  'cohere:tiny-aya-global',
])

const PRO_MODEL_ALLOWLIST = new Set([
  ...FREE_MODEL_ALLOWLIST,
  // 1 Image Studio model on Pro
  'pollinations-image:sana',
  // Upgraded mid/pro chat models
  'gemini:gemini-3-flash-preview',
  'gemini:gemini-3.1-flash-lite-preview',
  'gemini:gemini-3.5-flash',
  'gemini:gemini-3.6-flash',
  'gemini:gemini-3.7-flash',
  'gemini:gemini-3.8-flash',
  'gemini:gemini-4-hydrogen',
  'groq:openai/gpt-oss-120b',
  'groq:qwen/qwen3.8-27b',
  'groq:allam-2-7b',
  'groq:meta-llama/llama-prompt-guard-2-22m',
  'groq:meta-llama/llama-prompt-guard-2-86m',
  'gemini:gemini-robotics-er-2-preview',
  'gemini:gemini-3.5-transcribe',
  'gemini:gemini-transcribe-1',
  'nvidia:moonshotai/kimi-k3.1-pro',
  'openrouter:nvidia/nemotron-3.5-lightning:free',
  'openrouter:meta/muse-ember-1.1:free',
  'openrouter:recursive/flint-v1.1:free',
  'openrouter:~recursive/flint-latest:free',
  'openrouter:google/gemma-4-31b-it:free',
  'nvidia:nvidia/nemotron-3.5-lightning-30b-a3b',
  'nvidia:qwen/qwen4-35b-a3b',
  'nvidia:minimaxai/minimax-m3.1-flash',
  'nvidia:poolside/laguna-xs-2.1',
  'nvidia:stepfun-ai/step-5-preview',
  'nvidia:thinkingmachines/inkling-2-mini',
  'nvidia:nvidia/riva-translate-4b-instruct-v2',
  'cohere:command-a-03-2025',
  'cohere:command-r-plus-08-2024',
  'cohere:command-r-08-2024',
  'cohere:c4ai-aya-expanse-32b',
  'cohere:command-a-translate-08-2025',
  'cohere:north-mini-code-1.0',
  'cohere:north-small-translate-1.0',
  'cohere:tiny-aya-earth',
  'cohere:tiny-aya-fire',
  'cohere:tiny-aya-water',
  'pollinations:openai/gpt-5.4-nano',
  'pollinations:openai/gpt-5.4-mini',
  'pollinations:deepseek/deepseek-v4.1-flash-1017',
  'pollinations:mistralai/mistral-large-4',
  'pollinations:meta/llama-4-maverick',
  'pollinations:meta/llama-3.3-70b-instruct',
  'pollinations:x-ai/grok-4.20',
  'pollinations:z-ai/glm-5.3-flash',
  'pollinations:nvidia/nemotron-3.5-lightning',
  'cloudflare:@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  'cloudflare:@cf/zai-org/glm-4.7-flash',
  'cloudflare:@cf/qwen/qwen3.8-27b',
  'cloudflare:@cf/google/gemma-4-26b-a4b-it',
  'cloudflare:@cf/openai/gpt-oss-120b',
  'ovhcloud:DeepSeek-V4.1-Flash-1017',
  'ovhcloud:Meta-Llama-3_3-70B-Instruct',
  'ovhcloud:Mistral-Small-3.2-24B-Instruct-2506',
])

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

  const freeModelIds = operationalModelIds.filter((k) => FREE_MODEL_ALLOWLIST.has(k))
  const proModelIds = operationalModelIds.filter((k) => PRO_MODEL_ALLOWLIST.has(k))
  const ultraModelIds = operationalModelIds

  const plans = [
    {
      key: 'free',
      name: 'Free',
      description: `${freeModelIds.length} verified starter chat models with daily quota caps and 150,000 tokens / month. No Image Studio or 18+ Video.`,
      currency: 'INR',
      monthlyPriceMinor: 0,
      yearlyPriceMinor: 0,
      monthlyTokenAllowance: '150000',
      features: ['chat'],
      modelIds: freeModelIds,
    },
    {
      key: 'pro',
      name: 'Pro',
      description: `Pro creators & builders: ${proModelIds.length} verified models (chat + NVIDIA SANA 1.6B image gen), Compare Models, Deep Research & Projects.`,
      currency: 'INR',
      monthlyPriceMinor: 240000, // ₹2,400 / mo
      yearlyPriceMinor: 2304000, // ₹23,040 / yr (₹1,920 / mo · 20% off)
      monthlyTokenAllowance: '1500000',
      features: ['chat', 'compare', 'research', 'image', 'workflows', 'coding', 'projects', 'knowledge'],
      modelIds: proModelIds,
    },
    {
      key: 'ultra',
      name: 'Ultra',
      description: `All ${ultraModelIds.length} live-verified models (chat + Image Studio engines), 4-model Compare Arena, Agents, Data Lab & full 18+ Video Search with 5,000,000 tokens / month.`,
      currency: 'INR',
      monthlyPriceMinor: 650000, // ₹6,500 / mo
      yearlyPriceMinor: 6240000, // ₹62,400 / yr (₹5,200 / mo · 20% off)
      monthlyTokenAllowance: '5000000',
      features: [
        'chat',
        'compare',
        'research',
        'image',
        'workflows',
        'coding',
        'projects',
        'knowledge',
        'data-lab',
        'agents',
        'adult-video',
      ],
      modelIds: ultraModelIds,
    },
  ]

  let ultraPlanId = ''
  for (const plan of plans) {
    const entitlements = JSON.stringify({
      features: plan.features,
      modelIds: plan.modelIds,
    })

    const res = await client.query(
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
         updated_at = NOW()
       RETURNING id`,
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
    if (plan.key === 'ultra') ultraPlanId = res.rows[0].id
  }

  // Remove Plus and duplicate Free-Trial from active plans
  await client.query(
    `UPDATE subscription_plans SET is_active = FALSE, updated_at = NOW() WHERE key IN ('plus', 'free-trial')`,
  )

  // Shift Owner account onto Active Ultra Subscription
  const ownerEmail = (process.env.OWNER_EMAIL || 'ask@gmail.com').trim()
  const ownerUserRes = await client.query(
    `SELECT id, email FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [ownerEmail],
  )
  let ownerStatus = 'not_found'
  if (ownerUserRes.rows[0] && ultraPlanId) {
    const ownerUserId = ownerUserRes.rows[0].id
    await client.query(
      `UPDATE users SET age_verified = TRUE, updated_at = NOW() WHERE id = $1`,
      [ownerUserId],
    )
    await client.query(
      `UPDATE subscriptions SET status = 'CANCELED', updated_at = NOW()
        WHERE user_id = $1 AND plan_id <> $2 AND status IN ('ACTIVE', 'TRIALING')`,
      [ownerUserId, ultraPlanId],
    )
    const existingUltraSub = await client.query(
      `SELECT id FROM subscriptions WHERE user_id = $1 AND plan_id = $2 ORDER BY created_at DESC LIMIT 1`,
      [ownerUserId, ultraPlanId],
    )
    if (existingUltraSub.rows[0]) {
      await client.query(
        `UPDATE subscriptions
            SET status = 'ACTIVE',
                billing_interval = 'MONTHLY',
                current_period_ends_at = NOW() + INTERVAL '365 days',
                cancel_at_period_end = FALSE,
                updated_at = NOW()
          WHERE id = $1`,
        [existingUltraSub.rows[0].id],
      )
    } else {
      await client.query(
        `INSERT INTO subscriptions
           (id, user_id, plan_id, status, billing_interval, current_period_ends_at, cancel_at_period_end, created_at, updated_at)
         VALUES ($1, $2, $3, 'ACTIVE', 'MONTHLY', NOW() + INTERVAL '365 days', FALSE, NOW(), NOW())`,
        [randomUUID(), ownerUserId, ultraPlanId],
      )
    }
    ownerStatus = `${ownerUserRes.rows[0].email} -> Ultra (ACTIVE)`
  }

  await client.query('COMMIT')
  console.log(
    `Upserted 3 tiered plans (Free: ${freeModelIds.length} models / 150K toks, Pro ₹2,400: ${proModelIds.length} models / 1.5M toks, Ultra ₹6,500: ${ultraModelIds.length} models / 5M toks). Deactivated plus & free-trial. Owner: ${ownerStatus}.`,
  )
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
  await pool.end()
}
