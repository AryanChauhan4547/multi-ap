import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit } from '@/lib/rate-limit'
import { getPrisma } from '@/lib/prisma'
import { getTextProvider, isTextProviderConfigured } from '@/lib/providers'
import { consumeProviderEventStream } from '@/lib/providers/sse'
import { TEXT_PROVIDER_KEYS, type TextProviderKey } from '@/lib/providers/types'
import { hasPlatformAccess, isChatModelEntitled, isOwnerAccount } from '@/lib/access-control'
import {
  compilePrompt,
  computePromptDiff,
  containsCredentialLikeText,
  diagnosePrompt,
  estimateTokens,
  evaluatePrompt,
  repairCompiledPrompt,
} from '@/lib/prompt-intelligence'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const WORKSPACES = [
  'chat',
  'compare',
  'research',
  'online-search',
  'browser',
  'image',
  'coding',
  'app-builder',
  'live-preview',
  'workflows',
  'projects',
  'knowledge',
  'data-lab',
  'agents',
] as const

const MODES = [
  'auto',
  'generate',
  'enhance',
  'debug',
  'compress',
  'convert',
  'reverse',
  'variations',
  'design',
  'motion',
] as const

const FAMILIES = [
  'general',
  'openai',
  'anthropic',
  'gemini',
  'local-ollama',
  'image-diffusion',
  'coding-agent',
] as const

const STRATEGIES = [
  'auto',
  'concise',
  'structured',
  'analytical',
  'creative',
  'technical',
  'minimal',
] as const

const requestSchema = z.object({
  action: z.enum(['compile', 'test']).default('compile'),
  prompt: z.string().trim().min(1).max(12000),
  workspace: z.enum(WORKSPACES).optional(),
  mode: z.enum(MODES).optional(),
  targetFamily: z.enum(FAMILIES).optional(),
  strategy: z.enum(STRATEGIES).optional(),
  rawMode: z.boolean().optional(),
  translateToEnglish: z.boolean().optional(),
  useLiveModel: z.boolean().optional(),
  modelId: z.string().min(1).max(128).optional(),
  optimizerModelId: z.string().min(1).max(128).optional(),
  targetModelId: z.string().min(1).max(128).optional(),
  variables: z.record(z.string(), z.string().max(1000)).optional(),
  context: z
    .object({
      previousOutput: z.string().max(4000).optional(),
      selectedFile: z.string().max(500).optional(),
      errorText: z.string().max(2000).optional(),
      runtimeState: z.string().max(1000).optional(),
      referenceExample: z.string().max(4000).optional(),
      domainNotes: z.string().max(2000).optional(),
    })
    .optional(),
})

const OLLAMA_LOCAL_BASE = 'http://127.0.0.1:11434'

async function probeLocalOllamaModels(): Promise<string[]> {
  try {
    const res = await fetch(`${OLLAMA_LOCAL_BASE}/api/tags`, {
      signal: AbortSignal.timeout(1500),
      cache: 'no-store',
    })
    if (!res.ok) return []
    const json = (await res.json()) as { models?: Array<{ name?: string }> }
    return (json.models ?? [])
      .map((m) => (typeof m.name === 'string' ? m.name.trim() : ''))
      .filter(Boolean)
  } catch {
    return []
  }
}

async function callLocalOllamaDirect(
  modelName: string,
  systemInstruction: string,
  userContent: string,
  parentSignal: AbortSignal,
  maxTokens = 520,
): Promise<string | null> {
  try {
    const signal = AbortSignal.any([parentSignal, AbortSignal.timeout(45000)])
    const messages = systemInstruction
      ? [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userContent },
        ]
      : [{ role: 'user', content: userContent }]
    const res = await fetch(`${OLLAMA_LOCAL_BASE}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal,
      body: JSON.stringify({
        model: modelName,
        stream: false,
        think: false,
        options: { num_predict: maxTokens, temperature: 0.2 },
        messages,
      }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { message?: { content?: string }; response?: string }
    return data.message?.content?.trim() || data.response?.trim() || null
  } catch {
    return null
  }
}

const NON_TEXT_MODEL_RE = /(?:z-image|flux|sdxl|stable-diffusion|dall-e|imagen|midjourney|embed|embedding|whisper|tts)/i

function isTextCapableModel(providerKey: string, providerModelId: string, displayName = ''): boolean {
  if (!(TEXT_PROVIDER_KEYS as readonly string[]).includes(providerKey)) return false
  return !NON_TEXT_MODEL_RE.test(`${providerModelId} ${displayName}`)
}

function getOllamaPriority(providerKey: string, providerModelId: string): number {
  if (providerKey !== 'ollama') return 2
  if (providerModelId.toLowerCase() === 'qwen3.5:4b') return 0
  return 1
}

function prioritizeLocalOllamaNames(names: string[]): string[] {
  return names
    .filter((name) => !NON_TEXT_MODEL_RE.test(name))
    .sort((a, b) => {
      const aPref = a.toLowerCase() === 'qwen3.5:4b' ? 0 : 1
      const bPref = b.toLowerCase() === 'qwen3.5:4b' ? 0 : 1
      return aPref - bPref
    })
}

function parseEngineeredOutput(raw: string): { engineeredPrompt: string; improvements: string[] } {
  const stripped = raw.replace(/^```(?:json|markdown|text)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim()
  const jsonStart = stripped.indexOf('{')
  const jsonEnd = stripped.lastIndexOf('}')
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(stripped.slice(jsonStart, jsonEnd + 1)) as {
        engineeredPrompt?: unknown
        prompt?: unknown
        improvements?: unknown
      }
      const promptText =
        typeof parsed.engineeredPrompt === 'string'
          ? parsed.engineeredPrompt.trim()
          : typeof parsed.prompt === 'string'
            ? parsed.prompt.trim()
            : ''
      if (promptText) {
        const improvements = Array.isArray(parsed.improvements)
          ? parsed.improvements.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 6)
          : []
        return { engineeredPrompt: promptText, improvements }
      }
    } catch {
      // Fall back to plain cleaned text
    }
  }
  return { engineeredPrompt: stripped, improvements: [] }
}

function inferModelFamily(providerKey: string, providerModelId: string): string {
  const lower = `${providerKey}:${providerModelId}`.toLowerCase()
  if (lower.includes('anthropic') || lower.includes('claude')) return 'anthropic'
  if (lower.includes('openai') || lower.includes('gpt') || lower.includes('o1') || lower.includes('o3')) return 'openai'
  if (lower.includes('gemini') || lower.includes('google')) return 'gemini'
  if (lower.includes('ollama') || lower.includes('qwen') || lower.includes('llama') || lower.includes('mistral') || lower.includes('deepseek')) return 'local-ollama'
  return 'general'
}

/**
 * Capability-driven model registry for AI Studio.
 * Discovers actual configured operational models from DB + provider configuration
 * and separates Optimizer Model candidates from Target Model candidates.
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  const db = getPrisma()
  const models = await db.aIModel.findMany({
    where: {
      status: 'OPERATIONAL',
      provider: { status: 'OPERATIONAL' },
    },
    include: { provider: { select: { key: true, name: true } } },
    orderBy: [{ provider: { key: 'asc' } }, { displayName: 'asc' }],
  })

  const owner = isOwnerAccount(user)
  const entitlements = user.subscriptions[0]?.plan.featureEntitlements
  const registry = []

  for (const m of models) {
    const isTextProvider = (TEXT_PROVIDER_KEYS as readonly string[]).includes(m.provider.key)
    const configured = isTextProvider ? await isTextProviderConfigured(m.provider.key) : false
    const textCapable = isTextCapableModel(m.provider.key, m.providerModelId, m.displayName)
    if (!textCapable || !configured) continue

    const entitled = owner || isChatModelEntitled(entitlements, `${m.provider.key}:${m.providerModelId}`)
    if (!entitled) continue

    const family = inferModelFamily(m.provider.key, m.providerModelId)
    registry.push({
      id: m.id,
      displayName: m.displayName,
      providerKey: m.provider.key,
      providerName: m.provider.name,
      providerModelId: m.providerModelId,
      family,
      configured,
      canOptimize: textCapable && configured,
      canExecuteTarget: textCapable && configured,
    })
  }

  // Always discover local Ollama text models automatically if not already registered
  const localModels = prioritizeLocalOllamaNames(await probeLocalOllamaModels())
  for (const modelName of localModels.slice(0, 6)) {
    const alreadyPresent = registry.some(
      (m) => m.providerKey === 'ollama' && m.providerModelId.toLowerCase() === modelName.toLowerCase(),
    )
    if (alreadyPresent) continue
    registry.push({
      id: `local-ollama:${modelName}`,
      displayName: `${modelName} (Local Ollama)`,
      providerKey: 'ollama',
      providerName: 'Local Ollama',
      providerModelId: modelName,
      family: 'local-ollama',
      configured: true,
      canOptimize: true,
      canExecuteTarget: true,
    })
  }

  registry.sort((a, b) => {
    const pa = getOllamaPriority(a.providerKey, a.providerModelId)
    const pb = getOllamaPriority(b.providerKey, b.providerModelId)
    if (pa !== pb) return pa - pb
    return a.displayName.localeCompare(b.displayName)
  })

  return NextResponse.json(
    {
      optimizerModels: registry.filter((m) => m.canOptimize),
      targetModels: registry.filter((m) => m.canExecuteTarget),
      hasLiveOptimizer: registry.some((m) => m.canOptimize),
      fallbackMode: 'deterministic-engine',
    },
    { headers: { 'cache-control': 'no-store' } },
  )
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }
  if (!isTrustedSameOrigin(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }

  const rateLimit = await consumeRateLimit('prompt-intelligence', user.id, 60, 3600)
  if (rateLimit.status === 'limited') {
    return NextResponse.json({ error: 'Too many prompt intelligence requests. Try again shortly.' }, { status: 429 })
  }
  if (rateLimit.status === 'unavailable') {
    return NextResponse.json({ error: 'Rate limiting is temporarily unavailable.' }, { status: 503 })
  }

  const body = await readBoundedJsonRequest(request, 24576)
  if (!body.ok) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = requestSchema.safeParse(body.value)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a valid prompt intelligence request.' }, { status: 400 })
  }

  const data = parsed.data

  if (data.action === 'test') {
    if (!hasPlatformAccess(user)) {
      return NextResponse.json(
        { ok: false, live: false, error: 'Live prompt testing requires active workspace access.' },
        { status: 403 },
      )
    }
    if (containsCredentialLikeText(data.prompt)) {
      return NextResponse.json(
        {
          ok: false,
          live: false,
          error: 'Prompt appears to contain credentials or tokens; remove secrets before running a live model test.',
        },
        { status: 400 },
      )
    }

    const startedAt = Date.now()
    const db = getPrisma()
    const candidates = await db.aIModel.findMany({
      where: {
        status: 'OPERATIONAL',
        provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' },
      },
      include: { provider: { select: { key: true } } },
      orderBy: { id: 'asc' },
    })

    const owner = isOwnerAccount(user)
    const entitlements = user.subscriptions[0]?.plan.featureEntitlements
    const entitled = candidates.filter(
      (m) =>
        isTextCapableModel(m.provider.key, m.providerModelId, m.displayName) &&
        (owner || isChatModelEntitled(entitlements, `${m.provider.key}:${m.providerModelId}`)),
    )

    const triedLocalOllama = new Set<string>()
    const preferredTestModelId = data.targetModelId ?? data.modelId
    if (preferredTestModelId?.startsWith('local-ollama:')) {
      const localName = preferredTestModelId.slice('local-ollama:'.length)
      triedLocalOllama.add(localName.toLowerCase())
      const localOut = await callLocalOllamaDirect(localName, '', data.prompt, request.signal, 900)
      if (localOut) {
        return NextResponse.json({
          ok: true,
          live: true,
          modelId: preferredTestModelId,
          modelLabel: `ollama:${localName}`,
          latencyMs: Date.now() - startedAt,
          promptTokensEstimate: estimateTokens(data.prompt),
          outputTokensEstimate: estimateTokens(localOut),
          output: localOut,
        })
      }
    }

    const sortedEntitled = [...entitled].sort(
      (a, b) =>
        getOllamaPriority(a.provider.key, a.providerModelId) -
        getOllamaPriority(b.provider.key, b.providerModelId),
    )

    const ordered = preferredTestModelId
      ? [
          ...sortedEntitled.filter((m) => m.id === preferredTestModelId),
          ...sortedEntitled.filter((m) => m.id !== preferredTestModelId),
        ]
      : sortedEntitled

    for (const model of ordered) {
      if (!(await isTextProviderConfigured(model.provider.key))) continue
      try {
        const key = model.provider.key as TextProviderKey
        if (key === 'ollama') {
          if (triedLocalOllama.has(model.providerModelId.toLowerCase())) continue
          triedLocalOllama.add(model.providerModelId.toLowerCase())
          const fastOut = await callLocalOllamaDirect(model.providerModelId, '', data.prompt, request.signal, 900)
          if (fastOut) {
            return NextResponse.json({
              ok: true,
              live: true,
              modelId: model.id,
              modelLabel: `ollama:${model.providerModelId}`,
              latencyMs: Date.now() - startedAt,
              promptTokensEstimate: estimateTokens(data.prompt),
              outputTokensEstimate: estimateTokens(fastOut),
              output: fastOut,
            })
          }
          continue
        }
        const provider = await getTextProvider(key)
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30000)])
        const upstream = await provider.streamText(
          model.providerModelId,
          [{ role: 'user', content: data.prompt }],
          signal,
          1024,
        )
        if (!upstream.ok) continue
        const result = await consumeProviderEventStream(key, upstream, () => {}, model.providerModelId)
        const latencyMs = Date.now() - startedAt
        return NextResponse.json({
          ok: true,
          live: true,
          modelId: model.id,
          modelLabel: `${model.provider.key}:${model.providerModelId}`,
          latencyMs,
          promptTokensEstimate: estimateTokens(data.prompt),
          outputTokensEstimate: estimateTokens(result.text),
          output: result.text,
        })
      } catch {
        // Try next operational candidate
      }
    }

    // Fallback to local Ollama if running (prioritize qwen3.5:4b, try all text-capable models)
    const localFallbackModels = prioritizeLocalOllamaNames(await probeLocalOllamaModels())
    for (const localModelName of localFallbackModels) {
      if (triedLocalOllama.has(localModelName.toLowerCase())) continue
      triedLocalOllama.add(localModelName.toLowerCase())
      const localOut = await callLocalOllamaDirect(localModelName, '', data.prompt, request.signal, 900)
      if (localOut) {
        return NextResponse.json({
          ok: true,
          live: true,
          modelId: `local-ollama:${localModelName}`,
          modelLabel: `ollama:${localModelName}`,
          latencyMs: Date.now() - startedAt,
          promptTokensEstimate: estimateTokens(data.prompt),
          outputTokensEstimate: estimateTokens(localOut),
          output: localOut,
        })
      }
    }

    return NextResponse.json(
      {
        ok: false,
        live: false,
        error: 'No operational inference model is currently reachable to execute a live prompt test.',
        latencyMs: Date.now() - startedAt,
        promptTokensEstimate: estimateTokens(data.prompt),
      },
      { status: 503 },
    )
  }

  // Deterministic compilation runs first (sub-2ms, always available)
  const compiled = compilePrompt({
    prompt: data.prompt,
    workspace: data.workspace,
    mode: data.mode,
    targetFamily: data.targetFamily,
    strategy: data.strategy,
    rawMode: data.rawMode,
    translateToEnglish: data.translateToEnglish,
    variables: data.variables,
    context: data.context,
  })

  // Never send pass-through inputs (credentials, raw mode, URLs, shell commands, literal code) to a live LLM
  if (compiled.passThrough) {
    return NextResponse.json(compiled)
  }

  const wantLiveModel = data.useLiveModel !== false
  if (!wantLiveModel || !hasPlatformAccess(user)) {
    return NextResponse.json(compiled)
  }

  const isVisualTask = compiled.workspace === 'image' || compiled.targetFamily === 'image-diffusion'
  const preserveLanguageRule = data.translateToEnglish
    ? 'Translate the prompt cleanly into clear English while preserving all user intent and details.'
    : 'CRITICAL LANGUAGE RULE: Detect the user\'s input language and requested output language (including Hindi in Devanagari, Hinglish, Spanish, French, German, Japanese, etc.). Preserve that exact language and register in your engineered prompt or explicitly instruct the target model to answer in that exact language/register. Never silently convert a Hindi, Hinglish, Spanish, French, or German prompt into generic corporate English.'

  const isStructuredCategory =
    compiled.taskCategory === 'code-assistance' ||
    compiled.taskCategory === 'research' ||
    compiled.taskCategory === 'workflow-automation' ||
    compiled.taskCategory === 'data-analysis' ||
    compiled.strategy === 'structured' ||
    compiled.strategy === 'technical' ||
    compiled.strategy === 'analytical'

  const structureRule = isStructuredCategory
    ? 'Use concise, high-signal structure (Objective, Key Requirements, Expected Output) tailored strictly to the user\'s request. Keep total length under 180 words.'
    : 'Keep the engineered prompt natural, lean, and proportional to the task (under 120 words). Do NOT force rigid corporate Role/Context/Assumptions/Constraints/Output Format headers onto creative writing, casual captions, stories, or short messages.'

  const domainNotesText = data.context?.domainNotes ?? ''
  const toneMatch = domainNotesText.match(/^Tone:\s*(.+)$/im)
  const formatMatch = domainNotesText.match(/^Output Format:\s*(.+)$/im)
  const requestedTone = toneMatch?.[1]?.trim()
  const requestedOutputFormat = formatMatch?.[1]?.trim()

  const modeDirective =
    data.mode === 'compress'
      ? 'Compression Goal: Tighten the prompt by removing filler and redundancy while preserving 100% of core requirements and constraints.'
      : data.mode === 'variations'
        ? 'Variation Goal: Produce a fresh, high-clarity phrasing that elevates specificity and structure without changing user intent.'
        : ''

  const systemInstruction = isVisualTask
    ? [
        'You are an expert AI Prompt Engineer for image generation.',
        `Strategy: ${compiled.strategy}.`,
        'Transform the brief into a vivid, art-directed image prompt with subject, composition, lighting, material detail, mood, and one NEGATIVE_PROMPT line. Keep under 120 words.',
        'Return STRICT JSON ONLY: {"engineeredPrompt": string, "improvements": string[]} (2 to 3 short bullets). No markdown fences.',
      ].join(' ')
    : [
        'You are a Senior AI Prompt Engineer.',
        `Task: ${compiled.taskCategory}. Workspace: ${compiled.workspace}. Strategy: ${compiled.strategy}.`,
        modeDirective,
        requestedTone && requestedTone.toLowerCase() !== 'neutral'
          ? `Requested Tone: ${requestedTone}.`
          : '',
        requestedOutputFormat && requestedOutputFormat.toLowerCase() !== 'auto'
          ? `Requested Output Format: ${requestedOutputFormat}.`
          : '',
        'Rewrite the user\'s raw request into a sharp, ready-to-execute prompt that preserves 100% of their original intent, audience, tone, and details.',
        preserveLanguageRule,
        structureRule,
        'ZERO HALLUCINATION RULE: Do NOT invent fake metrics, unrequested target personas, unrelated constraints, or excessive {{placeholders}} (use at most 2 placeholders only if essential data is genuinely missing).',
        'Do NOT give meta-advice — OUTPUT THE ACTUAL ENGINEERED PROMPT ITSELF ready to paste and run.',
        'Never add camera/lens terms or NEGATIVE_PROMPT to text tasks.',
        'Return STRICT JSON ONLY: {"engineeredPrompt": string, "improvements": string[]} (2 to 3 short bullets). No markdown fences.',
      ]
        .filter(Boolean)
        .join(' ')

  const userPayload = [
    `Raw User Request:\n${data.prompt}`,
    data.context?.domainNotes ? `\nAdditional Context / Notes:\n${data.context.domainNotes}` : '',
  ].join('')

  const buildLiveResponse = (rawText: string, modelLabel: string) => {
    const { engineeredPrompt, improvements } = parseEngineeredOutput(rawText)
    if (!engineeredPrompt) return null
    const repaired = repairCompiledPrompt(
      engineeredPrompt,
      compiled.workspace,
      compiled.targetFamily,
      compiled.taskCategory,
    )
    const postDiags = diagnosePrompt(
      repaired.text,
      compiled.workspace,
      compiled.targetFamily,
      data.context,
      data.prompt,
    )
    return NextResponse.json({
      ...compiled,
      optimizedPrompt: repaired.text,
      improvements,
      diagnostics: postDiags,
      repairedAutomatically: compiled.repairedAutomatically || repaired.repaired,
      diff: computePromptDiff(data.prompt, repaired.text),
      tokenEstimateAfter: estimateTokens(repaired.text),
      evaluation: evaluatePrompt(
        data.prompt,
        repaired.text,
        compiled.workspace,
        compiled.targetFamily,
        postDiags,
      ),
      validationMode: 'model-assisted' as const,
      source: 'live-model' as const,
      modelUsed: modelLabel,
      optimizerModel: modelLabel,
      targetModel: data.targetModelId ?? null,
    })
  }

  // Live-model prompt engineering (DB operational providers + local Ollama direct fallback)
  try {
    const triedLocalOllama = new Set<string>()
    const preferredOptimizerId = data.optimizerModelId ?? data.modelId
    if (preferredOptimizerId?.startsWith('local-ollama:')) {
      const localModelName = preferredOptimizerId.slice('local-ollama:'.length)
      triedLocalOllama.add(localModelName)
      const localRaw = await callLocalOllamaDirect(localModelName, systemInstruction, userPayload, request.signal, 520)
      if (localRaw) {
        const resp = buildLiveResponse(localRaw, `ollama:${localModelName}`)
        if (resp) return resp
      }
    }

    const db = getPrisma()
    const candidates = await db.aIModel.findMany({
      where: {
        status: 'OPERATIONAL',
        provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' },
      },
      include: { provider: { select: { key: true } } },
      orderBy: { id: 'asc' },
    })

    const owner = isOwnerAccount(user)
    const entitlements = user.subscriptions[0]?.plan.featureEntitlements
    const entitled = candidates.filter(
      (m) =>
        isTextCapableModel(m.provider.key, m.providerModelId, m.displayName) &&
        (owner || isChatModelEntitled(entitlements, `${m.provider.key}:${m.providerModelId}`)),
    )

    const sortedEntitled = [...entitled].sort(
      (a, b) =>
        getOllamaPriority(a.provider.key, a.providerModelId) -
        getOllamaPriority(b.provider.key, b.providerModelId),
    )

    const ordered = preferredOptimizerId
      ? [
          ...sortedEntitled.filter((m) => m.id === preferredOptimizerId),
          ...sortedEntitled.filter((m) => m.id !== preferredOptimizerId),
        ]
      : sortedEntitled

    for (const model of ordered) {
      if (!(await isTextProviderConfigured(model.provider.key))) continue
      try {
        const key = model.provider.key as TextProviderKey
        if (key === 'ollama') {
          if (triedLocalOllama.has(model.providerModelId)) continue
          triedLocalOllama.add(model.providerModelId)
          const fastRaw = await callLocalOllamaDirect(model.providerModelId, systemInstruction, userPayload, request.signal, 520)
          if (fastRaw) {
            const resp = buildLiveResponse(fastRaw, `ollama:${model.providerModelId}`)
            if (resp) return resp
          }
          continue
        }
        const provider = await getTextProvider(key)
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30000)])
        const upstream = await provider.streamText(
          model.providerModelId,
          [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: userPayload },
          ],
          signal,
          1536,
        )
        if (!upstream.ok) continue
        const streamed = await consumeProviderEventStream(key, upstream, () => {}, model.providerModelId)
        const resp = buildLiveResponse(streamed.text, `${model.provider.key}:${model.providerModelId}`)
        if (resp) return resp
      } catch {
        // Fall through to next candidate or local Ollama
      }
    }

    const localFallback = prioritizeLocalOllamaNames(await probeLocalOllamaModels())
    const untriedLocal = localFallback.find((m) => !triedLocalOllama.has(m))
    if (untriedLocal) {
      const localRaw = await callLocalOllamaDirect(untriedLocal, systemInstruction, userPayload, request.signal, 520)
      if (localRaw) {
        const resp = buildLiveResponse(localRaw, `ollama:${untriedLocal}`)
        if (resp) return resp
      }
    }
  } catch {
    // Deterministic result remains authoritative when DB/provider is unavailable
  }

  return NextResponse.json(compiled)
}
