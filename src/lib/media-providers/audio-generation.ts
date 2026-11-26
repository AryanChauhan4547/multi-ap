import { LocalYue2Provider } from './local-yue2'
import { AudioProvider, AudioGenerateRequest, AudioGenerateResponse } from './types'

// Suno provider
export class SunoProvider implements AudioProvider {
  key = 'suno'
  name = 'Suno'

  async generateAudio(request: AudioGenerateRequest, signal: AbortSignal): Promise<AudioGenerateResponse> {
    // Implementation would call Suno API
    return { urls: [], metadata: { duration: 0, format: 'mp3', size: '0', sampleRate: 44100, bitrate: 128000 } }
  }
}

// Udio provider
export class UdioProvider implements AudioProvider {
  key = 'udio'
  name = 'Udio'

  async generateAudio(request: AudioGenerateRequest, signal: AbortSignal): Promise<AudioGenerateResponse> {
    // Implementation would call Udio API
    return { urls: [], metadata: { duration: 0, format: 'mp3', size: '0', sampleRate: 44100, bitrate: 128000 } }
  }
}

// ElevenLabs provider
export class ElevenLabsProvider implements AudioProvider {
  key = 'elevenlabs'
  name = 'ElevenLabs'

  async generateAudio(request: AudioGenerateRequest, signal: AbortSignal): Promise<AudioGenerateResponse> {
    // Implementation would call ElevenLabs API
    return { urls: [], metadata: { duration: 0, format: 'mp3', size: '0', sampleRate: 44100, bitrate: 128000 } }
  }
}

// Mubert provider
export class MubertProvider implements AudioProvider {
  key = 'mubert'
  name = 'Mubert'

  async generateAudio(request: AudioGenerateRequest, signal: AbortSignal): Promise<AudioGenerateResponse> {
    // Implementation would call Mubert API
    return { urls: [], metadata: { duration: 0, format: 'mp3', size: '0', sampleRate: 44100, bitrate: 128000 } }
  }
}

export const audioProviders: AudioProvider[] = [
  new LocalYue2Provider(),
  new SunoProvider(),
  new UdioProvider(),
  new ElevenLabsProvider(),
  new MubertProvider(),
]