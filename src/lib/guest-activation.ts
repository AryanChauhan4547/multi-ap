import 'server-only'
import type { PrismaClient } from '@/generated/prisma/client'
import type { GuestPolicy } from '@/lib/guest-policy'
import { isAllowedChatModel, requiresTrainingConsent } from '@/lib/flagship-models'
import { isTextProviderConfigured } from '@/lib/providers'
import { supportsTextStreaming } from '@/lib/model-capabilities'

export async function validateGuestActivation(db: PrismaClient, policy: GuestPolicy) {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (process.env.TRUSTED_PROXY !== 'true' || (process.env.TRUSTED_PROXY_SECRET?.length ?? 0) < 32 || !secret || secret.length < 32) throw new Error('GUEST_ACTIVATION_INGRESS')
  const models = await db.aIModel.findMany({ where: { id: { in: policy.modelIds }, status: 'OPERATIONAL', inputPricePerMTok: { not: null }, outputPricePerMTok: { not: null }, contextWindow: { gte: policy.maxInputTokens + policy.maxOutputTokens }, maxOutputTokens: { gte: policy.maxOutputTokens }, provider: { status: 'OPERATIONAL', costCurrency: 'USD' } }, select: { id: true, providerModelId: true, capabilities: true, provider: { select: { key: true } } } })
  if (models.length !== policy.modelIds.length) throw new Error('GUEST_ACTIVATION_MODELS')
  for (const model of models) if (!isAllowedChatModel(model.provider.key, model.providerModelId) || requiresTrainingConsent(model.provider.key, model.providerModelId) || !supportsTextStreaming(model.capabilities) || !await isTextProviderConfigured(model.provider.key)) throw new Error('GUEST_ACTIVATION_CAPABILITIES')
}
