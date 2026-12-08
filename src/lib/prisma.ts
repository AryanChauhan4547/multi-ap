import 'server-only'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.ts'

type AppPrismaClient = PrismaClient

type PrismaGlobal = typeof globalThis & {
  omniAiPrisma?: AppPrismaClient
}

const prismaGlobal = globalThis as PrismaGlobal

export function getPrisma(): AppPrismaClient {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is required for database-backed OmniAI Studio features.')
  }

  // Next can bundle the generated constructor separately for different routes.
  // Keep the shared pool alive while ensuring newly generated models are present after schema updates.
  if (!prismaGlobal.omniAiPrisma || !('imageSource' in prismaGlobal.omniAiPrisma)) {
    const configuredPoolMax = Number.parseInt(process.env.DATABASE_POOL_MAX ?? '10', 10)
    const poolMax = Number.isInteger(configuredPoolMax) && configuredPoolMax > 0 ? Math.min(configuredPoolMax, 100) : 10
    prismaGlobal.omniAiPrisma = new PrismaClient({
      adapter: new PrismaPg({
        connectionString,
        max: poolMax,
        connectionTimeoutMillis: 5_000,
        idleTimeoutMillis: 30_000,
      }),
    })
  }

  return prismaGlobal.omniAiPrisma
}

// Auth.js evaluates adapter methods lazily. This proxy keeps static builds possible
// without a database URL while every database operation still fails closed.
export const lazyPrisma = new Proxy({} as AppPrismaClient, {
  get(_target, property) {
    const client = getPrisma()
    const value = Reflect.get(client, property, client) as unknown
    return typeof value === 'function' ? value.bind(client) : value
  },
})
