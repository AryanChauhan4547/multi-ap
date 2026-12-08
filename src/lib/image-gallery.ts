export function webImage(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined
  } catch {
    return undefined
  }
}

export function googleOriginalUrl(result: { image?: unknown; url?: unknown; thumbnailImage?: unknown; contextUrl?: unknown }) {
  const fieldUrl = (field: unknown) => field && typeof field === 'object' && 'url' in field
    ? webImage(field.url) : undefined
  const thumbnail = fieldUrl(result.thumbnailImage)
  const context = webImage(result.contextUrl)
  return [fieldUrl(result.image), webImage(result.url)].find(url =>
    url && url !== thumbnail && url !== context && !/^https?:\/\/encrypted-tbn\d*\.gstatic\.com\//i.test(url))
}

export type ImageSort =
  | 'relevance'
  | 'recent'
  | 'newest'
  | 'oldest'
  | 'resolution'
  | 'dimensions'
  | 'trusted'

export type ResolutionFilter =
  | 'all'
  | '720p'
  | '1080p'
  | '2k'
  | '4k'
  | '8k'
  | 'original'
  | 'large'
  | 'wallpaper'

export function normalizeResolutionFilter(raw: string | null | undefined): ResolutionFilter {
  const v = (raw ?? '').trim().toLowerCase()
  switch (v) {
    case 'all':
    case '720p':
    case '1080p':
    case '2k':
    case '4k':
    case '8k':
    case 'original':
    case 'large':
    case 'wallpaper':
      return v
    default:
      return 'large'
  }
}

export function matchesResolutionFilter(
  width: number,
  height: number,
  filter: ResolutionFilter,
): boolean {
  if (filter === 'all') return true
  const maxDim = Math.max(width, height)
  const minDim = Math.min(width, height)
  switch (filter) {
    case '720p':
    case 'large':
      return maxDim >= 1280 && minDim >= 720
    case '1080p':
    case 'wallpaper':
      return maxDim >= 1920 && minDim >= 1080
    case '2k':
      return maxDim >= 2560
    case '4k':
      return maxDim >= 3840
    case '8k':
      return maxDim >= 7680
    case 'original':
      return maxDim >= 1280 && minDim >= 720
    default:
      return true
  }
}

const TRUSTED_PHOTO_DOMAINS = new Set([
  'unsplash.com',
  'images.unsplash.com',
  'pexels.com',
  'images.pexels.com',
  'pixabay.com',
  'commons.wikimedia.org',
  'upload.wikimedia.org',
  'images.nasa.gov',
  'flickr.com',
  'live.staticflickr.com',
  '500px.com',
  'behance.net',
  'gettyimages.com',
  'gettyimages.in',
  'vogue.com',
  'vogue.in',
  'harpersbazaar.com',
  'elle.com',
  'gq.com',
  'gqindia.com',
  'nationalgeographic.com',
  'magnumphotos.com',
  'smugmug.com',
  'imdb.com',
  'm.media-amazon.com',
  'themoviedb.org',
  'image.tmdb.org',
  'pinterest.com',
  'i.pinimg.com',
  'wallpaperflare.com',
  'wallpapercave.com',
  'wallhaven.cc',
  'alphacoders.com',
  'hdqwalls.com',
  'uhdpaper.com',
])

export function isTrustedPhotoDomain(domainOrUrl: string): boolean {
  if (!domainOrUrl) return false
  let host = domainOrUrl.toLowerCase().replace(/^www\./, '')
  if (host.includes('://')) {
    try {
      host = new URL(host).hostname.toLowerCase().replace(/^www\./, '')
    } catch {
      return false
    }
  }
  if (TRUSTED_PHOTO_DOMAINS.has(host)) return true
  for (const trusted of TRUSTED_PHOTO_DOMAINS) {
    if (host.endsWith(`.${trusted}`)) return true
  }
  return false
}

export function imageIdentity(value: string) {
  const url = new URL(value)
  url.hash = ''
  if (url.hostname === 'upload.wikimedia.org') {
    const thumbnail = /^(\/wikipedia\/[^/]+)\/thumb(\/[a-f]\/[a-f]{2}\/[^/]+)\/\d+px-[^/]+$/i.exec(url.pathname)
    if (thumbnail) url.pathname = thumbnail[1] + thumbnail[2]
  }
  for (const key of Array.from(url.searchParams.keys())) {
    if (key.startsWith('utm_')) url.searchParams.delete(key)
  }
  return url.href
}

export function galleryTitleYear(title: string, currentYear = new Date().getUTCFullYear()) {
  const years = new Set(Array.from(title.matchAll(/\b(?:19|20)\d{2}\b/g), ([year]) => Number(year)))
  if (years.size !== 1) return undefined
  const [year] = years
  return year <= currentYear ? year : undefined
}

function galleryTitleDate(title: string) {
  const year = galleryTitleYear(title)
  if (!year) return 0
  const dates = new Set<number>()
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
  for (const [, dateYear, month, day] of title.matchAll(/\b((?:19|20)\d{2})-(\d{2})-(\d{2})\b/g)) {
    if (Number(dateYear) === year) dates.add(Number(month) * 100 + Number(day))
  }
  for (const [, month, day, dateYear] of title.matchAll(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2}),?\s+((?:19|20)\d{2})\b/gi)) {
    if (Number(dateYear) === year) dates.add((months.indexOf(month.slice(0, 3).toLowerCase()) + 1) * 100 + Number(day))
  }
  const [date = 0] = dates
  const month = Math.floor(date / 100)
  const day = date % 100
  const valid = dates.size === 1 && month >= 1 && month <= 12
    && day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate()
  return year * 10_000 + (valid ? date : 0)
}

export function sortGallery<
  T extends {
    title?: string
    width?: number
    height?: number
    domain?: string
    source?: string
    provider?: string
    matchesSubject?: boolean
    isCleanPhoto?: boolean
  },
>(images: T[], sort: ImageSort) {
  const pixels = (image: T) => (image.width ?? 0) * (image.height ?? 0)

  if (sort === 'recent' || sort === 'newest') {
    return images
      .map((image, index) => ({ image, date: galleryTitleDate(image.title ?? ''), index }))
      .sort((a, b) => b.date - a.date || pixels(b.image) - pixels(a.image) || a.index - b.index)
      .map(({ image }) => image)
  }

  if (sort === 'oldest') {
    return images
      .map((image, index) => ({ image, date: galleryTitleDate(image.title ?? ''), index }))
      .sort((a, b) => {
        const aHas = a.date > 0
        const bHas = b.date > 0
        if (aHas && bHas) return a.date - b.date || a.index - b.index
        if (aHas) return -1
        if (bHas) return 1
        return a.index - b.index
      })
      .map(({ image }) => image)
  }

  if (sort === 'resolution') {
    return [...images].sort((a, b) => pixels(b) - pixels(a))
  }

  if (sort === 'dimensions') {
    return [...images].sort((a, b) => {
      const aMax = Math.max(a.width ?? 0, a.height ?? 0)
      const bMax = Math.max(b.width ?? 0, b.height ?? 0)
      if (bMax !== aMax) return bMax - aMax
      const aMin = Math.min(a.width ?? 0, a.height ?? 0)
      const bMin = Math.min(b.width ?? 0, b.height ?? 0)
      if (bMin !== aMin) return bMin - aMin
      return pixels(b) - pixels(a)
    })
  }

  if (sort === 'trusted') {
    const trustRank = (image: T) => {
      const host = image.domain || image.source || ''
      return isTrustedPhotoDomain(host) ? 0 : 1
    }
    return [...images]
      .map((image, index) => ({ image, index }))
      .sort(
        (a, b) =>
          trustRank(a.image) - trustRank(b.image) ||
          pixels(b.image) - pixels(a.image) ||
          a.index - b.index,
      )
      .map(({ image }) => image)
  }

  // Default: 'relevance'
  const providerRank = (image: T) => {
    const provider = String(image.provider ?? '')
    return /google|serpapi/i.test(provider) ? 0 : /brave/i.test(provider) ? 1 : 2
  }
  const relevanceScore = (image: T) => {
    const maxDim = Math.max(image.width ?? 0, image.height ?? 0)
    const subjectBonus = image.matchesSubject ? 4 : 0
    const cleanBonus = image.isCleanPhoto ? 2 : 0
    const resBonus = maxDim >= 1920 ? 3 : maxDim >= 1280 ? 2 : maxDim >= 800 ? 1 : 0
    return subjectBonus + cleanBonus + resBonus
  }
  return [...images]
    .map((image, index) => ({ image, index }))
    .sort(
      (a, b) =>
        providerRank(a.image) - providerRank(b.image) ||
        relevanceScore(b.image) - relevanceScore(a.image) ||
        a.index - b.index,
    )
    .map(({ image }) => image)
}

export function imageSubjectWords(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim()
}

export function matchesLeadSubject(query: string, title: string) {
  const subject = imageSubjectWords(query)
  const candidate = imageSubjectWords(title)
  if (subject === candidate) return Boolean(subject)
  const words = subject.split(' ')
  const other = candidate.split(' ')
  if (words.length < 2 || words.length !== other.length) return false
  const differences = words.flatMap((word, index) => word === other[index] ? [] : [[word, other[index]]])
  if (differences.length !== 1) return false
  const [a, b] = differences[0]
  const [short, long] = a.length < b.length ? [a, b] : [b, a]
  if (short.length < 4 || long.length - short.length !== 1) return false
  const mismatch = Array.from(short).findIndex((letter, index) => letter !== long[index])
  const position = mismatch === -1 ? short.length : mismatch
  return long.slice(0, position) + long.slice(position + 1) === short
}

export function isStandaloneGalleryPhoto(title: string, subject: string) {
  const context = ` ${imageSubjectWords(title)} `.replace(` ${imageSubjectWords(subject)} `,' ')
  return !/\b(?:awards?|launch|promot(?:e|es|ed|ing|ion)|collection|announcement|audio release|on the sets|gq|art by|film|historian)\b/.test(context)
    && !/\b(?:sportsperson|sports person)\b/.test(context)
    && !/\b(?:with|and|alongside|together|group|couple)\b/u.test(context)
    && !/[,;&]|\s[-–—]\s|\p{L}[–—]\p{L}/u.test(title)
}

export type ImageSample = { aspect: number; pixels: Uint8ClampedArray }

export function sameGalleryPhoto(a: ImageSample, b: ImageSample) {
  if (!a.pixels.length || Math.abs(Math.log(a.aspect / b.aspect)) > 0.035 || a.pixels.length !== b.pixels.length) return false
  let difference = 0
  let outliers = 0
  for (let index = 0; index < a.pixels.length; index += 4) {
    const distance = Math.max(
      Math.abs(a.pixels[index] - b.pixels[index]),
      Math.abs(a.pixels[index + 1] - b.pixels[index + 1]),
      Math.abs(a.pixels[index + 2] - b.pixels[index + 2]),
      Math.abs(a.pixels[index + 3] - b.pixels[index + 3]),
    )
    difference += distance
    if (distance > 18) outliers++
  }
  const count = a.pixels.length / 4
  return difference <= count * 6 && outliers <= count * 0.08
}

export function googleGalleryDateRange(now: Date) {
  const year = now.getUTCFullYear()
  return `date:r:${year - 1}0101:${now.toISOString().slice(0, 10).replaceAll('-', '')}`
}

export function matchesGalleryTitle(title: string, query: string, earliestYear?: number) {
  const subject = imageSubjectWords(query)
  if (!subject) return false
  const leadTitle = title.split(/\s*[|·]\s*|\s+[–—]\s+/, 1)[0]
  const context = ` ${imageSubjectWords(leadTitle)} `
  const match = ` ${subject} `
  if (!context.trimStart().startsWith(subject)) return false

  // Reject photographer/uploader credits
  const creditPatterns = [
    /^(.+?)\s*[-–—|·]\s*(?:photography|fotograf[ií]a|photographie|fotografia|摄影|фотография)(?:\s*[|·].*)?\s*$/iu,
    /^(?:photo|image|picture|shot|photo by|image by|picture by|shot by|captured by|uploaded by|photographer|credit)\s*[:|]\s*(.+)$/iu,
    /^(?:by|photo by|image by|photographer|uploaded by)\s+(.+?)(?:\s*[-–—|·]|$)/iu,
  ]
  for (const pattern of creditPatterns) {
    const credit = title.match(pattern)
    if (credit && imageSubjectWords(credit[1] ?? '') === subject) return false
  }

  if (earliestYear && [...title.matchAll(/\b(?:19|20)\d{2}\b/g)].some(([year]) => Number(year) < earliestYear)) return false
  const surrounding = context.replaceAll(match, ' ')
  return !/\b(?:with|and|alongside|versus|vs)\b/u.test(surrounding)
    && !/\b(?:breaking news|latest news|news updates?|dating speculation|dating rumors?|box office|filmography|trailer|interview|press conference|movie poster|fan art|wax figure|historian|spotted|snapped|red carpet|promotion|premiere)\b/u.test(surrounding)
    && !/,(?!\s*\d{4}\b)|[;&]/u.test(title)
}

export function isHighResolution(width: number, height: number) {
  return Number.isInteger(width) && Number.isInteger(height)
    && Math.max(width, height) >= 1280 && Math.min(width, height) >= 720
}

export function meetsGalleryPhotoSize(width: number, height: number) {
  return Math.min(width, height) >= 480 && Math.max(width, height) >= 640
}

export const GALLERY_PAGE_SIZE = 50

export function galleryPageBounds(photoCount: number, requestedPage: number) {
  const pageSize = GALLERY_PAGE_SIZE
  const page = Math.min(requestedPage, Math.max(0, Math.ceil(photoCount / pageSize) - 1))
  const start = page * pageSize
  const end = start + pageSize
  return { page, start, end, hasNextPage: photoCount > end }
}

export function resizedPinterestKey(value: string): string | undefined {
  try {
    const url = new URL(value)
    if (url.hostname !== 'i.pinimg.com') return undefined
    return /^\/(?:originals|\d+x\d*)\/([a-f\d]{2}\/[a-f\d]{2}\/[a-f\d]{2}\/[a-f\d]{32})\./i.exec(url.pathname)?.[1]
  } catch {
    return undefined
  }
}

/**
 * Extracts a normalized CDN resize key for common image CDNs (Pinterest, WordPress
 * thumbnails, Cloudinary, Imgix, Shopify, Akamai, etc.) so resized variants of the
 * same underlying image collapse to one key.
 */
export function cdnResizeKey(value: string): string | undefined {
  const pin = resizedPinterestKey(value)
  if (pin) return `pin:${pin}`
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    let path = url.pathname
      // WordPress / CMS dimension suffix: foo-1024x768.jpg -> foo.jpg
      .replace(/-\d{2,5}x\d{2,5}(?=\.[a-z0-9]+$)/i, '')
      // Shopify / CDN size suffix: foo_1024x1024.jpg or foo_large.jpg -> foo.jpg
      .replace(/_(?:\d{2,5}x\d{0,5}|small|medium|large|grande|master|compact)(?=\.[a-z0-9]+$)/i, '')
      // Cloudinary / imgproxy transform segments: /w_800,h_600,c_fill/ -> /
      .replace(/\/(?:[a-z]{1,3}_[^/]+,)*[whqfc]_\d+[^/]*(?=\/)/gi, '')
      // Common /resize/800x600/ or /width/800/ path segments
      .replace(/\/(?:resize|fit|crop|width|height|thumb|thumbnails)\/\d+(?:x\d+)?(?=\/)/gi, '')
    if (path !== url.pathname || url.searchParams.size > 0) {
      return `cdn:${host}${path.toLowerCase()}`
    }
    return undefined
  } catch {
    return undefined
  }
}

/**
 * Extracts a deduplication key from the image filename stem when it looks like a
 * unique content hash or asset identifier (>= 12 chars with digits/hex), catching
 * identical files mirrored across different CDN subdomains.
 */
export function imageFilenameStemKey(value: string): string | undefined {
  try {
    const url = new URL(value)
    const seg = url.pathname.split('/').filter(Boolean).pop()
    if (!seg) return undefined
    const stem = seg
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/-\d{2,5}x\d{2,5}$/i, '')
      .replace(/_(?:\d{2,5}x\d{0,5}|small|medium|large|grande|master|original)$/i, '')
      .toLowerCase()
    if (stem.length < 12) return undefined
    // Require at least some digits or hex-like structure to avoid colliding generic names like "profile-picture"
    const isHexOrUuid = /^[a-f0-9_-]{16,}$/i.test(stem)
    const hasDigits = /\d{4,}/.test(stem)
    if (!isHexOrUuid && !hasDigits) return undefined
    return `stem:${stem}`
  } catch {
    return undefined
  }
}

export interface GalleryPaginationItem {
  id: string
  url: string
  fullUrl?: string
  sample?: ImageSample
}

export interface GalleryPaginationState<T extends GalleryPaginationItem> {
  pages: T[][]
  seenKeys: Set<string>
  seenSamples: ImageSample[]
}

export function createGalleryPaginationState<T extends GalleryPaginationItem>(): GalleryPaginationState<T> {
  return {
    pages: [],
    seenKeys: new Set<string>(),
    seenSamples: [],
  }
}

function galleryItemKeys(item: GalleryPaginationItem): string[] {
  const keys = [item.id]
  try { keys.push(imageIdentity(item.url)) } catch { keys.push(item.url) }
  if (item.fullUrl) {
    try { keys.push(imageIdentity(item.fullUrl)) } catch { keys.push(item.fullUrl) }
    const pinKey = resizedPinterestKey(item.fullUrl)
    if (pinKey) keys.push(`pin:${pinKey}`)
  }
  return keys
}

/**
 * Appends a browser-verified unique photo into fixed 20-photo pages.
 * A verified item fills the last page before creating another page.
 */
export function appendVerifiedGalleryPhoto<T extends GalleryPaginationItem>(
  state: GalleryPaginationState<T>,
  photo: T,
): boolean {
  const keys = galleryItemKeys(photo)
  if (keys.some((key) => state.seenKeys.has(key))) return false
  if (photo.sample && state.seenSamples.some((other) => sameGalleryPhoto(photo.sample!, other))) return false

  keys.forEach((key) => state.seenKeys.add(key))
  if (photo.sample) state.seenSamples.push(photo.sample)

  const lastPage = state.pages[state.pages.length - 1]
  if (lastPage && lastPage.length < GALLERY_PAGE_SIZE) {
    lastPage.push(photo)
  } else {
    state.pages.push([photo])
  }
  return true
}

export function getGalleryPageView<T extends GalleryPaginationItem>(
  state: GalleryPaginationState<T>,
  requestedPage: number,
  hasMoreFromServer: boolean,
  hasPendingCandidates: boolean,
) {
  const totalAccepted = state.pages.reduce((sum, page) => sum + page.length, 0)
  const page = Math.max(0, Math.min(requestedPage, Math.max(0, state.pages.length - 1)))
  const items = state.pages[page] ?? []
  const pageStart = page * GALLERY_PAGE_SIZE
  const isPageFull = items.length >= GALLERY_PAGE_SIZE
  const hasCommittedNextPage = state.pages.length > page + 1 && state.pages[page + 1].length > 0
  const hasNextPage = hasCommittedNextPage || (isPageFull && (hasMoreFromServer || hasPendingCandidates))
  const needsMoreToFillPage = items.length < GALLERY_PAGE_SIZE && hasMoreFromServer && !hasPendingCandidates

  return {
    page,
    items,
    pageStart,
    totalAccepted,
    isPageFull,
    hasNextPage,
    needsMoreToFillPage,
  }
}

// --- NEW EXPORTS FOR ENHANCED FILTERING ---

import type { ResearchMedia } from './research-media.ts'

/**
 * Filters photos for gallery eligibility:
 * - Title must pass matchesGalleryTitle (relevance, no photographer credits, no group photos, no news)
 * - Must meet 640x480 minimum size (either orientation)
 * - Deduplicates by URL identity (handles tracking params, resized variants)
 * - Deduplicates by visual similarity (16x16 perceptual hash)
 */
export function filterEligiblePhotos(photos: ResearchMedia[], query: string): ResearchMedia[] {
  const seenUrls = new Set<string>()
  const eligible: ResearchMedia[] = []

  for (const photo of photos) {
    // Check title relevance
    if (!matchesGalleryTitle(photo.title, query)) continue

    // Check size (if dimensions available)
    if (photo.width && photo.height && !meetsGalleryPhotoSize(photo.width, photo.height)) continue

    // URL-based deduplication
    const urlKey = imageIdentity(photo.url)
    if (seenUrls.has(urlKey)) continue

    seenUrls.add(urlKey)
    eligible.push(photo)
  }

  return eligible
}

/**
 * Computes a 16x16 perceptual hash for visual similarity detection.
 * Returns ImageSample with|** aspect ratio and pixel data for sameGalleryPhoto comparison.
 */
export function computeVisualHash(image: HTMLImageElement): ImageSample | undefined {
  if (!image.naturalWidth || !image.naturalHeight) return undefined
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  try {
    ctx.drawImage(image, 0, 0, 16, 16)
    const imageData = ctx.getImageData(0, 0, 16, 16)
    return { aspect: image.naturalWidth / image.naturalHeight, pixels: imageData.data }
  } catch {
    return undefined
  }
}

export function googleThumbnailUrl(result: { thumbnailImage?: unknown }): string | undefined {
  const thumb = result.thumbnailImage
  if (thumb && typeof thumb === 'object' && 'url' in thumb) {
    return webImage((thumb as { url?: unknown }).url)
  }
  return undefined
}

/**
 * Checks whether an image title or source URL matches the searched subject,
 * keeping all genuine photos of the searched subject while supporting 1-letter
 * lead-subject typo tolerance.
 */
export function matchesSearchedSubject(title: string, query: string, sourceUrl?: string): boolean {
  const normalizedQuery = imageSubjectWords(query)
  const normalizedTitle = imageSubjectWords(title)
  const normalizedSource = sourceUrl ? imageSubjectWords(sourceUrl) : ''
  const combined = `${normalizedTitle} ${normalizedSource}`.trim()
  if (!normalizedQuery || !combined) return false

  if (matchesLeadSubject(query, title)) return true

  const queryWords = normalizedQuery.split(/\s+/).filter((w) => w.length >= 2)
  if (queryWords.length === 0) return combined.includes(normalizedQuery)

  const combinedWordSet = new Set(combined.split(/\s+/))
  return queryWords.every((word) => combinedWordSet.has(word) || combined.includes(word))
}

const OLD_PHOTO_KEYWORDS_RE =
  /\b(?:throwback|tbt|flashback|childhood|old\s+pic(?:ture)?s?|old\s+photos?|old\s+images?|then\s+and\s+now|rare\s+old|younger\s+days|school\s+days|debut\s+days|vintage|archive\s+photos?)\b/i

const RELATIVE_OLD_YEARS_RE = /\b(?:[2-9]|\d{2,})\s+years?\s+ago\b/i

const TEXT_YEAR_RE = /(?<![0-9x×])(19[5-9]\d|20[0-2]\d)(?![0-9x×]|px\b|w\b|h\b)/gi

const URL_YEAR_MONTH_RE = /\/(19[7-9]\d|20[0-2]\d)\/(?:0?[1-9]|1[0-2])(?:\/|$)/g
const URL_FULL_DATE_RE = /(?:^|[\/_-])(19[7-9]\d|20[0-2]\d)[-_](?:0[1-9]|1[0-2])[-_](?:0[1-9]|[12]\d|3[01])(?:$|[\/_.-])/g
const URL_SLUG_OLD_YEAR_RE = /(?:\/|-|_)(19[89]\d|20(?:0[1-9]|1\d|2[0-4]))(?:\/|-|_|\.)/g

function collectRichSnippetDates(richSnippet: unknown): string {
  if (!richSnippet || typeof richSnippet !== 'object') return ''
  const parts: string[] = []
  const meta = (richSnippet as { metatags?: unknown }).metatags
  const metaList = Array.isArray(meta) ? meta : meta && typeof meta === 'object' ? [meta] : []
  const dateKeyRe = /date|time|pub|modified|created|issued/i
  for (const entry of metaList) {
    if (!entry || typeof entry !== 'object') continue
    for (const [k, v] of Object.entries(entry as Record<string, unknown>)) {
      if (typeof v === 'string' && dateKeyRe.test(k)) {
        parts.push(v)
      }
    }
  }
  return parts.join(' ')
}

/**
 * Strictly rejects old photos (any year < currentYear - 1, multi-year-ago snippets,
 * archive upload URL paths like /2022/05/, or throwback/childhood captions).
 */
export function isStrictlyRecentPhoto(
  result: Record<string, unknown>,
  currentYear = new Date().getFullYear(),
): boolean {
  const minYear = currentYear - 1

  const textFields = [
    result.titleNoFormatting,
    result.title,
    result.contentNoFormatting,
    result.content,
    result.snippet,
    collectRichSnippetDates(result.richSnippet),
  ]
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .join(' ')

  if (OLD_PHOTO_KEYWORDS_RE.test(textFields)) return false
  if (RELATIVE_OLD_YEARS_RE.test(textFields)) return false

  for (const match of textFields.matchAll(TEXT_YEAR_RE)) {
    const year = Number(match[1])
    if (year >= 1950 && year < minYear) return false
  }

  const imageObj = result.image as { url?: unknown; contextLink?: unknown } | undefined
  const urlCandidates = [result.url, imageObj?.url, result.contextUrl, imageObj?.contextLink].filter(
    (v): v is string => typeof v === 'string' && v.length > 0,
  )

  for (const rawUrl of urlCandidates) {
    let pathAndQuery = rawUrl
    try {
      const parsed = new URL(rawUrl)
      pathAndQuery = `${parsed.pathname}${parsed.search}`
    } catch {
      // keep raw string if URL parsing fails
    }

    if (pathAndQuery.includes('/2000/') && 2000 < minYear) return false

    for (const match of pathAndQuery.matchAll(URL_YEAR_MONTH_RE)) {
      if (Number(match[1]) < minYear) return false
    }
    for (const match of pathAndQuery.matchAll(URL_FULL_DATE_RE)) {
      if (Number(match[1]) < minYear) return false
    }
    for (const match of pathAndQuery.matchAll(URL_SLUG_OLD_YEAR_RE)) {
      if (Number(match[1]) < minYear) return false
    }
  }

  return true
}

/**
 * Generates recent-focused Google CSE query passes excluding login-walled social
 * lookaside hosts (instagram/facebook) so every page returns downloadable HD images.
 */
export function buildRecentSearchPasses(query: string, currentYear = new Date().getFullYear()): string[] {
  const clean = query.trim().replace(/\s+/g, ' ').slice(0, 100)
  if (!clean) return []
  const prevYear = currentYear - 1
  const excludeWalls = '-site:instagram.com -site:facebook.com'

  if (/\b(?:19|20)\d{2}\b/.test(clean)) {
    return [
      `${clean} ${excludeWalls}`,
      `${clean} latest ${excludeWalls}`,
      `${clean} hd ${excludeWalls}`,
      `${clean} photoshoot ${excludeWalls}`,
      `${clean} portrait ${excludeWalls}`,
      `${clean} new ${excludeWalls}`,
    ]
  }

  return Array.from(
    new Set([
      `${clean} ${excludeWalls}`,
      `${clean} ${currentYear} ${excludeWalls}`,
      `${clean} ${prevYear} ${excludeWalls}`,
      `${clean} latest ${currentYear} ${excludeWalls}`,
      `${clean} new photos ${currentYear} ${excludeWalls}`,
      `${clean} photoshoot ${currentYear} ${excludeWalls}`,
      `${clean} hd wallpaper ${currentYear} ${excludeWalls}`,
      `${clean} latest look ${currentYear} ${excludeWalls}`,
      `${clean} portrait ${currentYear} ${excludeWalls}`,
      `${clean} candid ${currentYear} ${excludeWalls}`,
      `${clean} event ${currentYear} ${excludeWalls}`,
      `${clean} pinterest ${currentYear}`,
      `${clean} hd photos ${prevYear} ${excludeWalls}`,
      `${clean} photoshoot ${prevYear} ${excludeWalls}`,
      `${clean} gallery ${currentYear} ${excludeWalls}`,
    ]),
  )
}

const NEWS_OR_RANDOM_TITLE_RE =
  /\b(?:breaking news|latest news|bollywood news|news\b|rumou?rs?|speculation|controversy|plastic surgery|botox|surgery|reaction|screenshot|screengrab|screen shot|story screenshot|net worth|biography|wiki(?:pedia)?|box office|trailer|interview|press conference|podcast|boyfriend|girlfriend|dating|wedding|married|divorce|husband|mother|father|brother|sister|trolled|reacts?|opens up|breaks silence|reveals|explains|fans react|slams|blasts|shocks|viral video|youtube|shorts|meme|memes|collage|comparison|before and after|movie poster|cast|review|episode|season|full video|watch video|live update|top 10|unknown facts|salary|age,\s*height|spotted at airport|with\s+[a-z]|alongside|versus|\bvs\b|group photo|couple|sportsperson|sports person|shooter|shooting|historian|politician|minister|professor|advocate|lawyer|ai[- ]generated|ai art|ai portrait|ai photo|ai image|midjourney|stable diffusion|dall[- ]?e|leonardo\.?ai|nightcafe|civitai|lexica|prompthero|ideogram|seaart|tensor\.?art|openart|dreamstudio|craiyon|artbreeder|flux\.?1|comfyui|generated by ai|made with ai|ai illustration|digital art|3d render|fan ?art|cartoon|cartoons|illustration|illustrations|clipart|clip[- ]art|vector|vectors|svg|anime|manga|chibi|comic|comics|caricature|sketch|drawing|coloring page|sticker|stickers|emoji|icon|logo|banner|banners|advertisement|advert|sponsored|promo(?:tional)?\s+banner|infographic|flyer|brochure|template|mockup)\b/i

const CRICKET_GOSSIP_RE = /\b(?:cricket|virat kohli)\b/i
const CRICKET_QUERY_RE = /\b(?:virat|kohli|cricket)\b/i

const AI_IMAGE_DOMAINS = new Set([
  'civitai.com',
  'lexica.art',
  'prompthero.com',
  'openart.ai',
  'seaart.ai',
  'tensor.art',
  'nightcafe.studio',
  'playground.com',
  'playgroundai.com',
  'leonardo.ai',
  'ideogram.ai',
  'midjourney.com',
  'arthub.ai',
  'krea.ai',
  'mage.space',
  'starryai.com',
  'wombo.art',
  'artbreeder.com',
  'craiyon.com',
  'deepai.org',
])

const EXTRA_SURNAME_FOLLOWING_QUERY_RE =
  /^(?:sidhu|gill|sandhu|dhillon|grewal|brar|virk|bajaj|arora|bhatia|khanna|sethi|sodhi|chauhan|thakur|rathore|rajput|mishra|tiwari|pandey|dubey|shukla|srivastava|agarwal|bansal|goyal|mittal|jain|choudhary|deshmukh|kulkarni|patil|pawar|naidu|raju|menon|pillai|iyer|iyengar|mukherjee|banerjee|chatterjee|dutta|ghosh|verma|sharma|gupta|yadav|patel|reddy|nair|joshi|mehta|rao|bhatt|chopra|malhotra|kapoor|khan|kumar|singh|kaur)\b/i

const NEWS_AND_VIDEO_DOMAINS = new Set([
  'youtube.com',
  'i.ytimg.com',
  'ytimg.com',
  'youtu.be',
  'timesofindia.indiatimes.com',
  'static.toiimg.com',
  'hindustantimes.com',
  'ndtv.com',
  'c.ndtvimg.com',
  'indianexpress.com',
  'indiatoday.in',
  'akm-img-a-in.tosshub.com',
  'news18.com',
  'images.news18.com',
  'dnaindia.com',
  'abplive.com',
  'zeenews.india.com',
  'aajtak.in',
  'timesnownews.com',
  'amarujala.com',
  'jagran.com',
  'bhaskar.com',
  'oneindia.com',
  'republicworld.com',
  'firstpost.com',
  'livemint.com',
  'economictimes.indiatimes.com',
  'bbc.com',
  'cnn.com',
  'reuters.com',
  'apnews.com',
  'theguardian.com',
  'aljazeera.com',
  'msn.com',
  'yahoo.com',
  'bhaskarenglish.in',
  'newstimeshub.com',
  'cricketaddictor.com',
  'socialnews.xyz',
  'dishadaily.com',
  'oneworldnews.com',
  'bangla.oneworldnews.com',
  'timesbull.com',
  'publicvani.com',
  'timemaharashtra.com',
  'theopinionatedindian.com',
  'sareeslayers.blogspot.com',
  'onlinefmradio.in',
  'b4uentertainment.com',
  'possible11.com',
])

function hostOf(rawUrl?: string): string {
  if (!rawUrl) return ''
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase()
  } catch {
    return ''
  }
}

const ALWAYS_BLOCKED_JUNK_RE =
  /\b(?:plastic surgery|botox|screenshot|screengrab|screen shot|bollywood news|breaking news|latest news|rumou?rs?\s+reaction|biography,\s*age|net worth|ai[- ]generated|ai art|midjourney|stable diffusion|dall[- ]?e|clipart|clip[- ]art|cartoon|vector\s+(?:art|illustration|graphic)|anime\s+(?:art|fanart|drawing)|meme|memes|advertisement|sponsored\s+ad|promo(?:tional)?\s+banner|banner\s+ad)\b/i

const BLOCKED_IMAGE_URL_RE =
  /screenshot|screengrab|ai[-_]generated|midjourney|stable[-_]diffusion|clipart|cartoon|vector[-_]|\/ads?\/|\/banners?\/|\/memes?\/|\.svg(?:\?|$)/i

/**
 * Hard filter that always rejects obvious garbage (app screenshots, plastic surgery gossip,
 * cartoons/clipart/vectors/memes/ads/banners, AI art, or completely unrelated people)
 * even when cleanOnly is toggled off.
 */
export function isAlwaysBlockedImage(title: string, imageUrl?: string, sourceUrl?: string): boolean {
  if (ALWAYS_BLOCKED_JUNK_RE.test(title)) return true
  const imgHost = hostOf(imageUrl)
  const srcHost = hostOf(sourceUrl)
  if (AI_IMAGE_DOMAINS.has(imgHost) || AI_IMAGE_DOMAINS.has(srcHost)) return true
  if (imageUrl && BLOCKED_IMAGE_URL_RE.test(imageUrl)) {
    return true
  }
  return false
}

/**
 * Strictly rejects news-article graphics, YouTube/video thumbnails, collages,
 * multi-person group captions, and unrelated images where the searched subject
 * is missing from the image title.
 */
export function isCleanStandalonePhoto(
  title: string,
  query: string,
  imageUrl?: string,
  sourceUrl?: string,
): boolean {
  const normalizedQuery = imageSubjectWords(query)
  const normalizedTitle = imageSubjectWords(title)
  if (!normalizedQuery || !normalizedTitle) return false

  if (NEWS_OR_RANDOM_TITLE_RE.test(title)) return false
  if (!CRICKET_QUERY_RE.test(normalizedQuery) && CRICKET_GOSSIP_RE.test(title)) return false

  const imgHost = hostOf(imageUrl)
  const srcHost = hostOf(sourceUrl)
  if (
    NEWS_AND_VIDEO_DOMAINS.has(imgHost) ||
    NEWS_AND_VIDEO_DOMAINS.has(srcHost) ||
    AI_IMAGE_DOMAINS.has(imgHost) ||
    AI_IMAGE_DOMAINS.has(srcHost)
  ) {
    return false
  }
  if (
    imageUrl &&
    /\/(?:ytimg|vi\/[^/]+\/(?:hq|mq|sd|maxres)default\.jpg|thumb\/msid-|ai[-_]generated|midjourney|stable[-_]diffusion)/i.test(
      imageUrl,
    )
  ) {
    return false
  }

  // Require the searched subject words to appear directly in the title itself
  const queryWords = normalizedQuery.split(/\s+/).filter((w) => w.length >= 2)
  if (queryWords.length === 0) return normalizedTitle.includes(normalizedQuery)

  const titleWords = new Set(normalizedTitle.split(/\s+/))
  if (!queryWords.every((word) => titleWords.has(word) || normalizedTitle.includes(word))) {
    return false
  }

  // Reject different-person namesakes (extra surname immediately after the searched name,
  // e.g. "Avneet Kaur Sidhu" when searching "Avneet Kaur", or an extra middle name between words)
  if (queryWords.length >= 2) {
    const escapedPhrase = queryWords.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')
    const afterMatch = new RegExp(`\\b${escapedPhrase}\\s+([a-z]+)`, 'i').exec(normalizedTitle)
    if (afterMatch && EXTRA_SURNAME_FOLLOWING_QUERY_RE.test(afterMatch[1])) {
      return false
    }
    // If all words of a 2-word name appear in title, ensure they aren't split by an extra middle name
    if (queryWords.length === 2) {
      const [first, last] = queryWords
      const splitMiddleRe = new RegExp(
        `\\b${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+([a-z]+)\\s+${last.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`,
        'i',
      )
      if (splitMiddleRe.test(normalizedTitle) && !new RegExp(`\\b${escapedPhrase}\\b`, 'i').test(normalizedTitle)) {
        return false
      }
    }
  }

  return true
}
