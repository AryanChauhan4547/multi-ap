import 'server-only'
import { isAllowedChatModel } from './flagship-models.ts'
import type { Prisma, PrismaClient } from '@/generated/prisma/client'
import type { AccessPrincipal } from '@/lib/access-control'
import { isChatModelEntitled } from '@/lib/access-control'
import { lockGenerationAccount } from '@/lib/generation-account'
import { TEXT_PROVIDER_KEYS } from '@/lib/providers/types'
import { supportsTextStreaming } from '@/lib/model-capabilities'
import { estimateTokenUnits, upperBoundTokenUnits } from '@/lib/chat-accounting'
import { fitChatContext, selectConversationHistory } from '@/lib/chat-history'
import { recoverInterruptedGenerations } from '@/lib/generation-recovery'
import { attachmentPrompt, attachmentImages, attachmentVideos, mediaTokenReserve, supportsChatImages, type ChatAttachment } from './chat-attachments.ts'
import { CONTINUATION_PROMPT, RESUME_PROMPT } from './chat-settings.ts'

export class QuotaExceededError extends Error {}
export class EntitlementError extends Error {}
export class DuplicateRequestError extends Error {}
export class ConversationNotFoundError extends Error {}
export class ConversationBusyError extends Error {}

export type ReserveInput = {
  requestId: string
  user: AccessPrincipal & { id: string; subscriptions: Array<{ status: string; trialEndsAt: Date | null; currentPeriodEndsAt: Date | null; plan: { monthlyTokenAllowance: bigint | null; featureEntitlements: unknown } }> }
  modelId: string
  modelKey: string
  prompt: string
  maxOutputTokens: number
  conversationId?: string
  attachments?: ChatAttachment[]
  continuationMessageId?: string
  allowProviderDataUse?: boolean
}

export async function reserveChatRequest(db: PrismaClient, input: ReserveInput) {
  const attachments = input.attachments ?? []
  if (input.continuationMessageId && (!input.conversationId || attachments.length)) throw new EntitlementError('Continue a saved reply in its original conversation without adding files.')
  let userPrompt = input.continuationMessageId ? CONTINUATION_PROMPT : input.prompt
  let prompt = attachmentPrompt(userPrompt, attachments)
  const images = attachmentImages(attachments)
  const videos = attachmentVideos(attachments)
  const model = await db.aIModel.findFirst({
    where: { id: input.modelId, status: 'OPERATIONAL', provider: { key: { in: [...TEXT_PROVIDER_KEYS] }, status: 'OPERATIONAL' } },
    include: { provider: { select: { key: true, name: true, costCurrency: true } } },
  })
  if (!model || !isAllowedChatModel(model.provider.key, model.providerModelId)) throw new EntitlementError('The selected model is unavailable.')
  if (!supportsTextStreaming(model.capabilities)) throw new EntitlementError('The selected model does not support text chat.')

  const providerKey = model.provider.key
  const modelKey = `${providerKey}:${model.providerModelId}`

  await recoverInterruptedGenerations(db, input.user.id)
  const result = await db.$transaction(async (tx) => {
    const { owner } = await lockGenerationAccount(tx, input.user.id)
    if (!owner && modelKey !== input.modelKey) throw new EntitlementError('The selected model is unavailable.')

    const priorUsage = await tx.usageRecord.findUnique({ where: { requestId: input.requestId }, select: { id: true } })
    const priorReservation = await tx.usageReservation.findUnique({ where: { requestId: input.requestId }, select: { requestId: true } })
    if (priorUsage || priorReservation) throw new DuplicateRequestError('This request has already been submitted.')

    let conversation
    if (input.conversationId) {
      conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, userId: input.user.id, deletedAt: null }, select: { id: true } })
      if (!conversation) throw new ConversationNotFoundError('Conversation not found.')
      const activeRequest = await tx.usageReservation.findFirst({
        where: { conversationId: conversation.id, expiresAt: { gt: new Date() } },
        select: { requestId: true },
      })
      if (activeRequest) throw new ConversationBusyError('A response is already being generated for this conversation.')
    } else {
      conversation = await tx.conversation.create({
        data: { userId: input.user.id, title: (input.prompt || attachments[0]?.name || '').replace(/\s+/g, ' ').slice(0, 80) || 'New conversation' },
        select: { id: true },
      })
    }

    const previous = await tx.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 39,
      select: { role: true, content: true, attachments: true, continuationOfId: true, createdAt: true, id: true, isComplete: true },
    })
    let history = selectConversationHistory(previous)
    let partial: { id: string; content: string; role: string; isComplete: boolean; modelId: string | null; attachments?: unknown } | null = null
    if (input.continuationMessageId) {
      const latest = await tx.message.findFirst({
        where: { conversationId: conversation.id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, role: true, content: true, attachments: true, isComplete: true, modelId: true, continuationOfId: true },
      })
      partial = latest?.id === input.continuationMessageId ? latest : latest?.role === 'USER' && latest.continuationOfId === input.continuationMessageId ? await tx.message.findFirst({
        where: { id: input.continuationMessageId, conversationId: conversation.id },
        select: { id: true, role: true, content: true, attachments: true, isComplete: true, modelId: true },
      }) : null
      const unanswered = Boolean(partial?.role === 'USER' && partial.isComplete && (partial.content.trim() || Array.isArray(partial.attachments) && partial.attachments.length))
      if (!partial || partial.id !== input.continuationMessageId || !unanswered && (partial.role !== 'ASSISTANT' || partial.isComplete || !partial.content.trim()) || partial.modelId !== model.id) {
        throw new EntitlementError('Resume the latest saved partial reply or unanswered request using its original model.')
      }
      if (unanswered) { userPrompt = RESUME_PROMPT; prompt = RESUME_PROMPT }
      else if (!history.some((message) => message.role === 'assistant' && message.content === partial!.content)) history.push({ role: 'assistant', content: partial.content })
    }
    const latestVideo = videos.length || !supportsChatImages(providerKey)
      ? -1
      : history.findLastIndex((message) => Boolean(message.videos?.length))
    history = history.map((message, index) => index === latestVideo || !message.videos ? message : { ...message, videos: undefined })
    if (!supportsChatImages(providerKey) && (images.length || videos.length || history.some((message) => message.images?.length))) {
      throw new EntitlementError('Image and video chat currently require Gemini. Select Gemini or start a text-only conversation.')
    }
    let contextMessagesDropped = 0
    const maxOutputTokens = Math.min(input.maxOutputTokens, model.maxOutputTokens ?? input.maxOutputTokens)
    if (model.contextWindow !== null) {
      const fitted = fitChatContext(history, prompt, model.contextWindow, maxOutputTokens, mediaTokenReserve(images, videos))
      if (!fitted) throw new EntitlementError('This message and requested response are too large for the selected model context window.')
      history = fitted.history
      if (partial && !history.some((message) => message.role === (partial.role === 'USER' ? 'user' : 'assistant') && message.content === (partial.role === 'USER' ? attachmentPrompt(partial.content, Array.isArray(partial.attachments) ? partial.attachments as ChatAttachment[] : []) : partial.content))) throw new EntitlementError('The saved request or partial reply cannot fit this model context. Start a new message with a smaller excerpt.')
      contextMessagesDropped = fitted.droppedMessages
    } else {
      const historyPrompt = history.map((message) => message.content).join('\n')
      if (historyPrompt.length + prompt.length > 100_000) throw new EntitlementError('This conversation is too large to send in one request.')
    }

    const fullPrompt = [...history.map((message) => message.content), prompt].join('\n')
    const mediaTokens = mediaTokenReserve(images, videos) + history.reduce((sum, message) => sum + mediaTokenReserve(message.images, message.videos), 0)
    const inputUpperBound = upperBoundTokenUnits([...history.map((message) => message.content), prompt]) + BigInt(mediaTokens)
    const reservedUnits = inputUpperBound + BigInt(maxOutputTokens)

    if (!owner) {
      const now = new Date()
      const freshSubscription = await tx.subscription.findFirst({
        where: {
          userId: input.user.id,
          plan: { isActive: true },
          OR: [
            { status: 'TRIALING', trialEndsAt: { gt: now } },
            { status: 'ACTIVE', currentPeriodEndsAt: { gt: now } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        select: {
          plan: { select: { monthlyTokenAllowance: true, featureEntitlements: true } },
        },
      })
      if (!freshSubscription) throw new EntitlementError('Your trial or subscription has expired.')

      if (!isChatModelEntitled(freshSubscription.plan.featureEntitlements, modelKey)) {
        throw new EntitlementError('Your current plan does not include this model or chat access.')
      }

      const baseAllowance = freshSubscription.plan.monthlyTokenAllowance
      if (baseAllowance !== null) {
        const nowMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
        const adjDelegate = (tx as unknown as { creditAdjustment?: { aggregate: Function } }).creditAdjustment
        const [usage, reservations, creditAdj] = await Promise.all([
          tx.usageRecord.aggregate({
            where: { userId: input.user.id, createdAt: { gte: nowMonth } },
            _sum: { billableUnits: true },
          }),
          tx.usageReservation.aggregate({
            where: { userId: input.user.id, createdAt: { gte: nowMonth }, expiresAt: { gt: now } },
            _sum: { reservedUnits: true },
          }),
          adjDelegate
            ? adjDelegate.aggregate({
                where: { userId: input.user.id, periodStart: nowMonth },
                _sum: { deltaUnits: true },
              })
            : Promise.resolve({ _sum: { deltaUnits: null } }),
        ])
        const bonus = (creditAdj?._sum?.deltaUnits as bigint | null | undefined) ?? BigInt(0)
        const allowance = baseAllowance + bonus > BigInt(0) ? baseAllowance + bonus : BigInt(0)
        const used = usage._sum.billableUnits ?? BigInt(0)
        const reserved = reservations._sum.reservedUnits ?? BigInt(0)
        if (used + reserved + reservedUnits > allowance) throw new QuotaExceededError('The monthly usage allowance would be exceeded.')
      }
    }

    const userMessage = await tx.message.create({
      data: { conversationId: conversation.id, role: 'USER', content: userPrompt, modelId: model.id, attachments, ...(partial ? { continuationOfId: partial.id } : {}) },
      select: { id: true },
    })
    await tx.usageReservation.create({
      data: {
        requestId: input.requestId,
        userId: input.user.id,
        conversationId: conversation.id,
        userMessageId: userMessage.id,
        providerKey,
        providerModelId: model.providerModelId,
        estimatedInputTokens: estimateTokenUnits(fullPrompt) + BigInt(mediaTokens),
        modelId: model.id,
        reservedUnits: owner ? BigInt(0) : reservedUnits,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    })

    return { conversationId: conversation.id, userMessageId: userMessage.id, history, model, owner, maxOutputTokens, contextMessagesDropped, prompt, images, videos, mediaTokens }
  })

  return result
}
