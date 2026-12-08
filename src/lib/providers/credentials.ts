import 'server-only'
import { getPrisma } from '@/lib/prisma'
import { decryptProviderCredential } from './credential-crypto'
import { PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS } from './provider-config'
import type { TextProviderKey } from './types'

export async function getProviderApiKey(providerKey: TextProviderKey): Promise<string | null> {
  const envKey = PROVIDER_CREDENTIAL_ENVIRONMENT_KEYS[providerKey]
  const environmentCredential = envKey ? process.env[envKey]?.trim() : undefined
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


import { createDecipheriv, createHash } from 'node:crypto'

export async function getUserByokKey(userId: string, providerKey: string): Promise<string | null> {
  try {
    const db = getPrisma()
    const row = await db.systemSetting.findUnique({ where: { key: `byok:user:${userId}` }, select: { value: true } })
    const list = Array.isArray(row?.value) ? (row.value as any[]) : []
    const entry = list.find((e) => e?.provider === providerKey)
    if (!entry?.encryptedKey) return null
    const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? ''
    if (secret.length < 32) return null
    const key = createHash('sha256').update(secret).digest()
    const [ivHex, tagHex, encHex] = String(entry.encryptedKey).split(':')
    const iv = Buffer.from(ivHex, 'hex')
    const tag = Buffer.from(tagHex, 'hex')
    const enc = Buffer.from(encHex, 'hex')
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAuthTag(tag)
    const dec = Buffer.concat([decipher.update(enc), decipher.final()])
    return dec.toString('utf8')
  } catch {
    return null
  }
}
