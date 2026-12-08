import { NextResponse } from 'next/server'
import { hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { searchAdultCatalog } from '@/lib/media-providers/adult-search'

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' }
  const user = await getCurrentUser()
  if (!user || !hasPlatformAccess(user) || !(isOwnerAccount(user) || user.role === 'ADMIN') || !user.ageConsentGiven) {
    return NextResponse.json({ error: 'Restricted video catalog.' }, { status: 403, headers })
  }

  const url = new URL(request.url)
  const { results, hasMore, unavailable, providerStatuses } = await searchAdultCatalog(Object.fromEntries(url.searchParams))
  return NextResponse.json({ results, hasMore, unavailable, providerStatuses }, { headers })
}
