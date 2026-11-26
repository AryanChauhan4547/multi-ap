import type { ReactNode } from 'react'
import { StudioNavigation } from '@/components/studio-navigation'

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <StudioNavigation>{children}</StudioNavigation>
}
