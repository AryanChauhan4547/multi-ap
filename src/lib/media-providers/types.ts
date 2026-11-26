import type { LocalMotionSize } from '@/lib/local-motion-options'
export interface VideoSearchRequest {
  query: string
  safeSearch?: 'strict' | 'moderate' | 'off'
  maxResults?: number
  duration?: 'short' | 'medium' | 'long'
  quality?: 'any' | 'hd' | '4k'
  source?: 'youtube' | 'vimeo' | 'dailymotion' | 'all'
  pageToken?: string
}

export interface VideoSearchResult {
  id: string
  title: string
  description: string
  thumbnailUrl: string
  videoUrl: string
  embedUrl?: string
  duration: number
  viewCount: number
  publishedAt: string
  channelTitle: string
  channelUrl: string
  contentRating: 'general' | 'mature' | 'adult'
  source: string
}

export interface VideoSearchProvider {
  key: string
  name: string
  search(request: VideoSearchRequest): Promise<{ results: VideoSearchResult[]; nextPageToken?: string }>
}

export interface AudioGenerateRequest {
  prompt: string
  modelId?: string
  duration?: number
  format?: 'mp3' | 'wav' | 'ogg' | 'flac'
  streaming?: boolean
  lyrics?: string
  genre?: string
  mood?: string
  vocals?: boolean
}

export interface AudioGenerateResponse {
  urls: string[]
  revisedPrompt?: string
  metadata: { duration: number; format: string; size: string; sampleRate: number; bitrate: number }
}

export interface AudioProvider {
  key: string
  name: string
  generateAudio(request: AudioGenerateRequest, signal: AbortSignal): Promise<AudioGenerateResponse>
}

export interface AnimationGenerateRequest {
  localSize?: LocalMotionSize
  prompt: string
  modelId?: string
  duration?: number
  fps?: 24 | 30 | 60
  resolution?: '720p' | '1080p' | '4k'
  style?: 'photorealistic' | 'anime' | '3d' | '2d' | 'motion-graphics' | 'cinematic'
  aspectRatio?: '16:9' | '9:16' | '1:1' | '4:3' | '21:9'
  seed?: number
  n?: number
}

export interface AnimationGenerateResponse {
  urls: string[]
  revisedPrompt?: string
  metadata: { duration: number; fps: number; resolution: string; format: string; size: string }
}

export interface AnimationProvider {
  key: string
  name: string
  generateAnimation(request: AnimationGenerateRequest, signal: AbortSignal): Promise<AnimationGenerateResponse>
}