import { z } from 'zod'
import { isOwnerAccount } from '@/lib/access-control'
import { jsonNoStore, requireAdminApi } from '@/lib/admin-auth'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { getPrisma } from '@/lib/prisma'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const settingsSchema = z.object({
  maintenanceMode: z.boolean(),
  maintenanceMessage: z.string().trim().max(300),
  allowNewRegistrations: z.boolean(),
  allowGuestAccess: z.boolean().default(true),
  passkeyLoginEnabled: z.boolean().default(true),
  defaultChatModelId: z.string().trim().max(128).default('qwen3.5:4b'),
  maxOutputTokensCap: z.number().int().min(256).max(32768).default(8192),
  imageGenerationEnabled: z.boolean().default(true),
  maxUploadSizeMb: z.number().int().min(1).max(50).default(10),
  researchTimeoutSeconds: z.number().int().min(10).max(180).default(45),
  supportEmail: z.string().trim().max(160),
  auditRetentionDays: z.number().int().min(30).max(3650),
}).strict()

const SETTINGS_KEY = 'platform_config'

const DEFAULT_SETTINGS = {
  maintenanceMode: false,
  maintenanceMessage: '',
  allowNewRegistrations: true,
  allowGuestAccess: true,
  passkeyLoginEnabled: true,
  defaultChatModelId: 'qwen3.5:4b',
  maxOutputTokensCap: 8192,
  imageGenerationEnabled: true,
  maxUploadSizeMb: 10,
  researchTimeoutSeconds: 45,
  supportEmail: '',
  auditRetentionDays: 365,
}

export async function GET(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'settings.write',
    isRead: true,
    rateLimitScope: 'admin-settings-read',
    rateLimitMax: 60,
  })
  if ('response' in authz) return authz.response
  if (!authz.context.isOwner) return jsonNoStore({ error: 'Owner access required.' }, 403)

  const row = await getPrisma().systemSetting.findUnique({
    where: { key: SETTINGS_KEY },
    select: { value: true, updatedAt: true },
  })

  return jsonNoStore({
    settings: { ...DEFAULT_SETTINGS, ...(row?.value && typeof row.value === 'object' ? row.value : {}) },
    updatedAt: row?.updatedAt?.toISOString() ?? null,
  })
}

export async function PUT(request: Request) {
  const authz = await requireAdminApi({
    request,
    permission: 'settings.write',
    isRead: false,
    rateLimitScope: 'admin-settings-write',
    rateLimitMax: 20,
  })
  if ('response' in authz) return authz.response
  if (!authz.context.isOwner || !isOwnerAccount(authz.context.user)) {
    return jsonNoStore({ error: 'Only the configured Super Admin Owner can modify platform settings.' }, 403)
  }

  const body = await readBoundedJsonRequest(request, 4096)
  if (!body.ok) return jsonNoStore({ error: 'Invalid settings payload.' }, 400)
  const parsed = settingsSchema.safeParse(body.value)
  if (!parsed.success) return jsonNoStore({ error: 'Provide valid platform settings.' }, 400)

  const db = getPrisma()
  const updated = await db.$transaction(async (tx) => {
    const saved = await tx.systemSetting.upsert({
      where: { key: SETTINGS_KEY },
      create: {
        key: SETTINGS_KEY,
        value: parsed.data,
        description: 'Global OmniAI platform configuration.',
        category: 'general',
        updatedById: authz.context.user.id,
      },
      update: {
        value: parsed.data,
        updatedById: authz.context.user.id,
      },
      select: { value: true, updatedAt: true },
    })
    await tx.auditLog.create({
      data: {
        actorId: authz.context.user.id,
        action: 'ADMIN_SETTINGS_UPDATED',
        targetType: 'system_setting',
        targetId: SETTINGS_KEY,
        metadata: parsed.data,
      },
    })
    return saved
  })

  return jsonNoStore({
    settings: updated.value,
    updatedAt: updated.updatedAt.toISOString(),
  })
}
