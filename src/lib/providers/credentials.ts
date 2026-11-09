import 'server-only'
import { getPrisma } from '@/lib/prisma'
import { decryptProviderCredential } from './credential-crypto'
import { PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS } from './provider-config'
import type { TextProviderKey } from './types'

export async function getProviderApiKey(providerKey: TextProviderKey): Promise<string | null> {
  if (providerKey === 'bedrock') return null
  const environmentCredential = process.env[PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS[providerKey]]?.trim()
  if (environmentCredential) return environmentCredential
  if (!process.env.DATABASE_URL) return null

  const provider = await getPrisma().provider.findUnique({
    where: { key: providerKey },
    select: { encryptedCredential: true },
  })
  if (!provider?.encryptedCredential) return null

  const encryptionKey = process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY
  if (!encryptionKey) throw new Error('PROVIDER_CREDENTIAL_ENCRYPTION_KEY_MISSING')
  return decryptProviderCredential(provider.encryptedCredential, encryptionKey)
}

export async function hasProviderApiKey(providerKey: TextProviderKey): Promise<boolean> {
  try {
    return Boolean(await getProviderApiKey(providerKey))
  } catch {
    return false
  }
}
