import { createHash, randomUUID } from 'node:crypto'
import type { Prisma, PrismaClient } from '@/generated/prisma/client'
import type {
  NotificationAdMeta,
  TelemetryEventType,
  UserConsentState,
  UserDeviceSnapshot,
  UserEngagementCounters,
  UserPersonalProfile,
  UserTelemetryEvent,
  UserTelemetryRecord,
} from './user-telemetry-types.ts'

export {
  AGE_GROUP_OPTIONS,
  INTEREST_OPTIONS,
  OCCUPATION_OPTIONS,
  type InterestOption,
  type NotificationAdMeta,
  type TelemetryEventType,
  type UserConsentState,
  type UserDeviceSnapshot,
  type UserEngagementCounters,
  type UserPersonalProfile,
  type UserTelemetryEvent,
  type UserTelemetryRecord,
} from './user-telemetry-types.ts'

export const DEFAULT_CONSENT: UserConsentState = {
  acknowledgedAt: null,
  essentialAccountAndSecurity: true,
  usageAndRouteTracking: true,
  deviceAndEnvironment: true,
  personalProfileAndInterests: true,
  personalizedAdsAndPush: true,
  updatedAt: null,
}

export const DEFAULT_PROFILE: UserPersonalProfile = {
  fullName: '',
  phone: '',
  city: '',
  country: '',
  occupation: '',
  organization: '',
  ageGroup: '',
  preferredLanguage: '',
  marketingSource: '',
  interests: [],
}

export const DEFAULT_COUNTERS: UserEngagementCounters = {
  totalPageViews: 0,
  totalFeatureEvents: 0,
  adImpressions: 0,
  adClicks: 0,
  totalSessionSeconds: 0,
  totalPromptsSent: 0,
  totalImagesGenerated: 0,
  totalModelSwitches: 0,
  routeVisits: {},
  routeDwellSeconds: {},
  featureCounts: {},
  modelUsageCounts: {},
  inferredInterests: {},
  firstSeenAt: null,
  lastSeenAt: null,
}

export function createEmptyTelemetryRecord(): UserTelemetryRecord {
  return {
    consent: { ...DEFAULT_CONSENT },
    profile: { ...DEFAULT_PROFILE, interests: [] },
    device: null,
    counters: {
      ...DEFAULT_COUNTERS,
      routeVisits: {},
      routeDwellSeconds: {},
      featureCounts: {},
      modelUsageCounts: {},
      inferredInterests: {},
    },
    events: [],
  }
}

export function telemetryStoreKey(userId: string): string {
  return `telemetry:user:${userId}`
}

export function notificationMetaKey(notificationId: string): string {
  return `notification:meta:${notificationId}`
}

export function parseUserAgentSummary(ua: string): {
  browser: string
  os: string
  deviceType: 'desktop' | 'tablet' | 'mobile'
} {
  const raw = ua || ''
  const lower = raw.toLowerCase()

  let deviceType: 'desktop' | 'tablet' | 'mobile' = 'desktop'
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(raw)) {
    deviceType = 'tablet'
  } else if (/iphone|ipod|android.*mobile|windows phone|blackberry|mobile/i.test(raw)) {
    deviceType = 'mobile'
  }

  let os = 'Unknown OS'
  if (lower.includes('iphone') || lower.includes('ipad') || lower.includes('ios')) os = 'iOS'
  else if (lower.includes('android')) os = 'Android'
  else if (lower.includes('mac os x') || lower.includes('macintosh')) os = 'macOS'
  else if (lower.includes('windows')) os = 'Windows'
  else if (lower.includes('linux')) os = 'Linux'
  else if (lower.includes('cros')) os = 'ChromeOS'

  let browser = 'Unknown Browser'
  if (lower.includes('edg/') || lower.includes('edge/')) browser = 'Edge'
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera'
  else if (lower.includes('firefox/') || lower.includes('fxios')) browser = 'Firefox'
  else if (lower.includes('chrome/') || lower.includes('crios')) browser = 'Chrome'
  else if (lower.includes('safari/')) browser = 'Safari'

  return { browser, os, deviceType }
}

export function maskIpAddress(ip: string | null): {
  ipMasked: string | null
  ipFingerprint: string | null
} {
  if (!ip) return { ipMasked: null, ipFingerprint: null }
  const trimmed = ip.trim()
  if (!trimmed) return { ipMasked: null, ipFingerprint: null }

  let ipMasked: string
  if (trimmed.includes('.')) {
    const parts = trimmed.split('.')
    ipMasked = parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.xxx` : 'xxx.xxx.xxx.xxx'
  } else if (trimmed.includes(':')) {
    const parts = trimmed.split(':')
    ipMasked = `${parts.slice(0, 3).join(':')}:xxxx`
  } else {
    ipMasked = 'masked'
  }

  const salt = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || 'omniai-telemetry-salt'
  const ipFingerprint = createHash('sha256').update(`${salt}:${trimmed}`).digest('hex').slice(0, 12)
  return { ipMasked, ipFingerprint }
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function cleanStr(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : ''
}

function cleanCountMap(value: unknown, maxKeys = 60): Record<string, number> {
  const obj = asObject(value)
  if (!obj) return {}
  const entries: Array<[string, number]> = []
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      entries.push([k.slice(0, 160), Math.floor(v)])
    }
  }
  entries.sort((a, b) => b[1] - a[1])
  return Object.fromEntries(entries.slice(0, maxKeys))
}

export function normalizeTelemetryRecord(raw: unknown): UserTelemetryRecord {
  const base = createEmptyTelemetryRecord()
  const root = asObject(raw)
  if (!root) return base

  const rawConsent = asObject(root.consent)
  if (rawConsent) {
    base.consent = {
      acknowledgedAt: typeof rawConsent.acknowledgedAt === 'string' ? rawConsent.acknowledgedAt : null,
      essentialAccountAndSecurity: true,
      usageAndRouteTracking: rawConsent.usageAndRouteTracking !== false,
      deviceAndEnvironment: rawConsent.deviceAndEnvironment !== false,
      personalProfileAndInterests: rawConsent.personalProfileAndInterests !== false,
      personalizedAdsAndPush: rawConsent.personalizedAdsAndPush !== false,
      updatedAt: typeof rawConsent.updatedAt === 'string' ? rawConsent.updatedAt : null,
    }
  }

  const rawProfile = asObject(root.profile)
  if (rawProfile) {
    const interests = Array.isArray(rawProfile.interests)
      ? rawProfile.interests
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim().slice(0, 64))
          .slice(0, 20)
      : []
    base.profile = {
      fullName: cleanStr(rawProfile.fullName, 120),
      phone: cleanStr(rawProfile.phone, 32),
      city: cleanStr(rawProfile.city, 80),
      country: cleanStr(rawProfile.country, 80),
      occupation: cleanStr(rawProfile.occupation, 80),
      organization: cleanStr(rawProfile.organization, 120),
      ageGroup: cleanStr(rawProfile.ageGroup, 40),
      preferredLanguage: cleanStr(rawProfile.preferredLanguage, 40),
      marketingSource: cleanStr(rawProfile.marketingSource, 80),
      interests: [...new Set(interests)],
    }
  }

  const rawDevice = asObject(root.device)
  if (rawDevice) {
    const dt = rawDevice.deviceType
    base.device = {
      userAgent: cleanStr(rawDevice.userAgent, 300),
      browser: cleanStr(rawDevice.browser, 60) || 'Unknown Browser',
      os: cleanStr(rawDevice.os, 60) || 'Unknown OS',
      deviceType: dt === 'tablet' || dt === 'mobile' ? dt : 'desktop',
      screenResolution: cleanStr(rawDevice.screenResolution, 32),
      viewport: cleanStr(rawDevice.viewport, 32),
      language: cleanStr(rawDevice.language, 32),
      timezone: cleanStr(rawDevice.timezone, 64),
      colorScheme: cleanStr(rawDevice.colorScheme, 24),
      connectionType: typeof rawDevice.connectionType === 'string' ? rawDevice.connectionType.slice(0, 32) : null,
      referrerHost: typeof rawDevice.referrerHost === 'string' ? rawDevice.referrerHost.slice(0, 120) : null,
      ipMasked: typeof rawDevice.ipMasked === 'string' ? rawDevice.ipMasked.slice(0, 64) : null,
      ipFingerprint: typeof rawDevice.ipFingerprint === 'string' ? rawDevice.ipFingerprint.slice(0, 32) : null,
      cpuCores: typeof rawDevice.cpuCores === 'number' && Number.isFinite(rawDevice.cpuCores) ? Math.min(256, Math.max(1, Math.round(rawDevice.cpuCores))) : null,
      memoryGb: typeof rawDevice.memoryGb === 'number' && Number.isFinite(rawDevice.memoryGb) ? Math.min(1024, Math.max(0.25, rawDevice.memoryGb)) : null,
      gpuRenderer: typeof rawDevice.gpuRenderer === 'string' ? cleanStr(rawDevice.gpuRenderer, 140) || null : null,
      pixelRatio: typeof rawDevice.pixelRatio === 'number' && Number.isFinite(rawDevice.pixelRatio) ? Math.min(8, Math.max(0.5, Number(rawDevice.pixelRatio.toFixed(2)))) : null,
      downlinkMbps: typeof rawDevice.downlinkMbps === 'number' && Number.isFinite(rawDevice.downlinkMbps) ? Math.min(10000, Math.max(0, Number(rawDevice.downlinkMbps.toFixed(2)))) : null,
      rttMs: typeof rawDevice.rttMs === 'number' && Number.isFinite(rawDevice.rttMs) ? Math.min(60000, Math.max(0, Math.round(rawDevice.rttMs))) : null,
      platform: typeof rawDevice.platform === 'string' ? cleanStr(rawDevice.platform, 48) || null : null,
      touchPoints: typeof rawDevice.touchPoints === 'number' && Number.isFinite(rawDevice.touchPoints) ? Math.min(32, Math.max(0, Math.round(rawDevice.touchPoints))) : null,
      utmSource: typeof rawDevice.utmSource === 'string' ? cleanStr(rawDevice.utmSource, 80) || null : null,
      utmCampaign: typeof rawDevice.utmCampaign === 'string' ? cleanStr(rawDevice.utmCampaign, 80) || null : null,
      lastActivePath: cleanStr(rawDevice.lastActivePath, 200),
      lastSeenAt: typeof rawDevice.lastSeenAt === 'string' ? rawDevice.lastSeenAt : new Date().toISOString(),
    }
  }

  const rawCounters = asObject(root.counters)
  if (rawCounters) {
    base.counters = {
      totalPageViews: typeof rawCounters.totalPageViews === 'number' && Number.isFinite(rawCounters.totalPageViews) ? Math.max(0, Math.floor(rawCounters.totalPageViews)) : 0,
      totalFeatureEvents: typeof rawCounters.totalFeatureEvents === 'number' && Number.isFinite(rawCounters.totalFeatureEvents) ? Math.max(0, Math.floor(rawCounters.totalFeatureEvents)) : 0,
      adImpressions: typeof rawCounters.adImpressions === 'number' && Number.isFinite(rawCounters.adImpressions) ? Math.max(0, Math.floor(rawCounters.adImpressions)) : 0,
      adClicks: typeof rawCounters.adClicks === 'number' && Number.isFinite(rawCounters.adClicks) ? Math.max(0, Math.floor(rawCounters.adClicks)) : 0,
      totalSessionSeconds: typeof rawCounters.totalSessionSeconds === 'number' && Number.isFinite(rawCounters.totalSessionSeconds) ? Math.max(0, Math.floor(rawCounters.totalSessionSeconds)) : 0,
      totalPromptsSent: typeof rawCounters.totalPromptsSent === 'number' && Number.isFinite(rawCounters.totalPromptsSent) ? Math.max(0, Math.floor(rawCounters.totalPromptsSent)) : 0,
      totalImagesGenerated: typeof rawCounters.totalImagesGenerated === 'number' && Number.isFinite(rawCounters.totalImagesGenerated) ? Math.max(0, Math.floor(rawCounters.totalImagesGenerated)) : 0,
      totalModelSwitches: typeof rawCounters.totalModelSwitches === 'number' && Number.isFinite(rawCounters.totalModelSwitches) ? Math.max(0, Math.floor(rawCounters.totalModelSwitches)) : 0,
      routeVisits: cleanCountMap(rawCounters.routeVisits, 60),
      routeDwellSeconds: cleanCountMap(rawCounters.routeDwellSeconds, 60),
      featureCounts: cleanCountMap(rawCounters.featureCounts, 60),
      modelUsageCounts: cleanCountMap(rawCounters.modelUsageCounts, 80),
      inferredInterests: cleanCountMap(rawCounters.inferredInterests, 30),
      firstSeenAt: typeof rawCounters.firstSeenAt === 'string' ? rawCounters.firstSeenAt : null,
      lastSeenAt: typeof rawCounters.lastSeenAt === 'string' ? rawCounters.lastSeenAt : null,
    }
  }

  if (Array.isArray(root.events)) {
    base.events = root.events
      .map((item) => asObject(item))
      .filter((item): item is Record<string, unknown> => Boolean(item))
      .slice(0, 250)
      .map((item) => ({
        id: cleanStr(item.id, 64) || randomUUID(),
        type: (cleanStr(item.type, 40) as TelemetryEventType) || 'feature_use',
        path: cleanStr(item.path, 200),
        label: cleanStr(item.label, 160),
        ...(asObject(item.metadata) ? { metadata: item.metadata as Record<string, string | number | boolean | null> } : {}),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      }))
  }

  return base
}

type TelemetryDb = Pick<PrismaClient, 'systemSetting' | 'auditLog' | 'user'>

export async function readUserTelemetryRecord(
  db: Pick<PrismaClient, 'systemSetting'>,
  userId: string,
): Promise<UserTelemetryRecord> {
  const row = await db.systemSetting.findUnique({
    where: { key: telemetryStoreKey(userId) },
    select: { value: true },
  })
  return normalizeTelemetryRecord(row?.value)
}

export async function writeUserTelemetryRecord(
  db: Pick<PrismaClient, 'systemSetting'>,
  userId: string,
  record: UserTelemetryRecord,
): Promise<void> {
  await db.systemSetting.upsert({
    where: { key: telemetryStoreKey(userId) },
    create: {
      key: telemetryStoreKey(userId),
      category: 'user_telemetry',
      description: 'Consent-governed user telemetry, personal profile, and ad preferences.',
      value: record as unknown as Prisma.InputJsonValue,
    },
    update: {
      category: 'user_telemetry',
      value: record as unknown as Prisma.InputJsonValue,
    },
  })
}

export interface SaveConsentAndProfileInput {
  consent?: Partial<Omit<UserConsentState, 'essentialAccountAndSecurity' | 'updatedAt'>> & {
    acknowledge?: boolean
  }
  profile?: Partial<UserPersonalProfile>
}

export async function saveUserConsentAndProfile(
  db: TelemetryDb,
  userId: string,
  input: SaveConsentAndProfileInput,
): Promise<UserTelemetryRecord> {
  const current = await readUserTelemetryRecord(db, userId)
  const now = new Date().toISOString()

  if (input.consent) {
    current.consent = {
      acknowledgedAt:
        input.consent.acknowledge || input.consent.acknowledgedAt !== undefined
          ? current.consent.acknowledgedAt ?? now
          : current.consent.acknowledgedAt ?? now,
      essentialAccountAndSecurity: true,
      usageAndRouteTracking:
        typeof input.consent.usageAndRouteTracking === 'boolean'
          ? input.consent.usageAndRouteTracking
          : current.consent.usageAndRouteTracking,
      deviceAndEnvironment:
        typeof input.consent.deviceAndEnvironment === 'boolean'
          ? input.consent.deviceAndEnvironment
          : current.consent.deviceAndEnvironment,
      personalProfileAndInterests:
        typeof input.consent.personalProfileAndInterests === 'boolean'
          ? input.consent.personalProfileAndInterests
          : current.consent.personalProfileAndInterests,
      personalizedAdsAndPush:
        typeof input.consent.personalizedAdsAndPush === 'boolean'
          ? input.consent.personalizedAdsAndPush
          : current.consent.personalizedAdsAndPush,
      updatedAt: now,
    }
  }

  if (input.profile) {
    current.profile = {
      fullName: input.profile.fullName !== undefined ? cleanStr(input.profile.fullName, 120) : current.profile.fullName,
      phone: input.profile.phone !== undefined ? cleanStr(input.profile.phone, 32) : current.profile.phone,
      city: input.profile.city !== undefined ? cleanStr(input.profile.city, 80) : current.profile.city,
      country: input.profile.country !== undefined ? cleanStr(input.profile.country, 80) : current.profile.country,
      occupation: input.profile.occupation !== undefined ? cleanStr(input.profile.occupation, 80) : current.profile.occupation,
      organization: input.profile.organization !== undefined ? cleanStr(input.profile.organization, 120) : current.profile.organization,
      ageGroup: input.profile.ageGroup !== undefined ? cleanStr(input.profile.ageGroup, 40) : current.profile.ageGroup,
      preferredLanguage:
        input.profile.preferredLanguage !== undefined
          ? cleanStr(input.profile.preferredLanguage, 40)
          : current.profile.preferredLanguage,
      marketingSource:
        input.profile.marketingSource !== undefined
          ? cleanStr(input.profile.marketingSource, 80)
          : current.profile.marketingSource,
      interests:
        input.profile.interests !== undefined
          ? [...new Set(input.profile.interests.map((item) => cleanStr(item, 64)).filter(Boolean))].slice(0, 20)
          : current.profile.interests,
    }

    if (current.profile.fullName) {
      await db.user
        .update({
          where: { id: userId },
          data: { name: current.profile.fullName },
        })
        .catch(() => undefined)
    }
  }

  const eventType: TelemetryEventType = input.profile && !input.consent ? 'profile_updated' : 'consent_updated'
  current.events = [
    {
      id: randomUUID(),
      type: eventType,
      path: '/workspace/settings',
      label: eventType === 'profile_updated' ? 'Updated personal profile & interests' : 'Updated data collection & ad consent',
      metadata: {
        tracking: current.consent.usageAndRouteTracking,
        device: current.consent.deviceAndEnvironment,
        profile: current.consent.personalProfileAndInterests,
        ads: current.consent.personalizedAdsAndPush,
      },
      createdAt: now,
    },
    ...current.events,
  ].slice(0, 150)

  await writeUserTelemetryRecord(db, userId, current)
  await db.auditLog
    .create({
      data: {
        actorId: userId,
        action: 'USER_DATA_PREFERENCES_UPDATED',
        targetType: 'user',
        targetId: userId,
        metadata: {
          usageAndRouteTracking: current.consent.usageAndRouteTracking,
          deviceAndEnvironment: current.consent.deviceAndEnvironment,
          personalProfileAndInterests: current.consent.personalProfileAndInterests,
          personalizedAdsAndPush: current.consent.personalizedAdsAndPush,
          hasProfileUpdates: Boolean(input.profile),
        },
      },
    })
    .catch(() => undefined)

  return current
}

export interface RecordTelemetryEventInput {
  type:
    | 'page_view'
    | 'feature_use'
    | 'chat_activity'
    | 'model_switch'
    | 'image_generate'
    | 'dwell_heartbeat'
    | 'search_query'
    | 'error_encountered'
    | 'cta_click'
    | 'plan_view'
    | 'ad_impression'
    | 'ad_click'
  path: string
  label: string
  metadata?: Record<string, string | number | boolean | null>
  device?: {
    screenResolution?: string
    viewport?: string
    language?: string
    timezone?: string
    colorScheme?: string
    connectionType?: string | null
    referrerHost?: string | null
    cpuCores?: number | null
    memoryGb?: number | null
    gpuRenderer?: string | null
    pixelRatio?: number | null
    downlinkMbps?: number | null
    rttMs?: number | null
    platform?: string | null
    touchPoints?: number | null
    utmSource?: string | null
    utmCampaign?: string | null
  }
  userAgent?: string
  clientIp?: string | null
}

function inferInterestTags(path: string, type: RecordTelemetryEventInput['type'], metadata?: Record<string, string | number | boolean | null>): string[] {
  const tags: string[] = []
  if (path.includes('/image') || path.includes('/media') || type === 'image_generate') tags.push('Image & Video Creation')
  if (path.includes('/research') || type === 'search_query') tags.push('Deep Research')
  if (path.includes('/data-lab')) tags.push('Data Science & Analytics')
  if (path.includes('/agents') || path.includes('/workflows')) tags.push('AI Agents & Automation')
  if (path.includes('/projects') || path.includes('/ai-studio') || metadata?.topic === 'coding') tags.push('Coding & Software')
  if (path.includes('/premium') || path.includes('/billing')) tags.push('Business & Marketing')
  return tags
}

export async function recordUserTelemetryEvent(
  db: Pick<PrismaClient, 'systemSetting'>,
  userId: string,
  input: RecordTelemetryEventInput,
): Promise<{ tracked: boolean; record: UserTelemetryRecord }> {
  const current = await readUserTelemetryRecord(db, userId)
  const now = new Date().toISOString()
  const isAdEvent = input.type === 'ad_impression' || input.type === 'ad_click'

  const canTrackActivity = isAdEvent
    ? current.consent.personalizedAdsAndPush
    : current.consent.usageAndRouteTracking
  const canTrackDevice = current.consent.deviceAndEnvironment && Boolean(input.device || input.userAgent)

  if (!canTrackActivity && !canTrackDevice) {
    return { tracked: false, record: current }
  }

  const normalizedPath = cleanStr(input.path, 200) || '/workspace'
  const normalizedLabel = cleanStr(input.label, 160) || normalizedPath

  if (canTrackDevice) {
    const parsedUa = parseUserAgentSummary(input.userAgent ?? '')
    const { ipMasked, ipFingerprint } = maskIpAddress(input.clientIp ?? null)
    current.device = {
      userAgent: cleanStr(input.userAgent ?? current.device?.userAgent ?? '', 300),
      browser: parsedUa.browser,
      os: parsedUa.os,
      deviceType: parsedUa.deviceType,
      screenResolution: cleanStr(input.device?.screenResolution ?? current.device?.screenResolution ?? '', 32),
      viewport: cleanStr(input.device?.viewport ?? current.device?.viewport ?? '', 32),
      language: cleanStr(input.device?.language ?? current.device?.language ?? '', 32),
      timezone: cleanStr(input.device?.timezone ?? current.device?.timezone ?? '', 64),
      colorScheme: cleanStr(input.device?.colorScheme ?? current.device?.colorScheme ?? '', 24),
      connectionType:
        input.device?.connectionType !== undefined
          ? input.device.connectionType
            ? cleanStr(input.device.connectionType, 32)
            : null
          : (current.device?.connectionType ?? null),
      referrerHost:
        input.device?.referrerHost !== undefined
          ? input.device.referrerHost
            ? cleanStr(input.device.referrerHost, 120)
            : null
          : (current.device?.referrerHost ?? null),
      ipMasked: ipMasked ?? current.device?.ipMasked ?? null,
      ipFingerprint: ipFingerprint ?? current.device?.ipFingerprint ?? null,
      cpuCores: input.device?.cpuCores ?? current.device?.cpuCores ?? null,
      memoryGb: input.device?.memoryGb ?? current.device?.memoryGb ?? null,
      gpuRenderer: input.device?.gpuRenderer ? cleanStr(input.device.gpuRenderer, 140) : (current.device?.gpuRenderer ?? null),
      pixelRatio: input.device?.pixelRatio ?? current.device?.pixelRatio ?? null,
      downlinkMbps: input.device?.downlinkMbps ?? current.device?.downlinkMbps ?? null,
      rttMs: input.device?.rttMs ?? current.device?.rttMs ?? null,
      platform: input.device?.platform ? cleanStr(input.device.platform, 48) : (current.device?.platform ?? null),
      touchPoints: input.device?.touchPoints ?? current.device?.touchPoints ?? null,
      utmSource: input.device?.utmSource ? cleanStr(input.device.utmSource, 80) : (current.device?.utmSource ?? null),
      utmCampaign: input.device?.utmCampaign ? cleanStr(input.device.utmCampaign, 80) : (current.device?.utmCampaign ?? null),
      lastActivePath: normalizedPath,
      lastSeenAt: now,
    }
  }

  if (canTrackActivity) {
    if (!current.counters.firstSeenAt) current.counters.firstSeenAt = now
    current.counters.lastSeenAt = now

    if (input.type === 'page_view' || input.type === 'plan_view') {
      current.counters.totalPageViews += 1
      current.counters.routeVisits[normalizedPath] = (current.counters.routeVisits[normalizedPath] ?? 0) + 1
      current.counters.routeVisits = cleanCountMap(current.counters.routeVisits, 60)
    } else if (input.type === 'dwell_heartbeat') {
      const sec = typeof input.metadata?.dwellSeconds === 'number' && Number.isFinite(input.metadata.dwellSeconds)
        ? Math.min(300, Math.max(1, Math.round(input.metadata.dwellSeconds)))
        : 30
      current.counters.totalSessionSeconds += sec
      current.counters.routeDwellSeconds[normalizedPath] = (current.counters.routeDwellSeconds[normalizedPath] ?? 0) + sec
      current.counters.routeDwellSeconds = cleanCountMap(current.counters.routeDwellSeconds, 60)
    } else if (input.type === 'ad_impression') {
      current.counters.adImpressions += 1
    } else if (input.type === 'ad_click' || input.type === 'cta_click') {
      current.counters.adClicks += 1
    } else {
      current.counters.totalFeatureEvents += 1
      current.counters.featureCounts[normalizedLabel] = (current.counters.featureCounts[normalizedLabel] ?? 0) + 1
      current.counters.featureCounts = cleanCountMap(current.counters.featureCounts, 60)
      if (input.type === 'chat_activity') current.counters.totalPromptsSent += 1
      if (input.type === 'image_generate') {
        const count = typeof input.metadata?.count === 'number' ? Math.max(1, Math.round(input.metadata.count)) : 1
        current.counters.totalImagesGenerated += count
      }
      if (input.type === 'model_switch') current.counters.totalModelSwitches += 1
    }

    const modelNameMeta = typeof input.metadata?.modelName === 'string' ? cleanStr(input.metadata.modelName, 100) : ''
    if (modelNameMeta && (input.type === 'chat_activity' || input.type === 'image_generate' || input.type === 'model_switch')) {
      current.counters.modelUsageCounts[modelNameMeta] = (current.counters.modelUsageCounts[modelNameMeta] ?? 0) + 1
      current.counters.modelUsageCounts = cleanCountMap(current.counters.modelUsageCounts, 80)
    }

    for (const tag of inferInterestTags(normalizedPath, input.type, input.metadata)) {
      current.counters.inferredInterests[tag] = (current.counters.inferredInterests[tag] ?? 0) + 1
    }
    current.counters.inferredInterests = cleanCountMap(current.counters.inferredInterests, 30)

    if (input.type !== 'dwell_heartbeat') {
      current.events = [
        {
          id: randomUUID(),
          type: input.type,
          path: normalizedPath,
          label: normalizedLabel,
          ...(input.metadata ? { metadata: input.metadata } : {}),
          createdAt: now,
        },
        ...current.events,
      ].slice(0, 250)
    }
  }

  await writeUserTelemetryRecord(db, userId, current)
  return { tracked: true, record: current }
}

export async function clearUserTelemetryHistory(
  db: Pick<PrismaClient, 'systemSetting'>,
  userId: string,
  includeProfile = false,
): Promise<UserTelemetryRecord> {
  const current = await readUserTelemetryRecord(db, userId)
  const next: UserTelemetryRecord = {
    consent: current.consent,
    profile: includeProfile ? { ...DEFAULT_PROFILE, interests: [] } : current.profile,
    device: null,
    counters: {
      ...DEFAULT_COUNTERS,
      routeVisits: {},
      routeDwellSeconds: {},
      featureCounts: {},
      modelUsageCounts: {},
      inferredInterests: {},
    },
    events: [],
  }
  await writeUserTelemetryRecord(db, userId, next)
  return next
}

export async function writeNotificationMeta(
  db: Pick<PrismaClient, 'systemSetting'>,
  notificationId: string,
  meta: NotificationAdMeta,
): Promise<void> {
  await db.systemSetting.upsert({
    where: { key: notificationMetaKey(notificationId) },
    create: {
      key: notificationMetaKey(notificationId),
      category: 'notification_meta',
      description: 'CTA and audience targeting metadata for workspace notification/ad pushes.',
      value: meta as unknown as Prisma.InputJsonValue,
    },
    update: {
      category: 'notification_meta',
      value: meta as unknown as Prisma.InputJsonValue,
    },
  })
}

export async function readNotificationMetaMap(
  db: Pick<PrismaClient, 'systemSetting'>,
  notificationIds: string[],
): Promise<Map<string, NotificationAdMeta>> {
  const map = new Map<string, NotificationAdMeta>()
  if (!notificationIds.length) return map
  const keys = notificationIds.map(notificationMetaKey)
  const rows = await db.systemSetting.findMany({
    where: { key: { in: keys } },
    select: { key: true, value: true },
  })
  for (const row of rows) {
    const id = row.key.replace(/^notification:meta:/, '')
    const val = asObject(row.value)
    if (!val) continue
    map.set(id, {
      ctaLabel: typeof val.ctaLabel === 'string' && val.ctaLabel.trim() ? val.ctaLabel.trim() : null,
      ctaUrl: typeof val.ctaUrl === 'string' && val.ctaUrl.trim() ? val.ctaUrl.trim() : null,
      targetInterest: typeof val.targetInterest === 'string' && val.targetInterest.trim() ? val.targetInterest.trim() : null,
    })
  }
  return map
}
