import { videoSearchProviders } from './video-search'
import { audioProviders } from './audio-generation'
import { animationProviders } from './animation-generation'

export type MediaProviderType = 'video' | 'audio' | 'animation' | 'image' | 'video-search'

export interface MediaProviderInfo {
  key: string
  name: string
  capabilities: {
    videoSearch?: boolean
    videoGeneration?: boolean
    audioGeneration?: boolean
    animationGeneration?: boolean
    imageGeneration?: boolean
  }
}

export function listMediaProviders(): MediaProviderInfo[] {
  return [
    ...videoSearchProviders.map(p => ({ key: p.key, name: p.name, capabilities: { videoSearch: true } })),
    ...audioProviders.map(p => ({ key: p.key, name: p.name, capabilities: { audioGeneration: true } })),
    ...animationProviders.map(p => ({ key: p.key, name: p.name, capabilities: { animationGeneration: true } })),
  ]
}

export async function getMediaProvider(key: string): Promise<import('./video-search').VideoSearchProvider | import('./audio-generation').AudioProvider | import('./animation-generation').AnimationProvider | null> {
  const provider = [...videoSearchProviders, ...audioProviders, ...animationProviders].find(p => p.key === key)
  return provider || null
}

export function listModelsByType(type: MediaProviderType): string[] {
  // This would query the database for models with the given capability
  // For now return empty array - actual implementation would use Prisma
  return []
}