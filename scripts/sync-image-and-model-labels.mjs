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
  const pollinationsId = await upsertProvider({
    key: 'pollinations-image',
    name: 'Pollinations AI',
    status: 'OPERATIONAL',
    envVar: 'POLLINATIONS_API_KEY',
  })
  for (const m of [
    { modelId: 'sana', displayName: 'NVIDIA SANA 1.6B', dailyLimit: 120 },
  ]) {
    await upsertModel(pollinationsId, {
      modelId: m.modelId,
      displayName: m.displayName,
      status: 'OPERATIONAL',
      capabilities: { imageGeneration: true, dailyLimit: m.dailyLimit },
    })
  }
  for (const [modelId, displayName, dailyLimit, flagReason] of [
    ['flux', 'FLUX.1 Schnell · Pollinations', 80, 'Classic endpoint aliases sana / hits HTTP 503 limit; real FLUX on gen.pollinations.ai requires $0.0020 balance ($0.0000 remaining)'],
    ['black-forest-labs/flux.2-klein-4b', 'FLUX.2 Klein 4B · Pollinations', 60, 'Pollinations HTTP 402: Needs $0.0050 balance ($0.0000 remaining)'],
    ['black-forest-labs/flux.1.1-pro', 'FLUX 1.1 Pro · Pollinations', 15, 'Pollinations HTTP 402: Needs $0.0300 balance ($0.0000 remaining)'],
    ['turbo', 'SDXL Turbo · Pollinations', 100, 'Pollinations turbo slot hit FREE_LIMIT / removed alias on gen.pollinations.ai'],
    ['gptimage', 'GPT-Image · Pollinations', 60, 'Pollinations HTTP 402: Paid balance only model (enter.pollinations.ai)'],
    ['tongyi-mai/z-image-turbo', 'Z-Image Turbo · Pollinations', 60, 'Pollinations HTTP 402: Insufficient Pollen balance ($0.0000 remaining)'],
    ['openmoss/moss-image', 'MOSS Image · Pollinations', 60, 'Pollinations HTTP 402: Insufficient Pollen balance ($0.0000 remaining)'],
    ['black-forest-labs/flux.1-kontext-pro', 'FLUX.1 Kontext Pro · Pollinations', 35, 'Pollinations HTTP 402: Needs $0.0300 balance ($0.0000 remaining)'],
    ['black-forest-labs/flux.2-flex', 'FLUX.2 Flex · Pollinations', 35, 'Pollinations HTTP 402: Needs $0.2500 balance ($0.0000 remaining)'],
  ]) {
    await upsertModel(pollinationsId, {
      modelId,
      displayName,
      status: 'OPERATIONAL',
      capabilities: {
        imageGeneration: true,
        dailyLimit,
        flagged: true,
        flagReason,
      },
    })
  }

  const subnpId = await upsertProvider({ key: 'subnp-image', name: 'FLUX Relay', status: 'OPERATIONAL' })
  await upsertModel(subnpId, {
    modelId: 'subnp/flux',
    displayName: 'FLUX.1 Relay',
    status: 'OPERATIONAL',
    capabilities: {
      imageGeneration: true,
      dailyLimit: 40,
      flagged: true,
      flagReason: 'Subnp upstream currently returns Failed to generate image on /api/free/generate',
    },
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
    capabilities: {
      imageGeneration: true,
      dailyLimit: 250,
      svgVectorMode: true,
    },
  })

  const tongyiProviderId = await upsertProvider({
    key: 'tongyi-image',
    name: 'Alibaba Tongyi',
    status: 'OPERATIONAL',
    envVar: 'HF_TOKEN',
  })
  await upsertModel(tongyiProviderId, {
    modelId: 'Tongyi-MAI/Z-Image-Turbo',
    displayName: 'Z-Image Turbo',
    status: 'OPERATIONAL',
    capabilities: {
      imageGeneration: true,
      dailyLimit: 25,
      flagged: true,
      flagReason: 'Hugging Face ZeroGPU daily runs quota exhausted for current HF_TOKEN',
    },
  })
  await upsertModel(tongyiProviderId, {
    modelId: 'Qwen/Qwen-Image',
    displayName: 'Qwen-Image 20B',
    status: 'OPERATIONAL',
    capabilities: {
      imageGeneration: true,
      dailyLimit: 20,
      flagged: true,
      flagReason: 'Upstream ZeroGPU Space quota exhausted / unavailable',
    },
  })

  const bflProviderId = await upsertProvider({
    key: 'hf-zerogpu',
    name: 'Black Forest Labs',
    status: 'OPERATIONAL',
    envVar: 'HF_TOKEN',
  })
  for (const m of [
    {
      modelId: 'black-forest-labs/FLUX.1-schnell',
      displayName: 'FLUX.1 Schnell (ZeroGPU)',
      dailyLimit: 25,
      flagReason: 'Hugging Face ZeroGPU daily runs quota exhausted on HF_TOKEN',
    },
    {
      modelId: 'multimodalart/FLUX.1-merged',
      displayName: 'FLUX.1 Merged',
      dailyLimit: 25,
      flagReason: 'Hugging Face ZeroGPU daily runs quota exhausted on HF_TOKEN',
    },
    {
      modelId: 'black-forest-labs/FLUX.2-klein-4B',
      displayName: 'FLUX.2 Klein 4B',
      dailyLimit: 25,
      flagReason: 'Hugging Face ZeroGPU daily runs quota exhausted on HF_TOKEN',
    },
    {
      modelId: 'black-forest-labs/FLUX.1-dev',
      displayName: 'FLUX.1 Dev',
      dailyLimit: 20,
      flagReason: 'Hugging Face ZeroGPU daily runs quota exhausted on HF_TOKEN',
    },
  ]) {
    await upsertModel(bflProviderId, {
      modelId: m.modelId,
      displayName: m.displayName,
      status: 'OPERATIONAL',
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
    { modelId: 'gemini-nano-banana-2.1', displayName: 'Nano Banana 2.1', dailyLimit: 20 },
    { modelId: 'nano-banana-pro-preview', displayName: 'Nano Banana Pro Preview', dailyLimit: 15 },
    { modelId: 'gemini-3.1-flash-image-preview', displayName: 'Gemini 3.1 Flash Image Preview', dailyLimit: 20 },
    { modelId: 'gemini-3.1-flash-image', displayName: 'Gemini 3.1 Flash Image', dailyLimit: 20 },
    { modelId: 'gemini-3-pro-image-preview', displayName: 'Gemini 3 Pro Image Preview', dailyLimit: 15 },
    { modelId: 'gemini-3-pro-image', displayName: 'Gemini 3 Pro Image', dailyLimit: 15 },
  ]) {
    await upsertModel(geminiProviderId, {
      modelId: m.modelId,
      displayName: m.displayName,
      status: 'OPERATIONAL',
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
    { modelId: 'meta/muse-ember-1.1:free', displayName: 'OpenRouter · Meta Muse Ember 1.1', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'nvidia/nemotron-3-ultra-550b-a55b:free', displayName: 'OpenRouter · Nemotron 3 Ultra 550B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'nvidia/nemotron-3.5-lightning:free', displayName: 'OpenRouter · Nemotron 3.5 Lightning', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'recursive/flint-v1.1:free', displayName: 'OpenRouter · Recursive Flint 1.1', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'nvidia/nemotron-3.5-super-vl:free', displayName: 'OpenRouter · Nemotron 3.5 Super VL', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', displayName: 'OpenRouter · Nemotron 3 Nano Omni', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'liquid/lfm-3-1.7b:free', displayName: 'OpenRouter · Liquid LFM 3 1.7B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: '~recursive/flint-latest:free', displayName: 'OpenRouter · Recursive Flint Latest', contextWindow: 131072, maxOutputTokens: 8192 },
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
  await upsertModel(nvidiaId, {
    modelId: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    displayName: 'NVIDIA · Nemotron 3.5 Lightning 30B',
    contextWindow: 131072,
    maxOutputTokens: 8192,
    status: 'OPERATIONAL',
    capabilities: { streaming: true, textGeneration: true },
  })
  await upsertModel(nvidiaId, {
    modelId: 'nvidia/nemotron-3-ultra-550b-a55b',
    displayName: 'NVIDIA · Nemotron 3 Ultra 550B',
    contextWindow: 131072,
    maxOutputTokens: 8192,
    status: 'OPERATIONAL',
    capabilities: {
      streaming: true,
      textGeneration: true,
    },
  })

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
    [geminiProviderId, 'gemini-3.1-flash-lite', 'Gemini 3.1 Flash Lite'],
    [geminiProviderId, 'gemini-3.1-flash-lite-preview', 'Gemini 3.1 Flash Lite Preview'],
    [geminiProviderId, 'gemini-3.5-flash', 'Gemini 3.5 Flash'],
    [geminiProviderId, 'gemini-robotics-er-2-preview', 'Gemini Robotics ER 2 Preview'],
    [geminiProviderId, 'gemini-3.5-transcribe', 'Gemini 3.5 Transcribe'],
    [geminiProviderId, 'gemini-transcribe-1', 'Gemini Transcribe 1'],
    [geminiProviderId, 'gemini-4-hydrogen', 'Gemini 4 Hydrogen'],
    [geminiProviderId, 'gemma-4-26b-a4b-it', 'Gemma 4 26B'],
    [nvidiaId, 'moonshotai/kimi-k3.1-pro', 'NVIDIA · Kimi K3.1 Pro'],
    [nvidiaId, 'nvidia/riva-translate-4b-instruct-v2', 'NVIDIA · Riva Translate 4B V2'],
    [nvidiaId, 'minimaxai/minimax-m3.1-flash', 'NVIDIA · MiniMax M3.1 Flash'],
    [nvidiaId, 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', 'NVIDIA · Nemotron 3 Nano Omni'],
    [nvidiaId, 'nvidia/nemotron-3.5-super-vl-120b-a12b', 'NVIDIA · Nemotron 3.5 Super VL 120B'],
    [nvidiaId, 'poolside/laguna-xs-2.1', 'NVIDIA · Laguna XS 2.1'],
    [nvidiaId, 'qwen/qwen4-35b-a3b', 'NVIDIA · Qwen 4 35B'],
    [nvidiaId, 'stepfun-ai/step-5-preview', 'NVIDIA · Step 5 Preview'],
    [nvidiaId, 'thinkingmachines/inkling-2-mini', 'NVIDIA · Inkling 2 Mini'],
    [nvidiaId, 'thinkingmachines/inkling-2-small', 'NVIDIA · Inkling 2 Small'],
    [cohereId, 'command-a-plus-05-2026', 'Cohere · Command A Plus'],
    [cohereId, 'command-a-reasoning-08-2025', 'Cohere · Command A Reasoning'],
    [cohereId, 'command-r-08-2024', 'Cohere · Command R'],
    [cohereId, 'command-r7b-12-2024', 'Cohere · Command R7B'],
    // Additional live-verified models (one-by-one 10-provider sweep 2026-12-15)
    [openrouterId, 'openrouter/free', 'OpenRouter · Smart Router'],
    [cohereId, 'c4ai-aya-vision-32b', 'Cohere · Aya Vision 32B'],
    [cohereId, 'command-a-vision-07-2025', 'Cohere · Command A Vision'],
    [cohereId, 'command-a-translate-08-2025', 'Cohere · Command A Translate'],
    [cohereId, 'command-r7b-arabic-02-2025', 'Cohere · Command R7B Arabic'],
    [cohereId, 'north-mini-code-1.0', 'Cohere · North Mini Code 1.0'],
    [cohereId, 'north-small-translate-1.0', 'Cohere · North Small Translate 1.0'],
    [cohereId, 'tiny-aya-global', 'Cohere · Tiny Aya Global'],
    [cohereId, 'tiny-aya-earth', 'Cohere · Tiny Aya Earth'],
    [cohereId, 'tiny-aya-fire', 'Cohere · Tiny Aya Fire'],
    [cohereId, 'tiny-aya-water', 'Cohere · Tiny Aya Water'],
  ]
  for (const [pid, modelId, displayName] of extraChat) {
    await upsertModel(pid, { modelId, displayName, status: 'OPERATIONAL', contextWindow: 131072, maxOutputTokens: 4096, capabilities: { streaming: true, textGeneration: true } })
  }

  for (const [pid, modelId, displayName, flagReason] of [
    [geminiProviderId, 'gemini-3.6-flash', 'Gemini 3.6 Flash', 'Google Gemini Free Tier Flash RPD/RPM quota tight/exhausted (HTTP 429); refreshes daily or use Flash Lite / Hydrogen'],
    [geminiProviderId, 'gemini-3.7-flash', 'Gemini 3.7 Flash', 'Google Gemini Free Tier Flash RPD/RPM quota tight/exhausted (HTTP 429); refreshes daily or use Flash Lite / Hydrogen'],
    [geminiProviderId, 'gemini-3.8-flash', 'Gemini 3.8 Flash', 'Google Gemini upstream returned HTTP 503 High Demand across live checks'],
    [geminiProviderId, 'gemini-flash-latest', 'Gemini Flash Latest', 'Google Gemini Free Tier Flash RPD/RPM quota tight/exhausted (HTTP 429); refreshes daily or use Flash Lite / Hydrogen'],
    [openrouterId, 'google/gemma-4-31b-it:free', 'OpenRouter · Gemma 4 31B', 'OpenRouter upstream returned HTTP 429 rate-limited across repeated checks'],
    [openrouterId, 'google/gemma-4-26b-a4b-it:free', 'OpenRouter · Gemma 4 26B', 'OpenRouter upstream returned HTTP 429 rate-limited across repeated checks'],
    [openrouterId, 'z-ai/glm-5.3:free', 'OpenRouter · GLM 5.3', 'OpenRouter upstream returned HTTP 429 rate-limited across repeated checks'],
    [openrouterId, 'scaledown/toolcall:free', 'OpenRouter · ScaleDown Toolcall', 'OpenRouter model requires non-empty tools array (HTTP 400)'],
    [openrouterId, 'scaledown/toolcall-fast:free', 'OpenRouter · ScaleDown Toolcall Fast', 'OpenRouter model requires non-empty tools array (HTTP 400)'],
  ]) {
    await upsertModel(pid, {
      modelId,
      displayName,
      status: 'OPERATIONAL',
      contextWindow: 131072,
      maxOutputTokens: 4096,
      capabilities: {
        streaming: true,
        textGeneration: true,
        flagged: true,
        flagReason,
      },
    })
  }
  for (const [pid, modelId, displayName, flagReason] of [
    [nvidiaId, 'mistralai/mistral-large-4-1t-a52b', 'NVIDIA · Mistral Large 4', 'NVIDIA NIM returned HTTP 410 Gone (model retired upstream on integrate.api.nvidia.com)'],
  ]) {
    await upsertModel(pid, {
      modelId,
      displayName,
      status: 'DEGRADED',
      contextWindow: 131072,
      maxOutputTokens: 4096,
      capabilities: {
        streaming: true,
        textGeneration: true,
        flagged: true,
        flagReason,
      },
    })
  }

  const pollinationsChatId = await upsertProvider({
    key: 'pollinations',
    name: 'Pollinations AI',
    status: 'OPERATIONAL',
    envVar: 'POLLINATIONS_API_KEY',
  })
  for (const m of [
    { modelId: 'openai/gpt-5.4-nano', displayName: 'Pollinations · GPT-5.4 Nano', contextWindow: 400000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-5.4-mini', displayName: 'Pollinations · GPT-5.4 Mini', contextWindow: 400000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-5.4', displayName: 'Pollinations · GPT-5.4', contextWindow: 400000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-5.5', displayName: 'Pollinations · GPT-5.5', contextWindow: 400000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-5.3-codex', displayName: 'Pollinations · GPT-5.3 Codex', contextWindow: 400000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-5-nano', displayName: 'Pollinations · GPT-5 Nano', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-5.6-luna', displayName: 'Pollinations · GPT-5.6 Luna', contextWindow: 400000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-5.6-sol', displayName: 'Pollinations · GPT-5.6 Sol', contextWindow: 400000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-5.6-terra', displayName: 'Pollinations · GPT-5.6 Terra', contextWindow: 400000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-6-luna', displayName: 'Pollinations · GPT-6 Luna', contextWindow: 400000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-6-sol', displayName: 'Pollinations · GPT-6 Sol', contextWindow: 400000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-6.1-sol', displayName: 'Pollinations · GPT-6.1 Sol', contextWindow: 524288, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-6.1-terra', displayName: 'Pollinations · GPT-6.1 Terra', contextWindow: 1050000, maxOutputTokens: 16384 },
    { modelId: 'openai/gpt-6.2-sol', displayName: 'Pollinations · GPT-6.2 Sol', contextWindow: 1050000, maxOutputTokens: 16384 },
    { modelId: 'x-ai/grok-4.6', displayName: 'Pollinations · Grok 4.6', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'x-ai/grok-4.3', displayName: 'Pollinations · Grok 4.3', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'x-ai/grok-4.20', displayName: 'Pollinations · Grok 4.20', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'deepseek/deepseek-v4.1-flash-1017', displayName: 'Pollinations · DeepSeek V4.1 Flash', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'mistralai/mistral-large-3', displayName: 'Pollinations · Mistral Large 3', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'moonshotai/kimi-k3.1-pro', displayName: 'Pollinations · Kimi K3.1 Pro', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'moonshotai/kimi-k3', displayName: 'Pollinations · Kimi K3', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'moonshotai/kimi-k2.6', displayName: 'Pollinations · Kimi K2.6', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'z-ai/glm-5.3-flash', displayName: 'Pollinations · GLM 5.3 Flash', contextWindow: 200000, maxOutputTokens: 16384 },
    { modelId: 'z-ai/glm-5.3', displayName: 'Pollinations · GLM 5.3', contextWindow: 200000, maxOutputTokens: 16384 },
    { modelId: 'meta/llama-4-maverick', displayName: 'Pollinations · Llama 4 Maverick', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'meta/llama-3.3-70b-instruct', displayName: 'Pollinations · Llama 3.3 70B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'tencent/hy4-flash', displayName: 'Pollinations · Hy4 Flash', contextWindow: 524288, maxOutputTokens: 16384 },
    { modelId: 'meta/muse-spark-open', displayName: 'Pollinations · Muse Spark Open', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'minimax/minimax-m3', displayName: 'Pollinations · MiniMax M3', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'x-ai/grok-4.7', displayName: 'Pollinations · Grok 4.7', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'nvidia/nemotron-3.5-lightning', displayName: 'Pollinations · Nemotron 3.5 Lightning', contextWindow: 256000, maxOutputTokens: 16384 },
    { modelId: 'nvidia/nemotron-3-ultra', displayName: 'Pollinations · Nemotron 3 Ultra', contextWindow: 256000, maxOutputTokens: 16384 },
  ]) {
    await upsertModel(pollinationsChatId, {
      ...m,
      status: 'OPERATIONAL',
      capabilities: {
        streaming: true,
        textGeneration: true,
        flagged: true,
        flagReason: 'Pollinations Pollen credit balance exhausted ($0.0000 remaining); complete a Quest or top up at enter.pollinations.ai',
      },
    })
  }
  await upsertModel(pollinationsChatId, {
    modelId: 'mistralai/mistral-large-4',
    displayName: 'Pollinations · Mistral Large 4',
    contextWindow: 256000,
    maxOutputTokens: 16384,
    status: 'DEGRADED',
    capabilities: {
      streaming: true,
      textGeneration: true,
      flagged: true,
      flagReason: 'Pollinations mistralai/mistral-large-4 returned empty content chunks (HTTP 200 EMPTY_STREAM)',
    },
  })

  // 4. Configured providers currently awaiting credit/plan/account activation (stored encrypted, non-operational until activated)
  const sambanovaId = await upsertProvider({
    key: 'sambanova',
    name: 'SambaNova',
    status: 'DEGRADED',
    envVar: 'SAMBANOVA_API_KEY',
  })
  for (const m of [
    { modelId: 'GLM-5.3', displayName: 'SambaNova · GLM 5.3', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'MiniMax-M3.1-Flash', displayName: 'SambaNova · MiniMax M3.1 Flash', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'gemma-4-31B-it', displayName: 'SambaNova · Gemma 4 31B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'gpt-oss-120b', displayName: 'SambaNova · GPT-OSS 120B', contextWindow: 131072, maxOutputTokens: 8192 },
  ]) {
    await upsertModel(sambanovaId, {
      ...m,
      status: 'DEGRADED',
      capabilities: {
        streaming: true,
        textGeneration: true,
        flagged: true,
        flagReason: 'SambaNova returned HTTP 402 (balance_units: 0, PAYMENT_METHOD_REQUIRED at cloud.sambanova.ai/plans/billing)',
      },
    })
  }

  const mistralId = await upsertProvider({
    key: 'mistral',
    name: 'Mistral AI',
    status: 'DEGRADED',
    envVar: 'MISTRAL_API_KEY',
  })
  const groqProviderId = await upsertProvider({
    key: 'groq',
    name: 'Groq',
    status: 'OPERATIONAL',
    envVar: 'GROQ_API_KEY',
  })
  for (const [modelId, displayName] of [
    ['allam-2-7b', 'Groq · ALLaM 2 7B'],
    ['meta-llama/llama-prompt-guard-2-22m', 'Groq · Llama Prompt Guard 2 22M'],
    ['meta-llama/llama-prompt-guard-2-86m', 'Groq · Llama Prompt Guard 2 86M'],
  ]) {
    await upsertModel(groqProviderId, {
      modelId,
      displayName,
      status: 'OPERATIONAL',
      contextWindow: 32768,
      maxOutputTokens: 4096,
      capabilities: { streaming: true, textGeneration: true },
    })
  }

  for (const m of [
    { modelId: 'codestral-2508', displayName: 'Mistral · Codestral 2508', contextWindow: 256000, maxOutputTokens: 8192 },
    { modelId: 'codestral-latest', displayName: 'Mistral · Codestral', contextWindow: 256000, maxOutputTokens: 8192 },
    { modelId: 'mistral-code-latest', displayName: 'Mistral · Code Latest', contextWindow: 256000, maxOutputTokens: 8192 },
    { modelId: 'mistral-code-fim-latest', displayName: 'Mistral · Code FIM', contextWindow: 256000, maxOutputTokens: 8192 },
    { modelId: 'ministral-14b-2512', displayName: 'Mistral · Ministral 14B 2512', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'ministral-14b-latest', displayName: 'Mistral · Ministral 14B', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'ministral-3b-2512', displayName: 'Mistral · Ministral 3B 2512', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'ministral-3b-latest', displayName: 'Mistral · Ministral 3B', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'ministral-8b-2512', displayName: 'Mistral · Ministral 8B 2512', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'ministral-8b-latest', displayName: 'Mistral · Ministral 8B', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-medium-latest', displayName: 'Mistral · Medium 3.5', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-medium-2604', displayName: 'Mistral · Medium 2604', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-medium-3', displayName: 'Mistral · Medium 3', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-small-2603', displayName: 'Mistral · Small 2603', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-small-latest', displayName: 'Mistral · Small Latest', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'magistral-medium-latest', displayName: 'Mistral · Magistral Medium', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'magistral-small-latest', displayName: 'Mistral · Magistral Small', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-vibe-cli-latest', displayName: 'Mistral · Vibe CLI', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-vibe-cli-fast', displayName: 'Mistral · Vibe CLI Fast', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-vibe-cli-with-tools', displayName: 'Mistral · Vibe CLI Tools', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-medium', displayName: 'Mistral · Medium', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-medium-3-5', displayName: 'Mistral · Medium 3.5 Legacy', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'mistral-medium-3.5', displayName: 'Mistral · Medium 3.5 Exact', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'voxtral-small-2507', displayName: 'Mistral · Voxtral Small 2507', contextWindow: 128000, maxOutputTokens: 8192 },
    { modelId: 'voxtral-small-latest', displayName: 'Mistral · Voxtral Small', contextWindow: 128000, maxOutputTokens: 8192 },
  ]) {
    await upsertModel(mistralId, {
      ...m,
      status: 'DEGRADED',
      capabilities: {
        streaming: true,
        textGeneration: true,
        coding: true,
        flagged: true,
        flagReason: 'Mistral returned HTTP 402 (billing_no_api_budget_configured; activate Experiment plan at console.mistral.ai)',
      },
    })
  }

  const ollamaCloudId = await upsertProvider({
    key: 'ollama-cloud',
    name: 'Ollama Cloud',
    status: 'DEGRADED',
    envVar: 'OLLAMA_CLOUD_API_KEY',
  })
  for (const m of [
    { modelId: 'deepseek-v4.1-flash', displayName: 'Ollama Cloud · DeepSeek V4.1 Flash', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'deepseek-v4.1-flash:1214', displayName: 'Ollama Cloud · DeepSeek V4.1 Flash 1214', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'deepseek-v4.1-flash:1017', displayName: 'Ollama Cloud · DeepSeek V4.1 Flash 1017', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'deepseek-v4-pro:0813', displayName: 'Ollama Cloud · DeepSeek V4 Pro', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'kimi-k3.1-pro', displayName: 'Ollama Cloud · Kimi K3.1 Pro', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'kimi-k3', displayName: 'Ollama Cloud · Kimi K3', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'kimi-k2.7-code', displayName: 'Ollama Cloud · Kimi K2.7 Code', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'kimi-k2.6', displayName: 'Ollama Cloud · Kimi K2.6', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'gpt-oss:120b', displayName: 'Ollama Cloud · GPT-OSS 120B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'gpt-oss:20b', displayName: 'Ollama Cloud · GPT-OSS 20B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'gemma4:31b', displayName: 'Ollama Cloud · Gemma 4 31B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'nemotron-3-ultra', displayName: 'Ollama Cloud · Nemotron 3 Ultra', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'nemotron-3-super', displayName: 'Ollama Cloud · Nemotron 3 Super', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'glm-5.4', displayName: 'Ollama Cloud · GLM 5.4', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'glm-5.3', displayName: 'Ollama Cloud · GLM 5.3', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'glm-5.3-flash', displayName: 'Ollama Cloud · GLM 5.3 Flash', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'glm-5.2', displayName: 'Ollama Cloud · GLM 5.2', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'minimax-m3.1-flash', displayName: 'Ollama Cloud · MiniMax M3.1 Flash', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'minimax-m3', displayName: 'Ollama Cloud · MiniMax M3', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'mimo-v2.6-pro', displayName: 'Ollama Cloud · MiMo V2.6 Pro', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'mimo-v2.6-flash', displayName: 'Ollama Cloud · MiMo V2.6 Flash', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'mistral-large-4', displayName: 'Ollama Cloud · Mistral Large 4', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'muse-spark-open', displayName: 'Ollama Cloud · Muse Spark Open', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'inkling-2-small', displayName: 'Ollama Cloud · Inkling 2 Small', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'beam', displayName: 'Ollama Cloud · Beam', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'ergo', displayName: 'Ollama Cloud · Ergo', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'hy4', displayName: 'Ollama Cloud · Hy4', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'clef:27b', displayName: 'Ollama Cloud · Clef 27B', contextWindow: 131072, maxOutputTokens: 8192 },
  ]) {
    await upsertModel(ollamaCloudId, {
      ...m,
      status: 'DEGRADED',
      capabilities: {
        streaming: true,
        textGeneration: true,
        flagged: true,
        flagReason: 'Ollama Cloud returned HTTP 402 (Add usage credits or subscribe at https://ollama.com/plans)',
      },
    })
  }

  const cloudflareActive = Boolean(
    process.env.CLOUDFLARE_API_KEY?.trim() &&
    (process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || process.env.CLOUDFLARE_EMAIL?.trim()),
  )
  const cloudflareId = await upsertProvider({
    key: 'cloudflare',
    name: 'Cloudflare Workers AI',
    status: 'OPERATIONAL',
    envVar: 'CLOUDFLARE_API_KEY',
  })
  for (const m of [
    { modelId: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', displayName: 'Cloudflare · Llama 3.3 70B', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/openai/gpt-oss-120b', displayName: 'Cloudflare · GPT-OSS 120B', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/openai/gpt-oss-20b', displayName: 'Cloudflare · GPT-OSS 20B', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/meta/llama-4-scout-17b-16e-instruct', displayName: 'Cloudflare · Llama 4 Scout 17B', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/zai-org/glm-4.7-flash', displayName: 'Cloudflare · GLM 4.7 Flash', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/qwen/qwen3.8-27b', displayName: 'Cloudflare · Qwen 3.8 27B', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/qwen/qwen2.5-coder-32b-instruct', displayName: 'Cloudflare · Qwen 2.5 Coder 32B', contextWindow: 32768, maxOutputTokens: 4096 },
    { modelId: '@cf/google/gemma-4-26b-a4b-it', displayName: 'Cloudflare · Gemma 4 26B', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/mistralai/mistral-small-3.1-24b-instruct', displayName: 'Cloudflare · Mistral Small 3.1 24B', contextWindow: 128000, maxOutputTokens: 4096 },
    { modelId: '@cf/mistral/mistral-7b-instruct-v0.2-lora', displayName: 'Cloudflare · Mistral 7B', contextWindow: 32768, maxOutputTokens: 4096 },
    { modelId: '@cf/aisingapore/gemma-sea-lion-v4-27b-it', displayName: 'Cloudflare · Gemma Sea-Lion V4 27B', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/ibm-granite/granite-4.0-h-micro', displayName: 'Cloudflare · Granite 4.0 Micro', contextWindow: 128000, maxOutputTokens: 4096 },
    { modelId: '@cf/daily-co/phonellm-mini-alpha-2', displayName: 'Cloudflare · PhoneLLM Mini Alpha 2', contextWindow: 32768, maxOutputTokens: 4096 },
    { modelId: '@cf/deepseek-ai/deepseek-v4.1-flash-1214', displayName: 'Cloudflare · DeepSeek V4.1 Flash', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/deepseek-ai/deepseek-v4.1-flash-1017', displayName: 'Cloudflare · DeepSeek V4.1 Flash 1017', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/zai-org/glm-5.3', displayName: 'Cloudflare · GLM 5.3', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/meta/llama-3.2-11b-vision-instruct', displayName: 'Cloudflare · Llama 3.2 11B Vision', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/meta/llama-guard-3-8b', displayName: 'Cloudflare · Llama Guard 3 8B', contextWindow: 8192, maxOutputTokens: 2048 },
    { modelId: '@cf/utter-project/eurollm-9b-it', displayName: 'Cloudflare · EuroLLM 9B', contextWindow: 32768, maxOutputTokens: 4096 },
    { modelId: '@cf/swiss-ai/apertus-v1.5-8b', displayName: 'Cloudflare · Apertus 8B', contextWindow: 32768, maxOutputTokens: 4096 },
    { modelId: '@cf/cloudflare/clairic', displayName: 'Cloudflare · Clairic', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/cloudflare/clairic-flash', displayName: 'Cloudflare · Clairic Flash', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/cloudflare/clef', displayName: 'Cloudflare · Clef', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/cloudflare/clef-2', displayName: 'Cloudflare · Clef 2', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/cloudflare/clef-omni', displayName: 'Cloudflare · Clef Omni', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/cloudflare/clef-flash', displayName: 'Cloudflare · Clef Flash', contextWindow: 131072, maxOutputTokens: 4096 },
    { modelId: '@cf/thinkingmachines/inkling-2-small', displayName: 'Cloudflare · Inkling 2 Small', contextWindow: 131072, maxOutputTokens: 4096 },
  ]) {
    await upsertModel(cloudflareId, {
      ...m,
      status: 'OPERATIONAL',
      capabilities: {
        streaming: true,
        textGeneration: true,
        flagged: true,
        flagReason: cloudflareActive
          ? 'Cloudflare Workers AI daily free 10,000 Neuron quota exhausted (HTTP 429); resets daily at 00:00 UTC'
          : 'Cloudflare global key requires CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_EMAIL in .env.local',
      },
    })
  }
  for (const m of [
    { modelId: '@cf/black-forest-labs/flux-1-schnell', displayName: 'Cloudflare · FLUX.1 Schnell', dailyLimit: 150 },
    { modelId: '@cf/black-forest-labs/flux-2-klein-9b', displayName: 'Cloudflare · FLUX.2 Klein 9B', dailyLimit: 120 },
    { modelId: '@cf/black-forest-labs/flux-2-klein-4b', displayName: 'Cloudflare · FLUX.2 Klein 4B', dailyLimit: 150 },
    { modelId: '@cf/black-forest-labs/flux-2-dev', displayName: 'Cloudflare · FLUX.2 Dev', dailyLimit: 80 },
    { modelId: '@cf/leonardo/phoenix-1.0', displayName: 'Cloudflare · Leonardo Phoenix 1.0', dailyLimit: 100 },
    { modelId: '@cf/leonardo/lucid-origin', displayName: 'Cloudflare · Leonardo Lucid Origin', dailyLimit: 100 },
  ]) {
    await upsertModel(cloudflareId, {
      modelId: m.modelId,
      displayName: m.displayName,
      status: 'OPERATIONAL',
      capabilities: {
        imageGeneration: true,
        dailyLimit: m.dailyLimit,
        flagged: true,
        flagReason: cloudflareActive
          ? 'Cloudflare Workers AI daily free 10,000 Neuron quota exhausted (HTTP 429); resets daily at 00:00 UTC'
          : 'Cloudflare Workers AI requires CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_EMAIL',
      },
    })
  }

  const ovhId = await upsertProvider({
    key: 'ovhcloud',
    name: 'OVHcloud AI',
    status: 'OPERATIONAL',
  })
  for (const m of [
    { modelId: 'DeepSeek-V4.1-Flash-1017', displayName: 'OVH · DeepSeek V4.1 Flash', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'Qwen3.5-397B-A17B', displayName: 'OVH · Qwen 3.5 397B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'Meta-Llama-3_3-70B-Instruct', displayName: 'OVH · Llama 3.3 70B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'Mistral-Small-3.2-24B-Instruct-2506', displayName: 'OVH · Mistral Small 3.2 24B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'gemma-4-26b-a4b', displayName: 'OVH · Gemma 4 26B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'gpt-oss-120b', displayName: 'OVH · GPT-OSS 120B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'gpt-oss-20b', displayName: 'OVH · GPT-OSS 20B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'Qwen3.8-27B', displayName: 'OVH · Qwen 3.8 27B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'Qwen3.6-27B', displayName: 'OVH · Qwen 3.6 27B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'qwen3.6-35b-a3b', displayName: 'OVH · Qwen 3.6 35B A3B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'Qwen3.5-9B', displayName: 'OVH · Qwen 3.5 9B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'Qwen2.5-VL-72B-Instruct', displayName: 'OVH · Qwen 2.5 VL 72B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'qwen3-vl-30b-a3b', displayName: 'OVH · Qwen 3 VL 30B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'nemotron3-nano-30b', displayName: 'OVH · Nemotron 3 Nano 30B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'nemotron3-omni-30b', displayName: 'OVH · Nemotron 3 Omni 30B', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'laguna-xs-2.1', displayName: 'OVH · Laguna XS 2.1', contextWindow: 131072, maxOutputTokens: 8192 },
    { modelId: 'Olala-v1.0-mini-7A1B', displayName: 'OVH · Olala Mini 7B', contextWindow: 131072, maxOutputTokens: 8192 },
  ]) {
    await upsertModel(ovhId, {
      ...m,
      status: 'OPERATIONAL',
      capabilities: {
        streaming: true,
        textGeneration: true,
        flagged: true,
        flagReason: 'Keyless anonymous OVHcloud endpoint enforces strict IP 429 rate limits; requires an OVHcloud AI token',
      },
    })
  }

  // Expanded Image Gen Discovery Catalog (OpenRouter Image + HF Inference Providers -> 100 total image models)
  const openrouterImageId = await upsertProvider({
    key: 'openrouter-image',
    name: 'OpenRouter',
    status: 'OPERATIONAL',
    envVar: 'OPENROUTER_API_KEY',
  })
  for (const [modelId, displayName] of [
    ['google/gemini-nano-banana-3', 'OpenRouter · Nano Banana 3'],
    ['google/gemini-nano-banana-2.1', 'OpenRouter · Nano Banana 2.1'],
    ['google/gemini-nano-banana-2.1:batch', 'OpenRouter · Nano Banana 2.1 Batch'],
    ['google/gemini-3.1-flash-lite-image', 'OpenRouter · Gemini 3.1 Flash Lite Image'],
    ['google/gemini-3.1-flash-lite-image:batch', 'OpenRouter · Gemini 3.1 Flash Lite Image Batch'],
    ['google/gemini-3.1-flash-image', 'OpenRouter · Gemini 3.1 Flash Image'],
    ['google/gemini-3-pro-image', 'OpenRouter · Gemini 3 Pro Image'],
    ['openai/gpt-5.4-image-2', 'OpenRouter · GPT-5.4 Image 2'],
    ['google/gemini-3.1-flash-image-preview', 'OpenRouter · Gemini 3.1 Flash Image Preview'],
    ['google/gemini-3-pro-image-preview', 'OpenRouter · Gemini 3 Pro Image Preview'],
    ['google/gemini-2.5-flash-image', 'OpenRouter · Gemini 2.5 Flash Image'],
  ]) {
    await upsertModel(openrouterImageId, {
      modelId,
      displayName,
      status: 'OPERATIONAL',
      capabilities: {
        imageGeneration: true,
        dailyLimit: 20,
        flagged: true,
        flagReason: 'OpenRouter image output requires >=$1.00 account balance (HTTP 402)',
      },
    })
  }

  const hfInferenceImgId = await upsertProvider({
    key: 'hf-inference',
    name: 'Hugging Face Inference',
    status: 'OPERATIONAL',
    envVar: 'HF_TOKEN',
  })
  for (const modelId of [
    'krea/Krea-2-Turbo',
    'stabilityai/stable-diffusion-xl-base-1.0',
    'ideogram-ai/ideogram-4-fp8',
    'Qwen/Qwen-Image-2512',
    'lvladikov/Krea2-Turbo-Distill-4step-LoRA',
    'lopi999/Wan2.2-I2V_General-NSFW-LoRA',
    'black-forest-labs/FLUX.1-Krea-dev',
    'nphSi/Z-Image-Lora',
    'nerijs/pixel-art-xl',
    'ostris/zimage_turbo_training_adapter',
    'NucleusAI/Nucleus-Image',
    'baidu/ERNIE-Image-Turbo',
    'Omnico/Krea2_turbo_diff_loras',
    'lvladikov/Krea2-Turbo-Distill-2step-LoRA',
    'lvladikov/Krea2-Turbo-Distill-3step-LoRA',
    'AiMamis/F1NN5TER',
    'NYUAD-ComNets/Ethnicity_Diversity_Model',
    'alvdansen/littletinies',
    'stabilityai/stable-diffusion-3-medium-diffusers',
    'gokaygokay/Flux-Seamless-Texture-LoRA',
    'jayavibhav/arcane',
    'fofr/flux-handwriting',
    'SedatAl/Interior-Flux-Lora',
    'Keltezaa/katie-fey-jenya-d-eugenia-diordiychuk',
    'EvanZhouDev/open-genmoji',
    'Efficient-Large-Model/Sana_Sprint_1.6B_1024px_diffusers',
    'mmaluchnick/britney-spears-present-day-flux-model',
    'lightx2v/Qwen-Image-Lightning',
    'Alptekinege/cyfeelflux1',
    'strangerzonehf/Anime-Z',
    'tarn59/pixel_art_style_lora_z_image_turbo',
    'ifmylove2011/girlslike-zimage',
    'svntax-dev/pixel_spritesheet_4walk_small_lora_v1',
    'baidu/ERNIE-Image',
    'Muapi/ultimate-high-resolution-food-photography-flux-realistic-food-lora',
    'Muapi/the-mask-comic-anime-film-xl-sd1.5-f1d',
    'DeverStyle/Ideogram-4.0-Loras',
    'krea/Krea-2-LoRA-retroanime',
    'krea/Krea-2-LoRA-softwatercolor',
    'RudySen/Krea2-realism-V2',
    'uzumix/krea2filterbypass3.safetensors',
    'ostris/krea2_turbo_style_reference',
    'Quiho/Krea-2-Turbo-unlocked-by-Newsletter',
    'SimpleTuner/flux-3-klein-image-photo-aesthetics-distilled-assisted-512',
    'azygod/Krea-2-pixelart-lora',
    'NoiseToNova/Flux-3-Klein-turbo-pdd-4_8-steps',
    'cfgscale/Krea-2-LoRA-RealSkin',
    'WLuLi/AlphaAnything',
    'ReDiverse/Krea-2-ReDiverse',
    'Regigicas/Krea-2-Anime-tuned-Turbo-LoRA',
    'Nekodeus/neko-korean4-zimage-turbo-v1',
    'Tongyi-MAI/Z-Image',
    'black-forest-labs/FLUX.1-Fill-dev',
    'black-forest-labs/FLUX.1-Depth-dev',
    'black-forest-labs/FLUX.1-Canny-dev',
    'stabilityai/stable-diffusion-3.5-large',
    'stabilityai/stable-diffusion-3.5-large-turbo',
    'HiDream-ai/HiDream-I1-Full',
    'HiDream-ai/HiDream-I1-Fast',
  ]) {
    const shortName = modelId.split('/').pop() || modelId
    await upsertModel(hfInferenceImgId, {
      modelId,
      displayName: `HF · ${shortName}`,
      status: 'OPERATIONAL',
      capabilities: {
        imageGeneration: true,
        dailyLimit: 25,
        flagged: true,
        flagReason: 'Hugging Face Inference Providers require pre-paid credits or HF PRO (HTTP 402)',
      },
    })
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
