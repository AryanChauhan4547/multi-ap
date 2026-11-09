import type { TextProviderKey } from '@/lib/providers/types'
import { readProviderJson } from './bounded-json.ts'

export async function getProviderErrorCode(response: Response, providerKey: TextProviderKey): Promise<string> {
  let reason = ''
  try {
    const payload = await readProviderJson(response, 64_000)
    if (isRecord(payload) && isRecord(payload.error)) {
      if (typeof payload.error.code === 'string') reason = payload.error.code
      else if (typeof payload.error.type === 'string') reason = payload.error.type
      else if (typeof payload.error.status === 'string') reason = payload.error.status
    }
  } catch {
    // Keep provider response bodies out of logs and client-visible errors.
  }
  const suffix = reason ? reason.toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 64) : `HTTP_${response.status}`
  return `${providerKey.toUpperCase()}_${suffix}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
