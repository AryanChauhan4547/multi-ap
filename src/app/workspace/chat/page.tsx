import ChatWorkspace from '@/components/chat-workspace'
import { redirect } from 'next/navigation'
import { hasFeatureEntitlement, hasPlatformAccess, isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'

export const dynamic = 'force-dynamic'

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ agentId?: string; projectId?: string; prompt?: string }>
}) {
  const { agentId, projectId, prompt } = await searchParams
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/chat')
  const canChat = isOwnerAccount(user) || (
    hasPlatformAccess(user) && hasFeatureEntitlement(user.subscriptions[0]?.plan.featureEntitlements, 'chat')
  )
  return <ChatWorkspace canChat={canChat} agentId={agentId} projectId={projectId} initialPrompt={prompt} />
}
