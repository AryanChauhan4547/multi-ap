'use client'

import { createContext, useContext, ReactNode, useState } from 'react'

interface MediaStudioContextType {
  canVideo: boolean
  canAudio: boolean
  canAnimation: boolean
  canImage: boolean
  viewer: { name: string | null; email: string | null; role: string; isOwner: boolean }
}

const MediaStudioContext = createContext<MediaStudioContextType | null>(null)

interface MediaStudioClientProviderProps {
  initialCanVideo: boolean
  initialCanAudio: boolean
  initialCanAnimation: boolean
  initialCanImage: boolean
  viewer: { name: string | null; email: string | null; role: string; isOwner: boolean }
  children: ReactNode
}

export function MediaStudioClientProvider({
  initialCanVideo,
  initialCanAudio,
  initialCanAnimation,
  initialCanImage,
  viewer,
  children
}: MediaStudioClientProviderProps) {
  const [canVideo] = useState(initialCanVideo)
  const [canAudio] = useState(initialCanAudio)
  const [canAnimation] = useState(initialCanAnimation)
  const [canImage] = useState(initialCanImage)

  return (
    <MediaStudioContext.Provider value={{ canVideo, canAudio, canAnimation, canImage, viewer }}>
      {children}
    </MediaStudioContext.Provider>
  )
}

export function useMediaStudio() {
  const context = useContext(MediaStudioContext)
  if (!context) throw new Error('useMediaStudio must be used within MediaStudioClientProvider')
  return context
}