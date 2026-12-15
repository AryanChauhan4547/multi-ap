import { NextResponse } from 'next/server'
import { Prisma } from '@/generated/prisma/client'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { modelPricingSchema } from '@/lib/model-pricing-policy'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit } from '@/lib/rate-limit'
import { invalidateModelCatalogCache } from '@/lib/server-cache'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function PATCH(request: Request, context: { params: Promise<{ modelId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isOwnerAccount(user)) return NextResponse.json({ error: 'Owner access required.' }, { status: 403 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const rl = (await consumeRateLimit('admin-model-pricing', user.id, 60, 3600)) as { status: string } | boolean
  if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
    const limited = (typeof rl === 'boolean' ? !rl : rl.status === 'limited')
    invalidateModelCatalogCache()
  return NextResponse.json({ error: limited ? 'Model pricing update limit reached.' : 'Rate limiting unavailable.' }, { status: limited ? 429 : 503 })
  }

  const { modelId } = await context.params
  if (!modelId || modelId.length > 64) return NextResponse.json({ error: 'Model not found.' }, { status: 404 })
  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return NextResponse.json({ error: body.reason === 'too_large' ? 'Request is too large.' : 'Invalid request body.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  const parsed = modelPricingSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide non-negative input and output prices with at most six decimal places, or null when unknown.' }, { status: 400 })

  const db = getPrisma()
  const model = await db.aIModel.findUnique({
    where: { id: modelId },
    select: { id: true, providerModelId: true, provider: { select: { key: true, costCurrency: true } } },
  })
  if (!model) return NextResponse.json({ error: 'Model not found.' }, { status: 404 })

  const inputPricePerMTok = parsed.data.inputPricePerMTok === null ? null : new Prisma.Decimal(parsed.data.inputPricePerMTok)
  const outputPricePerMTok = parsed.data.outputPricePerMTok === null ? null : new Prisma.Decimal(parsed.data.outputPricePerMTok)
  try {
    await db.$transaction(async (tx) => {
      await tx.aIModel.update({ where: { id: model.id }, data: { inputPricePerMTok, outputPricePerMTok } })
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'AI_MODEL_PRICING_UPDATED',
          targetType: 'ai_model',
          targetId: model.id,
          metadata: {
            provider: model.provider.key,
            modelId: model.providerModelId,
            inputPricePerMTok: parsed.data.inputPricePerMTok,
            outputPricePerMTok: parsed.data.outputPricePerMTok,
            currency: model.provider.costCurrency,
          },
        },
      })
    })
  } catch {
    invalidateModelCatalogCache()
  return NextResponse.json({ error: 'Could not save model pricing.' }, { status: 503 })
  }
  invalidateModelCatalogCache()
  return NextResponse.json({
    modelId: model.id,
    inputPricePerMTok: parsed.data.inputPricePerMTok,
    outputPricePerMTok: parsed.data.outputPricePerMTok,
    currency: model.provider.costCurrency,
  }, { headers: { 'cache-control': 'no-store' } })
}
