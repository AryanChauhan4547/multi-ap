import { getPrisma } from '@/lib/prisma'

export const PLATFORM_CONFIG_KEY = 'platform_config'

export interface PlatformConfig {
  maintenanceMode: boolean
  maintenanceMessage: string
  allowNewRegistrations: boolean
  allowGuestAccess: boolean
  passkeyLoginEnabled: boolean
  defaultChatModelId: string
  maxOutputTokensCap: number
  imageGenerationEnabled: boolean
  maxUploadSizeMb: number
  researchTimeoutSeconds: number
  supportEmail: string
  auditRetentionDays: number
}

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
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

/**
 * Loads global platform configuration from `system_settings` (`platform_config`).
 * Gracefully falls back to `DEFAULT_PLATFORM_CONFIG` if no row exists or DB is unavailable.
 */
export async function getPlatformConfig(): Promise<PlatformConfig> {
  if (!process.env.DATABASE_URL) {
    return { ...DEFAULT_PLATFORM_CONFIG }
  }
  try {
    const row = await getPrisma().systemSetting.findUnique({
      where: { key: PLATFORM_CONFIG_KEY },
      select: { value: true },
    })
    if (!row?.value || typeof row.value !== 'object' || Array.isArray(row.value)) {
      return { ...DEFAULT_PLATFORM_CONFIG }
    }
    return {
      ...DEFAULT_PLATFORM_CONFIG,
      ...(row.value as Partial<PlatformConfig>),
    }
  } catch {
    return { ...DEFAULT_PLATFORM_CONFIG }
  }
}
