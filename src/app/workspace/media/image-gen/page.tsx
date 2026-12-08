import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/current-user'
import ImageStudioClient from '@/app/workspace/image/ImageStudioClient'
import { hasImageAccess, loadConfiguredImageModels } from '@/app/workspace/image/load-image-models'

export const dynamic = 'force-dynamic'

export default async function ImageGenPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/workspace/media')

  const canImage = hasImageAccess(user)
  const initialModels = canImage ? await loadConfiguredImageModels(user) : []

  return <ImageStudioClient initialModels={initialModels} canImage={canImage} />
}
