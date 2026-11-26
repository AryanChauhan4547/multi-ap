import { NextResponse } from 'next/server'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user || !hasPlatformAccess(user) || !(isOwnerAccount(user) || user.role === 'ADMIN') || !user.ageConsentGiven) {
    return NextResponse.json({ error: 'Restricted video source.' }, { status: 403 })
  }

  const headers = { 'Cache-Control': 'private, no-store' }
  const input = new URL(request.url).searchParams.get('video')?.trim() ?? ''
  let videoId: string | undefined
  let sourceUrl: string | undefined

  try {
    const url = new URL(input)
    if (url.origin === 'https://xhamster.com' && !url.username && !url.password) {
      const listingId = url.pathname.match(/^\/videos\/[a-zA-Z0-9-]+-([a-zA-Z0-9]{1,32})\/?$/)?.[1]
      videoId = listingId ?? url.pathname.match(/^\/embed\/([a-zA-Z0-9]{1,32})\/?$/)?.[1]
      if (listingId) sourceUrl = url.origin + url.pathname
    }
  } catch {
    // Missing or malformed URL.
  }

  if (!videoId) {
    return NextResponse.json({ error: 'Paste a full HTTPS xHamster video or embed URL.' }, { status: 400, headers })
  }

  return NextResponse.json({ embedUrl: `https://xhamster.com/embed/${videoId}`, sourceUrl }, { headers })
}
