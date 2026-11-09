import { verifyProviderModel } from '@/lib/providers/verify-model'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  return verifyProviderModel(request, 'openai')
}
