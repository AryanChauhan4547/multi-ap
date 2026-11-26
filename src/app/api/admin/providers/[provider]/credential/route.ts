import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { encryptProviderCredential } from '@/lib/providers/credential-crypto'
import { getProviderCredentialEnvironmentKey } from '@/lib/providers'
import { hasEnvironmentProviderCredential } from '@/lib/providers/provider-config'
import { TEXT_PROVIDER_KEYS, type TextProviderKey } from '@/lib/providers/types'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const providerNames: Record<TextProviderKey, string> = {
  freellmapi: 'FreeLLMAPI · Free routes',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Google Gemini',
  xai: 'xAI',
  deepseek: 'DeepSeek',
  alibaba: 'Alibaba Cloud Model Studio',
  openrouter: 'OpenRouter',
  mistral: 'Mistral AI',
  cohere: 'Cohere',
  perplexity: 'Perplexity',
  moonshot: 'Moonshot AI (Kimi)',
  groq: 'Groq',
  bedrock: 'Amazon Bedrock',
  ollama: 'Ollama (local)',
  llama: 'Llama (local)',
  replicate: 'Replicate',
  meshapi: 'MeshAPI',
}
const bodySchema = z.object({ credential: z.string().min(8).max(4096) }).strict()
const MAX_BODY_BYTES = 8192

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'cache-control': 'no-store' } })
}

async function authorize(request: Request, provider: string) {
  if (!(TEXT_PROVIDER_KEYS as readonly string[]).includes(provider)) return { response: jsonError('Provider credential management is not supported.', 404) } as const
  const user = await getCurrentUser()
  if (!user) return { response: jsonError('Authentication required.', 401) } as const
  if (!isOwnerAccount(user)) return { response: jsonError('Owner access required.', 403) } as const
  if (!isTrustedSameOrigin(request)) return { response: jsonError('Request origin rejected.', 403) } as const
  if (provider === 'bedrock') return { response: jsonError('Amazon Bedrock uses the AWS IAM credential chain and does not accept API keys here.', 409) } as const
  if (!(await consumeRateLimit(`admin-provider-credential-${provider}`, user.id, 10, 3600))) {
    return { response: jsonError('Provider credential update limit reached.', 429) } as const
  }
  const keyName = getProviderCredentialEnvironmentKey(provider)
  if (keyName && hasEnvironmentProviderCredential(provider)) {
    return { response: jsonError('This provider credential is managed by the deployment environment.', 409) } as const
  }
  return { user, provider: provider as TextProviderKey } as const
}

export async function PUT(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params
  const authorized = await authorize(request, provider)
  if ('response' in authorized) return authorized.response

  const payload = await readBoundedJsonRequest(request, MAX_BODY_BYTES)
  if (!payload.ok) return jsonError(payload.reason === 'too_large' ? 'Credential request is too large.' : 'Invalid credential request.', payload.reason === 'too_large' ? 413 : 400)
  const parsed = bodySchema.safeParse(payload.value)
  if (!parsed.success) return jsonError('Provide a valid provider credential.', 400)
  const encryptionKey = process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY
  if (!encryptionKey) return jsonError('Provider credential encryption is not configured.', 503)

  let encryptedCredential: string
  try {
    encryptedCredential = encryptProviderCredential(parsed.data.credential, encryptionKey)
  } catch {
    return jsonError('Provider credential encryption is not configured correctly.', 503)
  }

  const db = getPrisma()
  try {
    await db.$transaction(async (tx) => {
      const existing = await tx.provider.findUnique({ where: { key: authorized.provider }, select: { id: true, status: true } })
      const providerRecord = existing
        ? await tx.provider.update({
          where: { id: existing.id },
          data: {
            encryptedCredential,
            ...(existing.status !== 'DISABLED' ? { status: 'CONFIGURED_UNVERIFIED' as const } : {}),
          },
          select: { id: true },
        })
        : await tx.provider.create({
          data: { key: authorized.provider, name: providerNames[authorized.provider], encryptedCredential, status: 'CONFIGURED_UNVERIFIED' },
          select: { id: true },
        })

      await tx.aIModel.updateMany({
        where: { providerId: providerRecord.id, status: { not: 'DISABLED' } },
        data: { status: 'CONFIGURED_UNVERIFIED' },
      })
      await tx.auditLog.create({
        data: {
          actorId: authorized.user.id,
          action: 'PROVIDER_CREDENTIAL_UPDATED',
          targetType: 'provider',
          targetId: providerRecord.id,
          metadata: { provider: authorized.provider },
        },
      })
    })
  } catch {
    return jsonError('Could not save the provider credential.', 503)
  }

  return NextResponse.json({ provider: authorized.provider, credentialConfigured: true }, { headers: { 'cache-control': 'no-store' } })
}

export async function DELETE(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params
  const authorized = await authorize(request, provider)
  if ('response' in authorized) return authorized.response

  const db = getPrisma()
  try {
    await db.$transaction(async (tx) => {
      const existing = await tx.provider.findUnique({ where: { key: authorized.provider }, select: { id: true, status: true } })
      if (existing) {
        await tx.provider.update({
          where: { id: existing.id },
          data: { encryptedCredential: null, ...(existing.status !== 'DISABLED' ? { status: 'NOT_CONFIGURED' as const } : {}) },
        })
        await tx.aIModel.updateMany({
          where: { providerId: existing.id, status: { not: 'DISABLED' } },
          data: { status: 'NOT_CONFIGURED' },
        })
        await tx.auditLog.create({
          data: {
            actorId: authorized.user.id,
            action: 'PROVIDER_CREDENTIAL_REMOVED',
            targetType: 'provider',
            targetId: existing.id,
            metadata: { provider: authorized.provider },
          },
        })
      }
    })
  } catch {
    return jsonError('Could not remove the provider credential.', 503)
  }

  return NextResponse.json({ provider: authorized.provider, credentialConfigured: false }, { headers: { 'cache-control': 'no-store' } })
}
