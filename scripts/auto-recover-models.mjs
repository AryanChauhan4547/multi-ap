import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { Pool } from 'pg'

function loadEnvIfNeeded() {
  for (const file of ['.env.local', '.env']) {
    const fullPath = resolve(process.cwd(), file)
    if (!existsSync(fullPath)) continue
    for (const line of readFileSync(fullPath, 'utf8').split(/\r?\n/)) {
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

async function probeCloudflareReady() {
  const key = process.env.CLOUDFLARE_API_KEY?.trim()
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
  const email = process.env.CLOUDFLARE_EMAIL?.trim()
  if (!key || !accountId) return false
  const headers = key.startsWith('cfk_') && email
    ? { 'X-Auth-Email': email, 'X-Auth-Key': key, 'Content-Type': 'application/json' }
    : { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ messages: [{ role: 'user', content: 'OK' }], max_tokens: 4 }),
      signal: AbortSignal.timeout(10_000),
    },
  ).catch(() => null)
  return Boolean(res?.ok)
}

async function probeOpenRouterFreePool() {
  const key = process.env.OPENROUTER_API_KEY?.trim()
  if (!key) return false
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'liquid/lfm-3-1.7b:free', messages: [{ role: 'user', content: 'OK' }], max_tokens: 4 }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null)
  return Boolean(res?.ok)
}

async function probePollinationsBalance() {
  const key = process.env.POLLINATIONS_API_KEY?.trim()
  if (!key) return false
  const res = await fetch('https://gen.pollinations.ai/account/balance', {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null)
  if (!res?.ok) return false
  const data = await res.json().catch(() => ({}))
  return Number(data.balance ?? 0) > 0.01
}

async function probeProviderChat(url, key, model) {
  if (!key) return false
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages: [{ role: 'user', content: 'OK' }], max_tokens: 4 }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null)
  return Boolean(res?.ok)
}

async function probeGeminiModel(model) {
  const key = process.env.GEMINI_API_KEY?.trim()
  if (!key) return false
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'OK' }] }] }),
      signal: AbortSignal.timeout(10_000),
    },
  ).catch(() => null)
  return Boolean(res?.ok)
}

const pool = new Pool({ connectionString: databaseUrl, max: 1 })
const client = await pool.connect()

try {
  const [cfOk, orOk, pollOk, sambaOk, mistralOk, ollamaOk, gem35Ok, gem36Ok, gem4HOk, gemma26Ok, nvUltraOk, nvRivaOk, nvKimiOk] = await Promise.all([
    probeCloudflareReady(),
    probeOpenRouterFreePool(),
    probePollinationsBalance(),
    probeProviderChat('https://api.sambanova.ai/v1/chat/completions', process.env.SAMBANOVA_API_KEY?.trim(), 'Meta-Llama-3.3-70B-Instruct'),
    probeProviderChat('https://api.mistral.ai/v1/chat/completions', process.env.MISTRAL_API_KEY?.trim(), 'mistral-small-latest'),
    probeProviderChat('https://ollama.com/v1/chat/completions', process.env.OLLAMA_CLOUD_API_KEY?.trim(), 'gpt-oss:120b'),
    probeGeminiModel('gemini-3.5-flash'),
    probeGeminiModel('gemini-3.6-flash'),
    probeGeminiModel('gemini-4-hydrogen'),
    probeGeminiModel('gemma-4-26b-a4b-it'),
    probeProviderChat('https://integrate.api.nvidia.com/v1/chat/completions', process.env.NVIDIA_API_KEY?.trim(), 'nvidia/nemotron-3-ultra-550b-a55b'),
    probeProviderChat('https://integrate.api.nvidia.com/v1/chat/completions', process.env.NVIDIA_API_KEY?.trim(), 'nvidia/riva-translate-4b-instruct-v2'),
    probeProviderChat('https://integrate.api.nvidia.com/v1/chat/completions', process.env.NVIDIA_API_KEY?.trim(), 'moonshotai/kimi-k3.1-pro'),
  ])

  console.log('Live Quota Recovery Probe:', {
    cloudflare: cfOk,
    openrouterFreePool: orOk,
    pollinationsPollen: pollOk,
    sambanova: sambaOk,
    mistral: mistralOk,
    ollamaCloud: ollamaOk,
    gemini35Flash: gem35Ok,
    gemini36Flash: gem36Ok,
    gemini4Hydrogen: gem4HOk,
    gemma426B: gemma26Ok,
    nvidiaUltra550B: nvUltraOk,
    nvidiaRiva4B: nvRivaOk,
    nvidiaKimiK31: nvKimiOk,
  })

  await client.query('BEGIN')

  const updates = [
    ['cloudflare', cfOk],
    ['sambanova', sambaOk],
    ['mistral', mistralOk],
    ['ollama-cloud', ollamaOk],
  ]

  for (const [providerKey, ready] of updates) {
    if (!ready) continue
    await client.query(`UPDATE providers SET status = 'OPERATIONAL' WHERE key = $1`, [providerKey])
    await client.query(
      `UPDATE ai_models
          SET status = 'OPERATIONAL',
              capabilities = capabilities - 'flagged' - 'flagReason',
              last_verified_at = NOW()
        WHERE provider_id = (SELECT id FROM providers WHERE key = $1)`,
      [providerKey],
    )
  }

  for (const [providerKey, modelId, ready] of [
    ['gemini', 'gemini-3.5-flash', gem35Ok],
    ['gemini', 'gemini-3.6-flash', gem36Ok],
    ['gemini', 'gemini-4-hydrogen', gem4HOk],
    ['gemini', 'gemma-4-26b-a4b-it', gemma26Ok],
    ['nvidia', 'nvidia/nemotron-3-ultra-550b-a55b', nvUltraOk],
    ['nvidia', 'nvidia/riva-translate-4b-instruct-v2', nvRivaOk],
    ['nvidia', 'moonshotai/kimi-k3.1-pro', nvKimiOk],
  ]) {
    if (!ready) continue
    await client.query(
      `UPDATE ai_models
          SET status = 'OPERATIONAL',
              capabilities = capabilities - 'flagged' - 'flagReason',
              last_verified_at = NOW()
        WHERE provider_id = (SELECT id FROM providers WHERE key = $1)
          AND provider_model_id = $2`,
      [providerKey, modelId],
    )
  }

  if (orOk) {
    await client.query(
      `UPDATE ai_models
          SET status = 'OPERATIONAL',
              capabilities = capabilities - 'flagged' - 'flagReason',
              last_verified_at = NOW()
        WHERE provider_id = (SELECT id FROM providers WHERE key = 'openrouter')
          AND provider_model_id <> 'google/gemma-4-31b-it:free'`,
    )
  }

  if (pollOk) {
    await client.query(`UPDATE providers SET status = 'OPERATIONAL' WHERE key IN ('pollinations', 'pollinations-image')`)
    await client.query(
      `UPDATE ai_models
          SET status = 'OPERATIONAL',
              capabilities = capabilities - 'flagged' - 'flagReason',
              last_verified_at = NOW()
        WHERE provider_id IN (SELECT id FROM providers WHERE key IN ('pollinations', 'pollinations-image'))
          AND provider_model_id NOT IN ('mistralai/mistral-large-4', 'turbo')`,
    )
  }

  await client.query('COMMIT')
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
  await pool.end()
}

execFileSync(process.execPath, ['scripts/seed-subscription-plans.mjs'], { stdio: 'inherit' })
