import { setTimeout as delay } from 'node:timers/promises'
import type { AudioProvider, AudioGenerateRequest } from './types'

const api = 'http://127.0.0.1:8765/api'

export async function isLocalYue2Ready() {
  try {
    const response = await fetch(`${api}/status`, { cache: 'no-store', signal: AbortSignal.timeout(2000) })
    if (!response.ok) return false
    const status = await response.json()
    return status.models?.present === true && status.fake === false
  } catch {
    return false
  }
}

export class LocalYue2Provider implements AudioProvider {
  key = 'local-yue2'
  name = 'YuE2 Music Studio'

  async generateAudio(request: AudioGenerateRequest, signal: AbortSignal) {
    const lyrics = request.vocals === false ? '[instrumental]' : request.lyrics?.trim()
    if (!lyrics) throw new Error('Enter lyrics for a vocal track or turn off Vocals.')
    const style = [request.prompt, request.genre, request.mood, request.vocals === false ? 'instrumental, no vocals' : ''].filter(Boolean).join(', ')
    const runSignal = AbortSignal.any([signal, AbortSignal.timeout(15 * 60 * 1000)])
    const response = await fetch(`${api}/jobs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'create', preset: 'fast', params: { style, lyrics } }),
      signal: runSignal,
    })
    if (!response.ok) throw new Error('YuE2 could not start the audio job.')
    let { job } = await response.json()
    const id = encodeURIComponent(job.id)
    try {
      while (job.status === 'queued' || job.status === 'running') {
        await delay(2000, undefined, { signal: runSignal })
        const update = await fetch(`${api}/jobs/${id}`, { cache: 'no-store', signal: runSignal })
        if (!update.ok) throw new Error('Could not read YuE2 job status.')
        ;({ job } = await update.json())
      }
      if (job.status !== 'done') throw new Error('YuE2 could not finish generating the track.')
      const output = await fetch(`${api}/songs/${id}/audio.flac`, { signal: runSignal })
      if (!output.ok) throw new Error('YuE2 did not return a playable track.')
      const audio = Buffer.from(await output.arrayBuffer())
      if (audio.length < 42 || audio.toString('ascii', 0, 4) !== 'fLaC') throw new Error('YuE2 returned invalid FLAC audio.')
      const sampleRate = audio.readUIntBE(18, 3) >>> 4
      const duration = job.audio_seconds || 0
      return {
        urls: [`data:audio/flac;base64,${audio.toString('base64')}`],
        metadata: { duration, format: 'flac', size: String(audio.length), sampleRate, bitrate: duration ? Math.round(audio.length * 8 / duration) : 0 },
      }
    } catch (error) {
      if (job.status === 'queued' || job.status === 'running') {
        await fetch(`${api}/jobs/${id}/cancel`, { method: 'POST', signal: AbortSignal.timeout(2000) }).catch(() => {})
      }
      throw error
    }
  }
}
