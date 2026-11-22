import { VideoSearchProvider, VideoSearchRequest, VideoSearchResult } from './types'

// YouTube provider
export class YouTubeSearchProvider implements VideoSearchProvider {
  key = 'youtube'
  name = 'YouTube'

  async search(request: VideoSearchRequest): Promise<{ results: VideoSearchResult[]; nextPageToken?: string }> {
    const apiKey = process.env.YOUTUBE_API_KEY
    if (!apiKey) return { results: [] }

    const params = new URLSearchParams()
    params.append('part', 'snippet')
    params.append('q', request.query)
    params.append('type', 'video')
    params.append('maxResults', String(request.maxResults || 20))
    params.append('safeSearch', request.safeSearch || 'moderate')
    if (request.duration) params.append('videoDuration', this.mapDuration(request.duration))
    if (request.quality === '4k' || request.quality === 'hd') params.append('videoDefinition', 'high')
    if (request.pageToken) params.append('pageToken', request.pageToken)
    params.append('key', apiKey)

    const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`)
    if (!response.ok) return { results: [] }

    const data = await response.json()
    const results: VideoSearchResult[] = (data.items || []).map((item: any) => ({
      id: item.id.videoId,
      title: item.snippet.title,
      description: item.snippet.description,
      thumbnailUrl: item.snippet.thumbnails.high?.url || item.snippet.thumbnails.medium?.url || item.snippet.thumbnails.default?.url,
      videoUrl: `https://www.youtube.com/watch?v=${item.id.videoId}`,
      embedUrl: `https://www.youtube.com/embed/${item.id.videoId}`,
      duration: 0, // Would need contentDetails call
      viewCount: 0,
      publishedAt: item.snippet.publishedAt,
      channelTitle: item.snippet.channelTitle,
      channelUrl: `https://www.youtube.com/channel/${item.snippet.channelId}`,
      contentRating: 'general', // YouTube doesn't provide this directly
      source: 'youtube',
    }))

    return { results, nextPageToken: data.nextPageToken }
  }

  private mapDuration(duration: 'short' | 'medium' | 'long'): string {
    switch (duration) {
      case 'short': return 'short'
      case 'medium': return 'medium'
      case 'long': return 'long'
    }
  }
}

// Vimeo provider
export class VimeoSearchProvider implements VideoSearchProvider {
  key = 'vimeo'
  name = 'Vimeo'

  async search(request: VideoSearchRequest): Promise<{ results: VideoSearchResult[]; nextPageToken?: string }> {
    const token = process.env.VIMEO_API_TOKEN
    if (!token) return { results: [] }

    const params = new URLSearchParams({
      query: request.query,
      per_page: String(request.maxResults || 20),
      page: request.pageToken ? String(parseInt(request.pageToken) + 1) : '1',
    })

    const response = await fetch(`https://api.vimeo.com/videos?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok) return { results: [] }

    const data = await response.json()
    const results: VideoSearchResult[] = (data.data || []).map((item: any) => ({
      id: String(item.uri).split('/').pop() || '',
      title: item.name,
      description: item.description,
      thumbnailUrl: item.pictures.sizes[item.pictures.sizes.length - 1]?.link || '',
      videoUrl: item.link,
      embedUrl: item.embed.html?.match(/src="([^"]+)"/)?.[1] || '',
      duration: item.duration,
      viewCount: item.stats?.plays || 0,
      publishedAt: item.created_time,
      channelTitle: item.user?.name || 'Unknown',
      channelUrl: item.user?.link || '',
      contentRating: item.content_rating?.some((r: string) => r === 'mature' || r === 'adult') ? 'mature' : 'general',
      source: 'vimeo',
    }))

    return { results, nextPageToken: data.page < data.total_pages ? String(data.page) : undefined }
  }
}

// Dailymotion provider
export class DailymotionSearchProvider implements VideoSearchProvider {
  key = 'dailymotion'
  name = 'Dailymotion'

  async search(request: VideoSearchRequest): Promise<{ results: VideoSearchResult[]; nextPageToken?: string }> {
    const params = new URLSearchParams({
      search: request.query,
      limit: String(request.maxResults || 20),
      page: request.pageToken ? String(parseInt(request.pageToken) + 1) : '1',
      family_filter: request.safeSearch === 'off' ? 'false' : 'true',
      fields: 'id,title,description,thumbnail_url,url,duration,views_total,created_time,owner.username,owner.url',
    })

    const response = await fetch(`https://api.dailymotion.com/videos?${params.toString()}`)
    if (!response.ok) return { results: [] }

    const data = await response.json()
    const results: VideoSearchResult[] = (data.list || []).map((item: any) => ({
      id: item.id,
      title: item.title,
      description: item.description || '',
      thumbnailUrl: item.thumbnail_url,
      videoUrl: item.url,
      embedUrl: `https://www.dailymotion.com/embed/video/${item.id}`,
      duration: item.duration,
      viewCount: item.views_total || 0,
      publishedAt: new Date(item.created_time * 1000).toISOString(),
      channelTitle: item.owner?.username || 'Unknown',
      channelUrl: item.owner?.url || '',
      contentRating: item.explicit ? 'adult' : 'general',
      source: 'dailymotion',
    }))

    return { results, nextPageToken: data.has_more ? String(data.page) : undefined }
  }
}

export const videoSearchProviders: VideoSearchProvider[] = [
  new YouTubeSearchProvider(),
  new VimeoSearchProvider(),
  new DailymotionSearchProvider(),
]