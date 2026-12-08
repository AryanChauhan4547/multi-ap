export const epornerOrigin = 'https://www.eporner.com'

function secureUrl(value: string | null | undefined): URL | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port ? url : null
  } catch {
    return null
  }
}

export function epornerPlayerUrl(value: string | null | undefined, id: string): string | null {
  if (!/^[A-Za-z0-9]{11}$/.test(id)) return null
  const url = secureUrl(value)
  const path = `/embed/${id}`
  if (url?.origin !== epornerOrigin || (url.pathname !== path && url.pathname !== path + '/')) return null
  url.pathname = path + '/'
  return url.href
}

export function epornerListingUrl(value: string | null | undefined, id: string): string | null {
  if (!/^[A-Za-z0-9]{11}$/.test(id)) return null
  const url = secureUrl(value)
  return url?.origin === epornerOrigin && url.pathname.startsWith(`/video-${id}/`) ? url.href : null
}

export function epornerThumbnailUrl(value: string | null | undefined): string | null {
  const url = secureUrl(value)
  return url && (url.hostname === 'eporner.com' || url.hostname.endsWith('.eporner.com')) ? url.href : null
}
