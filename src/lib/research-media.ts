export interface ResearchMedia {
  kind: 'image' | 'video'
  title: string
  url: string
  source: string
}

function fromHost(value: string | undefined, host: string) {
  if (!value) return false
  const url = URL.parse(value)
  return url?.origin === `https://${host}` && !url.username && !url.password
}

export async function searchResearchMedia(topic: string, signal: AbortSignal): Promise<ResearchMedia[]> {
  const query = topic.replace(/[^\p{L}\p{N}\p{M}\s-]/gu, ' ').trim().slice(0, 140)
  if (!query) return []

  const groups = await Promise.all((['image', 'video'] as const).map(async kind => {
    const params = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', generator: 'search',
      gsrlimit: '8', gsrnamespace: '6', gsrsearch: `${query} filetype:${kind === 'image' ? 'bitmap' : 'video'}`,
      prop: 'imageinfo', iiprop: 'url|mime', iiurlwidth: '500',
    })
    try {
      const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
        headers: { 'User-Agent': 'OmniAI-Studio/1.0 (research media search)' },
        signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      })
      if (!response.ok) return []
      const data: { query?: { pages?: Array<{
        title: string
        index?: number
        imageinfo?: Array<{ url: string; thumburl?: string; descriptionurl: string; mime: string }>
      }> } } = await response.json()
      return (data.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).flatMap(page => {
        const info = page.imageinfo?.[0]
        if (!info) return []
        const url = kind === 'image' ? info.thumburl : info.url
        const supported = kind === 'image'
          ? ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(info.mime)
          : ['video/mp4', 'video/webm'].includes(info.mime)
        if (!url || !supported || !(fromHost(url, 'upload.wikimedia.org') || (kind === 'image' && fromHost(url, 'thumb.wikimedia.org'))) || !fromHost(info.descriptionurl, 'commons.wikimedia.org')) return []
        return [{ kind, url, source: info.descriptionurl, title: page.title.replace(/^File:/, '').replace(/\.[^.]+$/, '') }]
      }).slice(0, 3)
    } catch {
      return []
    }
  }))
  return groups.flat()
}
