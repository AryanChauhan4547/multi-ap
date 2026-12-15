import { createCipheriv, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { Pool } from 'pg'

function loadEnvFiles() {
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

function encryptCredential(plaintext, encodedKey) {
  if (!plaintext || !encodedKey) return null
  const key = Buffer.from(encodedKey, 'base64')
  if (key.length !== 32) return null
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join('.')
}

loadEnvFiles()

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required.')

const encryptionKey = process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY?.trim() || ''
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
      .replace(/:free\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
    if (cleaned && cleaned !== row.display_name) {
      await client.query(`UPDATE ai_models SET display_name = $1 WHERE id = $2`, [cleaned, row.id])
      renamedCount += 1
    }
  }

  async function upsertProvider({ key, name, status, envVar }) {
    const rawKey = envVar ? process.env[envVar]?.trim() : ''
    const encrypted = rawKey ? encryptCredential(rawKey, encryptionKey) : null
    const verifiedAt = status === 'OPERATIONAL' ? new Date() : null
    const res = await client.query(
      `INSERT INTO providers (id, key, name, status, cost_currency, encrypted_credential, last_verified_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4::"ProviderStatus", 'USD', $5, $6, NOW(), NOW())
       ON CONFLICT (key) DO UPDATE SET
         name = EXCLUDED.name,
         status = EXCLUDED.status,
         encrypted_credential = COALESCE(EXCLUDED.encrypted_credential, providers.encrypted_credential),
         last_verified_at = COALESCE(EXCLUDED.last_verified_at, providers.last_verified_at),
         updated_at = NOW()
       RETURNING id`,
      [randomUUID(), key, name, status, encrypted, verifiedAt],
    )
    return res.rows[0].id
  }

  async function upsertModel(providerId, { modelId, displayName, status, capabilities, contextWindow = null, maxOutputTokens = null }) {
    const verifiedAt = status === 'OPERATIONAL' ? new Date() : null
    await client.query(
      `INSERT INTO ai_models
         (id, provider_id, provider_model_id, display_name, status, capabilities, context_window, max_output_tokens, last_verified_at)
       VALUES ($1, $2, $3, $4, $5::"ProviderStatus", $6::jsonb, $7, $8, $9)
       ON CONFLICT (provider_id, provider_model_id) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         status = EXCLUDED.status,
         capabilities = EXCLUDED.capabilities,
         context_window = COALESCE(EXCLUDED.context_window, ai_models.context_window),
         max_output_tokens = COALESCE(EXCLUDED.max_output_tokens, ai_models.max_output_tokens),
         last_verified_at = COALESCE(EXCLUDED.last_verified_at, ai_models.last_verified_at)`,
      [randomUUID(), providerId, modelId, displayName, status, JSON.stringify(capabilities), contextWindow, maxOutputTokens, verifiedAt],
    )
  }

  // 2. Image providers & models (live-verified operational engines + flagged degraded ones)
  const pollinationsId = await upsertProvider({ key: 'pollinations-image', name: 'NVIDIA SANA · Pollinations', status: 'OPERATIONAL' })
  await upsertModel(pollinationsId, {
    modelId: 'sana',
    displayName: 'NVIDIA SANA 1.6B',
    status: 'OPERATIONAL',
    capabilities: { imageGeneration: true, dailyLimit: 120 },
  })

  const subnpId = await upsertProvider({ key: 'subnp-image', name: 'FLUX Relay', status: 'OPERATIONAL' })
  await upsertModel(subnpId, {
    modelId: 'subnp/flux',
    displayName: 'FLUX.1 Relay',
    status: 'OPERATIONAL',
    capabilities: { imageGeneration: true, dailyLimit: 40 },
  })

  const geminiVectorId = await upsertProvider({
    key: 'gemini-vector-image',
    name: 'Google Gemini',
    status: 'OPERATIONAL',
    envVar: 'GEMINI_API_KEY',
  })
  await upsertModel(geminiVectorId, {
    modelId: 'gemini-3.5-flash-svg',
    displayName: 'Gemini · Studio Vector Illustrator',
    status: 'OPERATIONAL',
    capabilities: { imageGeneration: true, dailyLimit: 250 },
  })

  const tongyiProviderId = await upsertProvider({ key: 'tongyi-image', name: 'Alibaba Tongyi', status: 'DEGRADED' })
  await upsertModel(tongyiProviderId, {
    modelId: 'Tongyi-MAI/Z-Image-Turbo',
    displayName: 'Z-Image Turbo',
    status: 'DEGRADED',
    capabilities: {
      imageGeneration: true,
      dailyLimit: 25,
      flagged: true,
      flagReason: 'HF ZeroGPU space requests 90s GPU reservation per run; add HF_TOKEN in .env.local to unlock',
    },
  })
  await upsertModel(tongyiProviderId, {
    modelId: 'Qwen/Qwen-Image',
    displayName: 'Qwen-Image 20B',
    status: 'DEGRADED',
    capabilities: {
      imageGeneration: true,
      dailyLimit: 20,
      flagged: true,
      flagReason: 'Requires free HF_TOKEN in .env.local for ZeroGPU authentication',
    },
  })

  const bflProviderId = await upsertProvider({ key: 'hf-zerogpu', name: 'Black Forest Labs', status: 'OPERATIONAL' })
  await upsertModel(bflProviderId, {
    modelId: 'black-forest-labs/FLUX.1-schnell',
    displayName: 'FLUX.1 Schnell',
    status: 'OPERATIONAL',
    capabilities: { imageGeneration: true, dailyLimit: 25 },
  })
  for (const m of [
    {
      modelId: 'multimodalart/FLUX.1-merged',
      displayName: 'FLUX.1 Merged',
      dailyLimit: 25,
      flagReason: 'Upstream ZeroGPU space requires HF_TOKEN or is currently busy',
    },
    {
      modelId: 'black-forest-labs/FLUX.2-klein-4B',
      displayName: 'FLUX.2 Klein 4B',
      dailyLimit: 25,
      flagReason: 'Requires free HF_TOKEN in .env.local for ZeroGPU authentication',
    },
    {
      modelId: 'black-forest-labs/FLUX.1-dev',
      displayName: 'FLUX.1 Dev',
      dailyLimit: 20,
      flagReason: 'Requires free HF_TOKEN in .env.local for ZeroGPU authentication',
    },
  ]) {
    await upsertModel(bflProviderId, {
      modelId: m.modelId,
      displayName: m.displayName,
      status: 'DEGRADED',
      capabilities: {
        imageGeneration: true,
        dailyLimit: m.dailyLimit,
        flagged: true,
        flagReason: m.flagReason,
      },
    })
  }

  const geminiProviderId = await upsertProvider({
    key: 'gemini',
    name: 'Google Gemini',
    status: 'OPERATIONAL',
    envVar: 'GEMINI_API_KEY',
  })
  for (const m of [
    { modelId: 'gemini-2.5-flash-image', displayName: 'Nano Banana', dailyLimit: 20 },
    { modelId: 'gemini-3.1-flash-lite-image', displayName: 'Nano Banana 2 Lite', dailyLimit: 20 },
    { modelId: 'gemini-nano-banana-3', displayName: 'Nano Banana 3', dailyLimit: 20 },
  ]) {
    await upsertModel(geminiProviderId, {
      modelId: m.modelId,
      displayName: m.displayName,
      status: 'DEGRADED',
      capabilities: {
        imageGeneration: true,
        dailyLimit: m.dailyLimit,
        flagged: true,
        flagReason: 'Google Gemini API sets Free Tier Nano Banana quota to limit: 0; enable Billing Tier 1 in Google AI Studio',
      },
    })
  }

  // 3. Live-verified new chat providers (OpenRouter, NVIDIA NIM, Cohere)
  const openrouterId = await upsertProvider({
    key: 'openrouter',
    name: 'OpenRouter',
    status: 'OPERATIONAL',
    envVar: 'OPENROUTER_API_KEY',
  })
  for (const m of [
    { modelId: 'nvidia/nemotron-3-ultra-550b-a55b:free', displayName: 'OpenRouter · Nemotron 3 Ultra 550B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'nvidia/nemotron-3.5-lightning:free', displayName: 'OpenRouter · Nemotron 3.5 Lightning', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'meta/muse-ember-1.1:free', displayName: 'OpenRouter · Meta Muse Ember 1.1', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'recursive/flint-v1.1:free', displayName: 'OpenRouter · Recursive Flint 1.1', contextWindow: 131072, maxOutputTokens: 8192 },
  ]) {
    await upsertModel(openrouterId, {
      ...m,
      status: 'OPERATIONAL',
      capabilities: { streaming: true, textGeneration: true },
    })
  }

  const nvidiaId = await upsertProvider({
    key: 'nvidia',
    name: 'NVIDIA NIM',
    status: 'OPERATIONAL',
    envVar: 'NVIDIA_API_KEY',
  })
  for (const m of [
    { modelId: 'nvidia/nemotron-3-ultra-550b-a55b', displayName: 'NVIDIA · Nemotron 3 Ultra 550B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'nvidia/nemotron-3.5-lightning-30b-a3b', displayName: 'NVIDIA · Nemotron 3.5 Lightning 30B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'qwen/qwen4-35b-a3b', displayName: 'NVIDIA · Qwen 4 35B', contextWindow: 131072, maxOutputTokens: 8192 },
  ]) {
    await upsertModel(nvidiaId, {
      ...m,
      status: 'OPERATIONAL',
      capabilities: { streaming: true, textGeneration: true },
    })
  }

  const cohereId = await upsertProvider({
    key: 'cohere',
    name: 'Cohere',
    status: 'OPERATIONAL',
    envVar: 'COHERE_API_KEY',
  })
  for (const m of [
    { modelId: 'command-a-03-2025', displayName: 'Cohere · Command A', contextWindow: 256000, maxOutputTokens: 4096 },
    { modelId: 'command-r-plus-08-2024', displayName: 'Cohere · Command R+', contextWindow: 128000, maxOutputTokens: 4096 },
    { modelId: 'c4ai-aya-expanse-32b', displayName: 'Cohere · Aya Expanse 32B', contextWindow: 128000, maxOutputTokens: 4096 },
  ]) {
    await upsertModel(cohereId, {
      ...m,
      status: 'OPERATIONAL',
      capabilities: { streaming: true, textGeneration: true },
    })
  }

  // 3b. Additional live-verified chat models (probe 2026-12-15)
  const extraChat = [
    [geminiProviderId, 'gemma-4-26b-a4b-it', 'Gemma 4 26B'],
    [geminiProviderId, 'gemini-3.1-flash-lite-preview', 'Gemini 3.1 Flash Lite Preview'],
    [geminiProviderId, 'gemini-3.5-flash', 'Gemini 3.5 Flash'],
    [geminiProviderId, 'gemini-3.6-flash', 'Gemini 3.6 Flash'],
    [geminiProviderId, 'gemini-4-hydrogen', 'Gemini 4 Hydrogen'],
    [openrouterId, 'nvidia/nemotron-3.5-super-vl:free', 'OpenRouter · Nemotron 3.5 Super VL'],
    [openrouterId, 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', 'OpenRouter · Nemotron 3 Nano Omni'],
    [openrouterId, 'liquid/lfm-3-1.7b:free', 'OpenRouter · Liquid LFM 3 1.7B'],
    [nvidiaId, 'minimaxai/minimax-m3.1-flash', 'NVIDIA · MiniMax M3.1 Flash'],
    [nvidiaId, 'mistralai/mistral-large-4-1t-a52b', 'NVIDIA · Mistral Large 4'],
    [nvidiaId, 'moonshotai/kimi-k3.1-pro', 'NVIDIA · Kimi K3.1 Pro'],
    [nvidiaId, 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', 'NVIDIA · Nemotron 3 Nano Omni'],
    [nvidiaId, 'nvidia/nemotron-3.5-super-vl-120b-a12b', 'NVIDIA · Nemotron 3.5 Super VL 120B'],
    [nvidiaId, 'poolside/laguna-xs-2.1', 'NVIDIA · Laguna XS 2.1'],
    [nvidiaId, 'stepfun-ai/step-5-preview', 'NVIDIA · Step 5 Preview'],
    [nvidiaId, 'thinkingmachines/inkling-2-mini', 'NVIDIA · Inkling 2 Mini'],
    [nvidiaId, 'thinkingmachines/inkling-2-small', 'NVIDIA · Inkling 2 Small'],
    [cohereId, 'command-a-plus-05-2026', 'Cohere · Command A Plus'],
    [cohereId, 'command-a-reasoning-08-2025', 'Cohere · Command A Reasoning'],
    [cohereId, 'command-r-08-2024', 'Cohere · Command R'],
    [cohereId, 'command-r7b-12-2024', 'Cohere · Command R7B'],
  ]
  for (const [pid, modelId, displayName] of extraChat) {
    await upsertModel(pid, { modelId, displayName, status: 'OPERATIONAL', contextWindow: 131072, maxOutputTokens: 4096, capabilities: { streaming: true, textGeneration: true } })
  }

  // 4. Configured providers currently awaiting credit/plan/account activation (stored encrypted, non-operational until activated)
  const sambanovaId = await upsertProvider({
    key: 'sambanova',
    name: 'SambaNova',
    status: 'DEGRADED',
    envVar: 'SAMBANOVA_API_KEY',
  })
  for (const m of [
    { modelId: 'gemma-4-31B-it', displayName: 'SambaNova · Gemma 4 31B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'gpt-oss-120b', displayName: 'SambaNova · GPT-OSS 120B', contextWindow: 131072, maxOutputTokens: 8192 },
  ]) {
    await upsertModel(sambanovaId, { ...m, status: 'DEGRADED', capabilities: { streaming: true, textGeneration: true } })
  }

  const mistralId = await upsertProvider({
    key: 'mistral',
    name: 'Mistral AI',
    status: 'DEGRADED',
    envVar: 'MISTRAL_API_KEY',
  })
  for (const m of [
    { modelId: 'mistral-medium-latest', displayName: 'Mistral · Medium 3.5', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'codestral-latest', displayName: 'Mistral · Codestral', contextWindow: 256000, maxOutputTokens: 8192 },
  ]) {
    await upsertModel(mistralId, { ...m, status: 'DEGRADED', capabilities: { streaming: true, textGeneration: true, coding: true } })
  }

  const ollamaCloudId = await upsertProvider({
    key: 'ollama-cloud',
    name: 'Ollama Cloud',
    status: 'DEGRADED',
    envVar: 'OLLAMA_CLOUD_API_KEY',
  })
  for (const m of [
    { modelId: 'deepseek-v4.1-flash', displayName: 'Ollama Cloud · DeepSeek V4.1 Flash', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'kimi-k3.1-pro', displayName: 'Ollama Cloud · Kimi K3.1 Pro', contextWindow: 131072, maxOutputTokens: 8192 },
  ]) {
    await upsertModel(ollamaCloudId, { ...m, status: 'DEGRADED', capabilities: { streaming: true, textGeneration: true } })
  }

  const cloudflareId = await upsertProvider({
    key: 'cloudflare',
    name: 'Cloudflare Workers AI',
    status: 'CONFIGURED_UNVERIFIED',
    envVar: 'CLOUDFLARE_API_KEY',
  })
  await upsertModel(cloudflareId, {
    modelId: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    displayName: 'Cloudflare · Llama 3.3 70B',
    status: 'CONFIGURED_UNVERIFIED',
    contextWindow: 131072,
    maxOutputTokens: 4096,
    capabilities: { streaming: true, textGeneration: true },
  })

  // 5. Ensure all active subscription plans include every OPERATIONAL model in their feature_entitlements
  const opRows = await client.query(
    `SELECT p.key AS provider_key, m.provider_model_id
       FROM ai_models m
       JOIN providers p ON p.id = m.provider_id
      WHERE m.status = 'OPERATIONAL' AND p.status = 'OPERATIONAL'`,
  )
  const opModelKeys = opRows.rows.map((r) => `${r.provider_key}:${r.provider_model_id}`)
  const plansRes = await client.query(`SELECT id, feature_entitlements FROM subscription_plans WHERE is_active = true`)
  for (const plan of plansRes.rows) {
    const fe = (plan.feature_entitlements && typeof plan.feature_entitlements === 'object' && !Array.isArray(plan.feature_entitlements))
      ? { ...plan.feature_entitlements }
      : {}
    const existingModels = Array.isArray(fe.models) ? fe.models : []
    const mergedModels = [...new Set([...existingModels, ...opModelKeys])]
    const existingFeatures = Array.isArray(fe.features) ? fe.features : ['chat', 'image']
    const mergedFeatures = [...new Set([...existingFeatures, 'chat', 'image'])]
    await client.query(
      `UPDATE subscription_plans SET feature_entitlements = $1::jsonb, updated_at = NOW() WHERE id = $2`,
      [JSON.stringify({ ...fe, features: mergedFeatures, models: mergedModels }), plan.id],
    )
  }

  await client.query('COMMIT')

  const finalCheck = await client.query(
    `SELECT p.key AS provider_key, p.name AS provider_name, p.status AS provider_status, m.provider_model_id, m.display_name, m.status
       FROM ai_models m
       JOIN providers p ON p.id = m.provider_id
      ORDER BY m.status, p.key, m.display_name`,
  )
  const freeMatches = finalCheck.rows.filter((r) => /\bfree\b/i.test(String(r.display_name || '')))
  const operationalCount = finalCheck.rows.filter((r) => r.status === 'OPERATIONAL' && r.provider_status === 'OPERATIONAL').length
  console.log(`Renamed ${renamedCount} model(s). Total DB models: ${finalCheck.rows.length}. Operational: ${operationalCount}. Models containing "Free": ${freeMatches.length}.`)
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
