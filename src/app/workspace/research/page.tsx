import { redirect } from 'next/navigation'
import { ResearchWorkspace } from '@/components/ResearchWorkspace'
import { getCurrentUser } from '@/lib/current-user'

export const dynamic = 'force-dynamic'

export default async function ResearchPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/research')
  return <ResearchWorkspace />
}
