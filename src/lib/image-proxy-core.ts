export const MAX_PROXY_IMAGE_BYTES = 20 * 1024 * 1024
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'])

type FetchImageOptions = {
  fetchImpl?: typeof fetch
  isAllowedHost: (hostname: string) => Promise<boolean>
  timeoutMs?: number
  maxBytes?: number
  sendOriginReferer?: boolean
  preferStandardFormat?: boolean
}

function hasValidImageSignature(contentType: string, bytes: Uint8Array): boolean {
  if (contentType === 'image/png') {
    return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)
  }
  if (contentType === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (contentType === 'image/gif') {
    const header = new TextDecoder().decode(bytes.slice(0, 6))
    return header === 'GIF87a' || header === 'GIF89a'
  }
  if (contentType === 'image/webp') {
    return bytes.length >= 12 && new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF' && new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP'
  }
  if (contentType === 'image/avif') {
    return bytes.length >= 12 && new TextDecoder().decode(bytes.slice(4, 8)) === 'ftyp' && ['avif', 'avis'].includes(new TextDecoder().decode(bytes.slice(8, 12)))
  }
  return false
}

export async function fetchValidatedImage(initialUrl: URL, options: FetchImageOptions) {
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? 12_000
  const maxBytes = options.maxBytes ?? MAX_PROXY_IMAGE_BYTES
  let current = initialUrl

  for (let redirects = 0; redirects <= 4; redirects++) {
    if (
      (current.protocol !== 'https:' && current.protocol !== 'http:') ||
      current.username ||
      current.password ||
      !(await options.isAllowedHost(current.hostname))
    ) {
      throw new Error('Image host is not allowed.')
    }

    const headers: Record<string, string> = {
      accept: options.preferStandardFormat
        ? 'image/jpeg,image/png,image/webp;q=0.9,image/*;q=0.8'
        : 'image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.8',
      'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    }
    if (options.sendOriginReferer) headers.referer = `${current.origin}/`

    const response = await fetchImpl(current, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs), headers })
    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location')
      if (!location || redirects === 4) throw new Error('Image source redirected too many times.')
      current = new URL(location, current)
      continue
    }
    if (!response.ok) throw new Error(`HTTP_${response.status}`)

    const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() ?? ''
    if (!ALLOWED_IMAGE_TYPES.has(contentType)) throw new Error('The selected source did not return a supported raster image.')
    const length = Number(response.headers.get('content-length'))
    if (Number.isFinite(length) && length > maxBytes) throw new Error('Image exceeds the 20 MB limit.')

    const reader = response.body?.getReader()
    if (!reader) throw new Error('Image source returned an empty response.')
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        throw new Error('Image exceeds the 20 MB limit.')
      }
      chunks.push(value)
    }
    const bytes = Buffer.concat(chunks)
    if (!hasValidImageSignature(contentType, bytes)) throw new Error('Image bytes do not match the declared image type.')
    return { bytes, contentType }
  }
  throw new Error('Image source could not be reached.')
}
