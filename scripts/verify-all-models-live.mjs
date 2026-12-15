import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { Pool } from 'pg'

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

async function testChatModel(providerKey, modelId) {
  const t0 = Date.now()
  try {
    if (providerKey === 'gemini') {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: 'Say OK' }] }], generationConfig: { maxOutputTokens: 16 } }),
          signal: AbortSignal.timeout(18_000),
        },
      )
      const txt = await r.text()
      return { ok: r.ok && txt.includes('candidates'), status: r.status, ms: Date.now() - t0, err: r.ok ? '' : txt.slice(0, 100) }
    }
    if (providerKey === 'cohere') {
      const r = await fetch('https://api.cohere.com/v2/chat', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.COHERE_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelId, messages: [{ role: 'user', content: 'Say OK' }], max_tokens: 16 }),
        signal: AbortSignal.timeout(18_000),
      })
      const txt = await r.text()
      return { ok: r.ok && txt.includes('message'), status: r.status, ms: Date.now() - t0, err: r.ok ? '' : txt.slice(0, 100) }
    }
    const endpointMap = {
      groq: ['https://api.groq.com/openai/v1/chat/completions', process.env.GROQ_API_KEY],
      openrouter: ['https://openrouter.ai/api/v1/chat/completions', process.env.OPENROUTER_API_KEY],
      nvidia: ['https://integrate.api.nvidia.com/v1/chat/completions', process.env.NVIDIA_API_KEY],
    }
    const entry = endpointMap[providerKey]
    if (!entry) return { ok: false, status: 0, ms: 0, err: `Unsupported test provider ${providerKey}` }
    const [url, apiKey] = entry
    const r = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelId, messages: [{ role: 'user', content: 'Say OK' }], max_tokens: 16 }),
      signal: AbortSignal.timeout(20_000),
    })
    const txt = await r.text()
    return { ok: r.ok && txt.includes('choices'), status: r.status, ms: Date.now() - t0, err: r.ok ? '' : txt.slice(0, 100) }
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - t0, err: e.message.slice(0, 100) }
  }
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 })
const { rows } = await pool.query(
  `SELECT m.id, p.key AS provider_key, m.provider_model_id, m.display_name, m.capabilities
     FROM ai_models m
     JOIN providers p ON p.id = m.provider_id
    WHERE m.status = 'OPERATIONAL' AND p.status = 'OPERATIONAL'
    ORDER BY p.key, m.display_name`,
)

const chatRows = rows.filter((r) => !r.capabilities?.imageGeneration)
const imgRows = rows.filter((r) => r.capabilities?.imageGeneration === true)

console.log(`Testing ${chatRows.length} operational chat models one-by-one (with 1 retry on transient 429/503)...`)
let pass = 0
let fail = 0

// Run per-provider sequentially with tiny spacing to avoid self-inflicted RPM bursts
const byProvider = new Map()
for (const r of chatRows) {
  if (!byProvider.has(r.provider_key)) byProvider.set(r.provider_key, [])
  byProvider.get(r.provider_key).push(r)
}

await Promise.all(
  [...byProvider.entries()].map(async ([providerKey, list]) => {
    for (const item of list) {
      let res = await testChatModel(providerKey, item.provider_model_id)
      if (!res.ok && (res.status === 429 || res.status === 503 || res.status === 0)) {
        await new Promise((r) => setTimeout(r, 1800))
        res = await testChatModel(providerKey, item.provider_model_id)
      }
      if (res.ok) {
        pass += 1
        console.log(`  [PASS ${res.ms}ms] ${providerKey}:${item.provider_model_id} (${item.display_name})`)
      } else {
        fail += 1
        console.log(`  [FAIL HTTP ${res.status}] ${providerKey}:${item.provider_model_id} -> ${res.err}`)
      }
      await new Promise((r) => setTimeout(r, 250))
    }
  }),
)

console.log(`\nChat verification summary: ${pass} PASSED, ${fail} FAILED out of ${chatRows.length}.`)
console.log(`Operational image models in DB (${imgRows.length}):`, imgRows.map((r) => `${r.provider_key}:${r.provider_model_id} (${r.display_name})`))
await pool.end()
