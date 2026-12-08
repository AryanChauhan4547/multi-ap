import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import ImageStudioClient from './ImageStudioClient'
import { hasImageAccess, loadConfiguredImageModels } from './load-image-models'

export const dynamic = 'force-dynamic'

export default async function ImagePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/image')

  const canImage = hasImageAccess(user)
  const initialModels = canImage ? await loadConfiguredImageModels(user) : []

  return <ImageStudioClient canImage={canImage} initialModels={initialModels} />
}
