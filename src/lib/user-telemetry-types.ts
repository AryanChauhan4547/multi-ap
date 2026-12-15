export const INTEREST_OPTIONS = [
  'Coding & Software',
  'AI Agents & Automation',
  'Image & Video Creation',
  'Deep Research',
  'Data Science & Analytics',
  'Business & Marketing',
  'Education & Study',
] as const

export type InterestOption = (typeof INTEREST_OPTIONS)[number]

export const OCCUPATION_OPTIONS = [
  'Student',
  'Software Developer',
  'Content Creator',
  'Founder / Entrepreneur',
  'Researcher / Analyst',
  'Marketing & Growth',
  'Enterprise / Team',
  'Other',
] as const

export const AGE_GROUP_OPTIONS = [
  'Under 18',
  '18-24',
  '25-34',
  '35-44',
  '45+',
  'Prefer not to say',
] as const

export interface UserConsentState {
  acknowledgedAt: string | null
  essentialAccountAndSecurity: true
  usageAndRouteTracking: boolean
  deviceAndEnvironment: boolean
  personalProfileAndInterests: boolean
  personalizedAdsAndPush: boolean
  updatedAt: string | null
}

export interface UserPersonalProfile {
  fullName: string
  phone: string
  city: string
  country: string
  occupation: string
  organization: string
  ageGroup: string
  preferredLanguage: string
  marketingSource: string
  interests: string[]
}

export interface UserDeviceSnapshot {
  userAgent: string
  browser: string
  os: string
  deviceType: 'desktop' | 'tablet' | 'mobile'
  screenResolution: string
  viewport: string
  language: string
  timezone: string
  colorScheme: string
  connectionType: string | null
  referrerHost: string | null
  ipMasked: string | null
  ipFingerprint: string | null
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
  lastActivePath: string
  lastSeenAt: string
}

export type TelemetryEventType =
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
  | 'consent_updated'
  | 'profile_updated'

export interface UserTelemetryEvent {
  id: string
  type: TelemetryEventType
  path: string
  label: string
  metadata?: Record<string, string | number | boolean | null>
  createdAt: string
}

export interface UserEngagementCounters {
  totalPageViews: number
  totalFeatureEvents: number
  adImpressions: number
  adClicks: number
  totalSessionSeconds: number
  totalPromptsSent: number
  totalImagesGenerated: number
  totalModelSwitches: number
  routeVisits: Record<string, number>
  routeDwellSeconds: Record<string, number>
  featureCounts: Record<string, number>
  modelUsageCounts: Record<string, number>
  inferredInterests: Record<string, number>
  firstSeenAt: string | null
  lastSeenAt: string | null
}

export interface UserTelemetryRecord {
  consent: UserConsentState
  profile: UserPersonalProfile
  device: UserDeviceSnapshot | null
  counters: UserEngagementCounters
  events: UserTelemetryEvent[]
}

export interface NotificationAdMeta {
  ctaLabel: string | null
  ctaUrl: string | null
  targetInterest: string | null
}
