import { isoCountryOptions } from './iso-country-options.ts'

export const adultVideoSources = ['Eporner'] as const
export type AdultVideoSource = typeof adultVideoSources[number]

export type AdultVideoSearchResult = {
  id: string
  title: string
  url: string | null
  preview: string | null
  thumbnail?: string | null
  thumbnails?: string[]
  source: AdultVideoSource
  categories?: { slug: string; name: string }[]
  views?: number
  rating?: number
  popularityRank?: number
  duration?: number
  uploadDate?: string | null
  countryCode?: string | null
  languageCode?: string | null
  resolution?: string | null
}

export type DurationFilter = 'all' | 'short' | 'medium' | 'long'
export type RatingFilter = 'all' | '4' | '4.5'
export type UploadDateFilter = 'all' | 'day' | 'week' | 'month' | 'year'
export type ResolutionFilter = 'all' | '4k' | '1080p' | '720p' | 'hd'

export const RESOLUTION_OPTIONS: ReadonlyArray<{ value: ResolutionFilter; label: string }> = [
  { value: 'all', label: 'All resolutions' },
  { value: '4k', label: '4K / 2160p' },
  { value: '1080p', label: '1080p Full HD' },
  { value: '720p', label: '720p HD' },
  { value: 'hd', label: 'HD+' },
]

export const LANGUAGE_OPTIONS: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'all', label: 'All languages' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ja', label: 'Japanese' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'it', label: 'Italian' },
  { code: 'ru', label: 'Russian' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'ko', label: 'Korean' },
  { code: 'zh', label: 'Chinese' },
  { code: 'ar', label: 'Arabic' },
]

export const COUNTRY_OPTIONS: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'all', label: 'Worldwide' },
  ...isoCountryOptions.map(({ code, name }) => ({ code, label: name })),
]

const COUNTRY_SEARCH_KEYWORDS: Record<string, string> = {
  AR: 'argentine',
  AU: 'australian',
  AT: 'austrian',
  BD: 'bangladeshi',
  BE: 'belgian',
  BR: 'brazilian',
  CA: 'canadian',
  CH: 'swiss',
  CL: 'chilean',
  CN: 'chinese',
  CO: 'colombian',
  CZ: 'czech',
  DE: 'german',
  DK: 'danish',
  EG: 'egyptian',
  ES: 'spanish',
  FI: 'finnish',
  FR: 'french',
  GB: 'british',
  GR: 'greek',
  HU: 'hungarian',
  ID: 'indonesian',
  IE: 'irish',
  IL: 'israeli',
  IN: 'indian',
  IR: 'iranian',
  IT: 'italian',
  JP: 'japanese',
  KR: 'korean',
  MX: 'mexican',
  MY: 'malaysian',
  NL: 'dutch',
  NO: 'norwegian',
  NZ: 'new zealand',
  PE: 'peruvian',
  PH: 'filipina',
  PK: 'pakistani',
  PL: 'polish',
  PT: 'portuguese',
  RO: 'romanian',
  RU: 'russian',
  SA: 'saudi',
  SE: 'swedish',
  SG: 'singaporean',
  TH: 'thai',
  TR: 'turkish',
  TW: 'taiwanese',
  UA: 'ukrainian',
  US: 'american',
  VE: 'venezuelan',
  VN: 'vietnamese',
  ZA: 'south african',
}

const ISO_COUNTRY_NAME_BY_CODE = new Map<string, string>(
  isoCountryOptions.map(({ code, name }) => [code.toUpperCase(), name]),
)

const LANGUAGE_LABEL_BY_CODE = new Map<string, string>(
  LANGUAGE_OPTIONS
    .filter((option) => option.code !== 'all')
    .map((option) => [option.code.toLowerCase(), option.label.toLowerCase()]),
)

const RESOLUTION_SEARCH_KEYWORDS: Record<Exclude<ResolutionFilter, 'all'>, string> = {
  '4k': '4k',
  '1080p': '1080p',
  '720p': '720p',
  hd: 'hd',
}

/** Map an ISO alpha-2 country code to a search keyword, falling back to the ISO country name. */
export function countrySearchKeyword(code?: string): string | undefined {
  const normalized = code?.trim().toUpperCase()
  if (!normalized || normalized === 'ALL') return undefined
  if (COUNTRY_SEARCH_KEYWORDS[normalized]) return COUNTRY_SEARCH_KEYWORDS[normalized]
  const countryName = ISO_COUNTRY_NAME_BY_CODE.get(normalized)
  return countryName ? countryName.toLowerCase() : undefined
}

/** Map a language code from LANGUAGE_OPTIONS to its lowercase search keyword. */
export function languageSearchKeyword(code?: string): string | undefined {
  const normalized = code?.trim().toLowerCase()
  if (!normalized || normalized === 'all') return undefined
  return LANGUAGE_LABEL_BY_CODE.get(normalized)
}

/** Map a ResolutionFilter value to its Eporner search keyword. */
export function resolutionSearchKeyword(resolution?: string): string | undefined {
  const normalized = resolution?.trim().toLowerCase()
  if (!normalized || normalized === 'all') return undefined
  return RESOLUTION_SEARCH_KEYWORDS[normalized as Exclude<ResolutionFilter, 'all'>]
}

const dateWindowDays: Record<Exclude<UploadDateFilter, 'all'>, number> = {
  day: 1,
  week: 7,
  month: 30,
  year: 365,
}

function calendarDay(value: string | null | undefined): number | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const [, year, month, day] = match
  const timestamp = Date.UTC(Number(year), Number(month) - 1, Number(day))
  const parsed = new Date(timestamp)
  if (parsed.getUTCFullYear() !== Number(year) || parsed.getUTCMonth() + 1 !== Number(month) || parsed.getUTCDate() !== Number(day)) return null
  return timestamp
}

/** Client-side filters for metadata on results already loaded from a provider. */
export function filterAdultVideoResults<T extends AdultVideoSearchResult>(
  results: T[],
  durationFilter: DurationFilter = 'all',
  ratingFilter: RatingFilter = 'all',
  uploadDateFilter: UploadDateFilter = 'all',
  now: Date = new Date(),
): T[] {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const dateCutoff = uploadDateFilter === 'all' ? null : today - dateWindowDays[uploadDateFilter] * 86_400_000

  return results.filter((video) => {
    if (durationFilter !== 'all') {
      const duration = video.duration
      if (duration === undefined || duration === null) return false
      if (durationFilter === 'short' && duration >= 600) return false
      if (durationFilter === 'medium' && (duration < 600 || duration > 1800)) return false
      if (durationFilter === 'long' && duration <= 1800) return false
    }
    if (ratingFilter !== 'all') {
      const minimum = Number(ratingFilter)
      if (video.rating === undefined || video.rating < minimum) return false
    }
    if (dateCutoff !== null) {
      const uploaded = calendarDay(video.uploadDate)
      if (uploaded === null || uploaded < dateCutoff || uploaded > today) return false
    }
    return true
  })
}

export type AdultProviderCapabilities = {
  search: boolean
  pagination: 'page' | 'cursor' | 'none'
  exactResultCount: boolean
  fields: {
    duration: boolean
    uploadDate: boolean
    country: boolean
    language: boolean
    resolution: boolean
    categories: boolean
    creator: boolean
  }
  sorting: {
    relevance: boolean
    newest: boolean
    oldest: boolean
    trending: boolean
    popular: boolean
    quality: boolean
    duration: boolean
  }
  playback: 'authorized-embed' | 'link-out-only' | 'unavailable'
}

/** Eporner exposes duration, upload dates, popularity, and keyword-backed country, language, and resolution filtering. */
export const adultProviderCapabilities: Record<AdultVideoSource, AdultProviderCapabilities> = {
  Eporner: {
    search: true,
    pagination: 'page',
    exactResultCount: false,
    fields: {
      duration: true,
      uploadDate: true,
      country: true,
      language: true,
      resolution: true,
      categories: false,
      creator: false,
    },
    sorting: {
      relevance: false,
      newest: true,
      oldest: false,
      trending: true,
      popular: true,
      quality: false,
      duration: true,
    },
    playback: 'link-out-only',
  },
}

export type AdultSearchParams = {
  q?: string | string[]
  page?: string | string[]
  sort?: string | string[]
  country?: string | string[]
  language?: string | string[]
  resolution?: string | string[]
}

export type AdultVideoSort = 'views' | 'newest' | 'trending-week' | 'trending-month' | 'top-rated' | 'longest' | 'shortest'
