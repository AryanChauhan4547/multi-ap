import GuestWorkspace from '@/components/guest-workspace'
import { getCurrentUser } from '@/lib/current-user'

export const dynamic = 'force-dynamic'
export default async function GuestPage() {
  return <GuestWorkspace signedIn={Boolean(await getCurrentUser())} />
}
