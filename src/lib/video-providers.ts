import 'server-only'

export interface VideoSearchProvider {
  readonly providerKey: 'youtube' | 'vimeo' | 'dailymotion'
  readonly name: string
  search(query: string, options: VideoSearchOptions, signal?: AbortSignal): Promise<VideoSearchResult[]>
  getVideoDetails(videoId: string, signal?: AbortSignal): Promise<VideoDetails | null>
}

export interface VideoSearchOptions {
  maxResults?: number
  orderBy?: 'relevance' | 'date' | 'viewCount' | 'rating'
  duration?: 'short' | 'medium' | 'long'
  safeSearch?: 'strict' | 'moderate' | 'none'
  pageToken?: string
}

export interface VideoSearchResult {
  id: string
  title: string
  description: string
  thumbnailUrl: string
  channelTitle: string
  channelId: string
  publishedAt: string
  duration: string
  viewCount: number
  provider: 'youtube' | 'vimeo' | 'dailymotion'
  embedUrl: string
  isEmbeddable: boolean
}

export interface VideoDetails extends VideoSearchResult {
  tags: string[]
  categoryId: string
  defaultLanguage?: string
  defaultAudioLanguage?: string
  dimension: string
  definition: string
  caption: boolean
  licensedContent: boolean
  regionRestriction?: {
    allowed?: string[]
    blocked?: string[]
  }
  contentRating?: {
    ytRating?: string
    mpaaRating?: string
    tvpgRating?: string
  }
}

export interface UnifiedSearchResult {
  videos: VideoSearchResult[]
  nextPageTokens: Record<string, string>
  totalResults: number
  providers: string[]
}

const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY
const VIMEO_ACCESS_TOKEN = process.env.VIMEO_ACCESS_TOKEN
const DAILYMOTION_API_KEY = process.env.DAILYMOTION_API_KEY

function parseDuration(isoDuration: string): string {
  const match = isoDuration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/)
  if (!match) return '0:00'
  const hours = parseInt(match[1] || '0')
  const minutes = parseInt(match[2] || '0')
  const seconds = parseInt(match[3] || '0')
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function parseDailymotionDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }
  return `${minutes}:${secs.toString().padStart(2, '0')}`
}

export class YouTubeProvider implements VideoSearchProvider {
  readonly providerKey = 'youtube' as const
  readonly name = 'YouTube'
  private baseUrl = 'https://www.googleapis.com/youtube/v3'

  async search(query: string, options: VideoSearchOptions, signal?: AbortSignal): Promise<VideoSearchResult[]> {
    if (!YOUTUBE_API_KEY) throw new Error('YouTube API key not configured')

    const params = new URLSearchParams()
    params.set('part', 'snippet')
    params.set('q', query)
    params.set('type', 'video')
    params.set('videoEmbeddable', 'true')
    params.set('videoSyndicated', 'true')
    params.set('maxResults', String(options.maxResults || 20))
    params.set('order', options.orderBy || 'relevance')
    if (options.duration) params.set('videoDuration', options.duration)
    params.set('safeSearch', options.safeSearch || 'moderate')
    params.set('key', YOUTUBE_API_KEY)

    if (options.pageToken) params.set('pageToken', options.pageToken)

    const response = await fetch(`${this.baseUrl}/search?${params}`, { signal })
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.error?.message || `YouTube search failed: ${response.status}`)
    }

    const data = await response.json()
    const videoIds = data.items?.map((item: any) => item.id?.videoId).filter(Boolean) || []

    if (videoIds.length === 0) return []

    const detailsParams = new URLSearchParams({
      part: 'snippet,contentDetails,statistics,status',
      id: videoIds.join(','),
      key: YOUTUBE_API_KEY,
    })

    const detailsResponse = await fetch(`${this.baseUrl}/videos?${detailsParams}`, { signal })
    if (!detailsResponse.ok) throw new Error('YouTube video details failed')

    const detailsData = await detailsResponse.json()

    return (detailsData.items || []).map((item: any) => ({
      id: item.id,
      title: item.snippet.title,
      description: item.snippet.description,
      thumbnailUrl: item.snippet.thumbnails.high?.url || item.snippet.thumbnails.default?.url,
      channelTitle: item.snippet.channelTitle,
      channelId: item.snippet.channelId,
      publishedAt: item.snippet.publishedAt,
      duration: parseDuration(item.contentDetails.duration),
      viewCount: parseInt(item.statistics.viewCount || '0'),
      provider: 'youtube' as const,
      embedUrl: `https://www.youtube.com/embed/${item.id}`,
      isEmbeddable: item.status.embeddable === true,
    }))
  }

  async getVideoDetails(videoId: string, signal?: AbortSignal): Promise<VideoDetails | null> {
    if (!YOUTUBE_API_KEY) throw new Error('YouTube API key not configured')

    const params = new URLSearchParams({
      part: 'snippet,contentDetails,statistics,status,contentRating,recordingDetails',
      id: videoId,
      key: YOUTUBE_API_KEY,
    })

    const response = await fetch(`${this.baseUrl}/videos?${params}`, { signal })
    if (!response.ok) return null

    const data = await response.json()
    const item = data.items?.[0]
    if (!item) return null

    return {
      id: item.id,
      title: item.snippet.title,
      description: item.snippet.description,
      thumbnailUrl: item.snippet.thumbnails.high?.url || item.snippet.thumbnails.default?.url,
      channelTitle: item.snippet.channelTitle,
      channelId: item.snippet.channelId,
      publishedAt: item.snippet.publishedAt,
      duration: parseDuration(item.contentDetails.duration),
      viewCount: parseInt(item.statistics.viewCount || '0'),
      provider: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${item.id}`,
      isEmbeddable: item.status.embeddable === true,
      tags: item.snippet.tags || [],
      categoryId: item.snippet.categoryId,
      defaultLanguage: item.snippet.defaultLanguage,
      defaultAudioLanguage: item.snippet.defaultAudioLanguage,
      dimension: item.contentDetails.dimension,
      definition: item.contentDetails.definition,
      caption: item.contentDetails.caption === 'true',
      licensedContent: item.contentDetails.licensedContent === true,
      regionRestriction: item.contentDetails.regionRestriction,
      contentRating: item.contentRating ? {
        ytRating: item.contentRating.ytRating,
        mpaaRating: item.contentRating.mpaaRating,
        tvpgRating: item.contentRating.tvpgRating,
      } : undefined,
    }
  }
}

export class VimeoProvider implements VideoSearchProvider {
  readonly providerKey = 'vimeo' as const
  readonly name = 'Vimeo'
  private baseUrl = 'https://api.vimeo.com'

  async search(query: string, options: VideoSearchOptions, signal?: AbortSignal): Promise<VideoSearchResult[]> {
    if (!VIMEO_ACCESS_TOKEN) throw new Error('Vimeo access token not configured')

    const params = new URLSearchParams({
      query,
      per_page: String(options.maxResults || 20),
      sort: options.orderBy === 'date' ? 'date' : options.orderBy === 'viewCount' ? 'plays' : 'relevant',
      filter: 'embeddable',
    })

    const response = await fetch(`${this.baseUrl}/videos?${params}`, {
      headers: {
        Authorization: `Bearer ${VIMEO_ACCESS_TOKEN}`,
        Accept: 'application/json',
      },
      signal,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.error || `Vimeo search failed: ${response.status}`)
    }

    const data = await response.json()

    return (data.data || []).map((item: any) => ({
      id: item.uri.split('/').pop(),
      title: item.name,
      description: item.description,
      thumbnailUrl: item.pictures.sizes[item.pictures.sizes.length - 1]?.link,
      channelTitle: item.user.name,
      channelId: item.user.uri.split('/').pop() || '',
      publishedAt: item.created_time,
      duration: parseDailymotionDuration(item.duration),
      viewCount: item.stats.plays,
      provider: 'vimeo' as const,
      embedUrl: item.embed.html ? new URL(item.embed.html.match(/src="([^"]+)"/)?.[1] || '').toString() : `https://player.vimeo.com/video/${item.uri.split('/').pop()}`,
      isEmbeddable: true,
    }))
  }

  async getVideoDetails(videoId: string, signal?: AbortSignal): Promise<VideoDetails | null> {
    if (!VIMEO_ACCESS_TOKEN) throw new Error('Vimeo access token not configured')

    const response = await fetch(`${this.baseUrl}/videos/${videoId}`, {
      headers: {
        Authorization: `Bearer ${VIMEO_ACCESS_TOKEN}`,
        Accept: 'application/json',
      },
      signal,
    })

    if (!response.ok) return null

    const item = await response.json()

    return {
      id: videoId,
      title: item.name,
      description: item.description,
      thumbnailUrl: item.pictures.sizes[item.pictures.sizes.length - 1]?.link,
      channelTitle: item.user.name,
      channelId: item.user.uri.split('/').pop() || '',
      publishedAt: item.created_time,
      duration: parseDailymotionDuration(item.duration),
      viewCount: item.stats.plays,
      provider: 'vimeo',
      embedUrl: item.embed.html ? new URL(item.embed.html.match(/src="([^"]+)"/)?.[1] || '').toString() : `https://player.vimeo.com/video/${videoId}`,
      isEmbeddable: true,
      tags: item.tags || [],
      categoryId: '',
      dimension: item.width && item.height ? `${item.width}x${item.height}` : '',
      definition: item.height >= 1080 ? 'hd' : 'sd',
      caption: false,
      licensedContent: true,
    }
  }
}

export class DailymotionProvider implements VideoSearchProvider {
  readonly providerKey = 'dailymotion' as const
  readonly name = 'Dailymotion'
  private baseUrl = 'https://api.dailymotion.com'

  async search(query: string, options: VideoSearchOptions, signal?: AbortSignal): Promise<VideoSearchResult[]> {
    if (!DAILYMOTION_API_KEY) throw new Error('Dailymotion API key not configured')

    const params = new URLSearchParams({
      search: query,
      limit: String(options.maxResults || 20),
      sort: options.orderBy === 'date' ? 'recent' : options.orderBy === 'viewCount' ? 'visited' : 'relevance',
      fields: 'id,title,description,thumbnail_360_url,channel.name,channel.id,created_time,duration,views_total,embed_url,owner.username',
      family_filter: options.safeSearch === 'strict' ? 'true' : options.safeSearch === 'none' ? 'false' : 'true',
    })

    const response = await fetch(`${this.baseUrl}/videos?${params}`, {
      headers: {
        Authorization: `Bearer ${DAILYMOTION_API_KEY}`,
        Accept: 'application/json',
      },
      signal,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.error?.message || `Dailymotion search failed: ${response.status}`)
    }

    const data = await response.json()

    return (data.list || []).map((item: any) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      thumbnailUrl: item.thumbnail_360_url,
      channelTitle: item.channel?.name || item.owner?.username || 'Unknown',
      channelId: item.channel?.id || '',
      publishedAt: new Date(item.created_time * 1000).toISOString(),
      duration: parseDailymotionDuration(item.duration),
      viewCount: item.views_total,
      provider: 'dailymotion' as const,
      embedUrl: item.embed_url,
      isEmbeddable: true,
    }))
  }

  async getVideoDetails(videoId: string, signal?: AbortSignal): Promise<VideoDetails | null> {
    if (!DAILYMOTION_API_KEY) throw new Error('Dailymotion API key not configured')

    const params = new URLSearchParams({
      fields: 'id,title,description,thumbnail_360_url,channel.name,channel.id,created_time,duration,views_total,embed_url,owner.username,tags,category',
    })

    const response = await fetch(`${this.baseUrl}/video/${videoId}?${params}`, {
      headers: {
        Authorization: `Bearer ${DAILYMOTION_API_KEY}`,
        Accept: 'application/json',
      },
      signal,
    })

    if (!response.ok) return null

    const item = await response.json()

    return {
      id: videoId,
      title: item.title,
      description: item.description,
      thumbnailUrl: item.thumbnail_360_url,
      channelTitle: item.channel?.name || item.owner?.username || 'Unknown',
      channelId: item.channel?.id || '',
      publishedAt: new Date(item.created_time * 1000).toISOString(),
      duration: parseDailymotionDuration(item.duration),
      viewCount: item.views_total,
      provider: 'dailymotion',
      embedUrl: item.embed_url,
      isEmbeddable: true,
      tags: item.tags || [],
      categoryId: item.category || '',
      dimension: '',
      definition: '',
      caption: false,
      licensedContent: true,
    }
  }
}

export function getAvailableProviders(): VideoSearchProvider[] {
  const providers: VideoSearchProvider[] = []

  if (YOUTUBE_API_KEY) providers.push(new YouTubeProvider())
  if (VIMEO_ACCESS_TOKEN) providers.push(new VimeoProvider())
  if (DAILYMOTION_API_KEY) providers.push(new DailymotionProvider())

  return providers
}

export async function unifiedSearch(
  query: string,
  options: VideoSearchOptions = {},
  selectedProviders: string[] = []
): Promise<UnifiedSearchResult> {
  const allProviders = getAvailableProviders()
  const providersToSearch = selectedProviders.length > 0
    ? allProviders.filter(p => selectedProviders.includes(p.providerKey))
    : allProviders

  if (providersToSearch.length === 0) {
    return { videos: [], nextPageTokens: {}, totalResults: 0, providers: [] }
  }

  const results = await Promise.allSettled(
    providersToSearch.map(provider =>
      provider.search(query, options).then(videos => ({ provider: provider.providerKey, videos }))
    )
  )

  const allVideos: VideoSearchResult[] = []
  const nextPageTokens: Record<string, string> = {}
  const searchedProviders: string[] = []

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      allVideos.push(...result.value.videos)
      searchedProviders.push(result.value.provider)
    }
  })

  // Sort by relevance (could be enhanced with view count, recency, etc.)
  allVideos.sort((a, b) => b.viewCount - a.viewCount)

  return {
    videos: allVideos.slice(0, options.maxResults || 50),
    nextPageTokens,
    totalResults: allVideos.length,
    providers: searchedProviders,
  }
}

export async function isVideoProviderConfigured(providerKey: string): Promise<boolean> {
  switch (providerKey) {
    case 'youtube':
      return Boolean(YOUTUBE_API_KEY)
    case 'vimeo':
      return Boolean(VIMEO_ACCESS_TOKEN)
    case 'dailymotion':
      return Boolean(DAILYMOTION_API_KEY)
    default:
      return false
  }
}