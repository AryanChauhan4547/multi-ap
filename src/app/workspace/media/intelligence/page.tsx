import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { MediaIntelligenceClient } from '@/components/media-intelligence-client'

export const dynamic = 'force-dynamic'

export default async function MediaIntelligencePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media/intelligence')
  return <MediaIntelligenceClient />
}
