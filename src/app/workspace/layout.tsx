import type { ReactNode } from 'react'
import { StudioNavigation } from '@/components/studio-navigation'
import type { WorkspaceViewer } from '@/components/app-sidebar'
import { isOwnerAccount } from '@/lib/access-control'
import { canEnterAdminPanel } from '@/lib/admin-permissions'
import { getCurrentUser } from '@/lib/current-user'

export const dynamic = 'force-dynamic'

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  let viewer: WorkspaceViewer | null = null

  try {
    const user = await getCurrentUser()
    if (user) {
      const owner = isOwnerAccount(user)
      viewer = {
        name: user.name,
        email: user.email,
        role: user.role,
        isOwner: owner,
        canAccessAdmin: canEnterAdminPanel(user),
      }
    }
  } catch {
    viewer = null
  }

  return <StudioNavigation viewer={viewer}>{children}</StudioNavigation>
}
