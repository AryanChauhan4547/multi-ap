import { redirect } from 'next/navigation'
import CompareWorkspace from '@/components/compare-workspace'
import { hasFeatureEntitlement, hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'

export const dynamic = 'force-dynamic'

export default async function ComparePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/compare')
  const canStartComparisons = isOwnerAccount(user) || (
    hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'compare')
  )
  return <CompareWorkspace canStartComparisons={canStartComparisons} />
}
