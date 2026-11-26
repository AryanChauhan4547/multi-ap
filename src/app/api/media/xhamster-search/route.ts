import { NextResponse } from 'next/server'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'

const origin = 'https://xhamster.com'
const headers = { 'Cache-Control': 'private, no-store' }

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user || !hasPlatformAccess(user) || !(isOwnerAccount(user) || user.role === 'ADMIN') || !user.ageConsentGiven) {
    return NextResponse.json({ error: 'Restricted video source.' }, { status: 403, headers })
  }

  const query = new URL(request.url).searchParams.get('q')?.trim()
  if (!query || query.length > 120 || query === '.' || query === '..') {
    return NextResponse.json({ error: 'Enter a video name of 1–120 characters.' }, { status: 400, headers })
  }

  const results = new Map<string, { id: string; title: string; url: string; preview: string }>()
  const searchPath = '/search/' + encodeURIComponent(query)
  const signal = AbortSignal.timeout(8000)
  try {
    for (let page = 1; page <= 3 && results.size < 50; page++) {
      const path = page === 1 ? searchPath : searchPath + '?page=' + page
      const response = await fetch(origin + path, { redirect: 'error', cache: 'no-store', signal })
      if (!response.ok) throw new Error('Provider unavailable')
      const html = await response.text()
      for (const match of html.matchAll(/\bhref=["'](?:https:\/\/xhamster\.com)?(\/videos\/([a-zA-Z0-9-]+)-([a-zA-Z0-9]{1,32}))["']/g)) {
        if (results.has(match[3])) continue
        results.set(match[3], { id: match[3], preview: origin + '/embed/' + match[3], title: match[2].replaceAll('-', ' '), url: origin + match[1] })
        if (results.size === 50) break
      }
    }
  } catch {
    if (!results.size) {
      return NextResponse.json({ error: 'xHamster search is temporarily unavailable.' }, { status: 502, headers })
    }
  }

  return NextResponse.json({ items: [...results.values()] }, { headers })
}
