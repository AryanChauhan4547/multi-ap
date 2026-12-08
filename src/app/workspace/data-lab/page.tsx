import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import { DataLabClient } from '@/components/data-lab-client'

export const dynamic = 'force-dynamic'

export default async function DataLabPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/data-lab')
  return <DataLabClient />
}
