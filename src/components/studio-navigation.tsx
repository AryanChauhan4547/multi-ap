'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChatBubbleLeftIcon, RectangleGroupIcon, FilmIcon, MagnifyingGlassIcon, FolderIcon, HomeIcon, CodeBracketSquareIcon, CircleStackIcon, SparklesIcon, CpuChipIcon, Cog6ToothIcon, ArchiveBoxIcon } from '@heroicons/react/24/outline'
import styles from './studio-navigation.module.css'

const destinations = [
  { path: '/workspace', label: 'Overview', icon: HomeIcon },
  { path: '/workspace/chat', label: 'Chat', icon: ChatBubbleLeftIcon },
  { path: '/workspace/compare', label: 'Multi-chat', icon: RectangleGroupIcon },
  { path: '/workspace/media', label: 'Media Studio', icon: FilmIcon },
  { path: '/workspace/research', label: 'Deep Research', icon: MagnifyingGlassIcon },
  { path: '/workspace/coding', label: 'Coding workspace', icon: CodeBracketSquareIcon },
  { path: '/workspace/projects', label: 'Projects', icon: FolderIcon },
  { path: '/workspace/knowledge', label: 'Knowledge base', icon: CircleStackIcon },
  { path: '/workspace/agents', label: 'Agents', icon: SparklesIcon },
  { path: '/workspace#recent-conversations', label: 'History', icon: ArchiveBoxIcon },
  { path: '/workspace/usage', label: 'Usage', icon: CpuChipIcon },
  { path: '/workspace/settings', label: 'Settings', icon: Cog6ToothIcon },
]

export function StudioNavigation({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  if (pathname === '/workspace') return <>{children}</>

  return (
    <div className={styles.studio}>
      <nav aria-label="Studio modes" className={styles.navigation}>
        <Link href="/workspace" className={styles.brand}>OmniAI Studio</Link>
        <div className={styles.links}>
          {destinations.map(({ path, label, icon: Icon }) => (
            <Link key={path} href={path} aria-current={pathname === path ? 'page' : undefined}>
              <Icon width={17} height={17} aria-hidden="true" />{label}
            </Link>
          ))}
        </div>
      </nav>
      <div className={styles.content}>{children}</div>
    </div>
  )
}
