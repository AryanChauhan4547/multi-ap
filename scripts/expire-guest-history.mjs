// Schedule at least once a minute in the deployment environment. Never prints content.
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { expireGuestHistory } from '../src/lib/guest-retention.ts'
const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL required')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
try {
  const count = await expireGuestHistory(db)
  console.log(`Expired temporary guest content from ${count} rows; accounting retained.`)
} finally { await db.$disconnect() }
