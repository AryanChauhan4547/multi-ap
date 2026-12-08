import GuestWorkspace from '@/components/guest-workspace'
import { getCurrentUser } from '@/lib/current-user'
import { readGuestPolicy } from '@/lib/guest-sessions'
import { getPrisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'
export default async function GuestPage() {
  const [user, policy] = await Promise.all([getCurrentUser(), readGuestPolicy(getPrisma())])
  return <GuestWorkspace signedIn={Boolean(user)} guestEnabled={policy.enabled} />
}
