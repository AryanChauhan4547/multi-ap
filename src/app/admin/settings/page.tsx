import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { getPrisma } from '@/lib/prisma'
import { AdminSettingsClient } from '@/components/admin/admin-settings-client'

export const dynamic = 'force-dynamic'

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

export default async function AdminSettingsPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/settings')
  if (!ctx.isOwner) redirect('/admin')

  const row = await getPrisma().systemSetting.findUnique({
    where: { key: 'platform_config' },
    select: { value: true, updatedAt: true },
  })

  return (
    <AdminSettingsClient
      initialSettings={{
        ...DEFAULT_SETTINGS,
        ...(row?.value && typeof row.value === 'object' ? (row.value as Record<string, unknown>) : {}),
      }}
      updatedAt={row?.updatedAt?.toISOString() ?? null}
    />
  )
}
