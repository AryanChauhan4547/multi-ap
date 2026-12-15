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

  // 1. Strip any "· Free" or "(Free)" suffix from every existing AI model display name
  const existingModels = await client.query(`SELECT id, display_name FROM ai_models`)
  let renamedCount = 0
  for (const row of existingModels.rows) {
    const cleaned = String(row.display_name || '')
      .replace(/\s*\(free\)/gi, '')
      .replace(/\s*·\s*free\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
    if (cleaned && cleaned !== row.display_name) {
      await client.query(
        `UPDATE ai_models SET display_name = $1 WHERE id = $2`,
        [cleaned, row.id],
      )
      renamedCount += 1
    }
  }

  // 2. Upsert Black Forest Labs (ZeroGPU) image provider
  const bflRes = await client.query(
    `INSERT INTO providers (id, key, name, status, cost_currency, created_at, updated_at)
     VALUES ($1, 'hf-zerogpu', 'Black Forest Labs', 'OPERATIONAL', 'USD', NOW(), NOW())
     ON CONFLICT (key) DO UPDATE SET
       name = EXCLUDED.name,
       status = 'OPERATIONAL',
       updated_at = NOW()
     RETURNING id`,
    [randomUUID()],
  )
  const bflProviderId = bflRes.rows[0].id

  await client.query(
    `INSERT INTO ai_models
       (id, provider_id, provider_model_id, display_name, status, capabilities, last_verified_at)
     VALUES ($1, $2, 'black-forest-labs/FLUX.1-schnell', 'FLUX.1 Schnell', 'OPERATIONAL', $3::jsonb, NOW())
     ON CONFLICT (provider_id, provider_model_id) DO UPDATE SET
       display_name = EXCLUDED.display_name,
       status = 'OPERATIONAL',
       capabilities = EXCLUDED.capabilities,
       last_verified_at = NOW()`,
    [randomUUID(), bflProviderId, JSON.stringify({ imageGeneration: true, dailyLimit: 25 })],
  )

  // 3. Upsert official Google Gemini Nano Banana image models
  const geminiRes = await client.query(
    `INSERT INTO providers (id, key, name, status, cost_currency, created_at, updated_at)
     VALUES ($1, 'gemini', 'Google Gemini', 'OPERATIONAL', 'USD', NOW(), NOW())
     ON CONFLICT (key) DO UPDATE SET
       name = EXCLUDED.name,
       updated_at = NOW()
     RETURNING id`,
    [randomUUID()],
  )
  const geminiProviderId = geminiRes.rows[0].id

  const nanoBananaModels = [
    { modelId: 'gemini-2.5-flash-image', displayName: 'Nano Banana', dailyLimit: 20 },
    { modelId: 'gemini-3.1-flash-lite-image', displayName: 'Nano Banana 2 Lite', dailyLimit: 20 },
    { modelId: 'gemini-nano-banana-3', displayName: 'Nano Banana 3', dailyLimit: 20 },
  ]

  for (const m of nanoBananaModels) {
    await client.query(
      `INSERT INTO ai_models
         (id, provider_id, provider_model_id, display_name, status, capabilities, last_verified_at)
       VALUES ($1, $2, $3, $4, 'OPERATIONAL', $5::jsonb, NOW())
       ON CONFLICT (provider_id, provider_model_id) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         status = 'OPERATIONAL',
         capabilities = EXCLUDED.capabilities,
         last_verified_at = NOW()`,
      [
        randomUUID(),
        geminiProviderId,
        m.modelId,
        m.displayName,
        JSON.stringify({ imageGeneration: true, dailyLimit: m.dailyLimit }),
      ],
    )
  }

  await client.query('COMMIT')

  const finalCheck = await client.query(
    `SELECT p.key AS provider_key, p.name AS provider_name, m.provider_model_id, m.display_name, m.status, m.capabilities
       FROM ai_models m
       JOIN providers p ON p.id = m.provider_id
      ORDER BY p.key, m.display_name`,
  )
  const freeMatches = finalCheck.rows.filter((r) => /\bfree\b/i.test(String(r.display_name || '')))
  console.log(`Renamed ${renamedCount} model(s). Total DB models: ${finalCheck.rows.length}. Models containing "Free": ${freeMatches.length}.`)
  for (const r of finalCheck.rows) {
    console.log(`  [${r.status}] ${r.provider_key} (${r.provider_name}) -> ${r.display_name} (${r.provider_model_id})`)
  }
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
  await pool.end()
}
