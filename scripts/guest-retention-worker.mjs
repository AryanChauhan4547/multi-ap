import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'
import { expireGuestHistory, recoverStalledGuestRequests } from '../src/lib/guest-retention.ts'
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000, query_timeout: 10000 }) })
let running, stopping = false
function tick() {
  if (running || stopping) return
  running = recoverStalledGuestRequests(db).then((count) => {
    if (count) console.log(`Recovered ${count} interrupted guest requests.`)
    return expireGuestHistory(db)
  }).then((count) => { if (count) console.log(`Expired temporary content for ${count} guest requests.`) }).catch(() => console.error('Guest retention failed; check database availability.')).finally(() => { running = undefined })
}
tick()
const timer = setInterval(tick, 60000)
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, async () => { stopping = true; clearInterval(timer); await running; await db.$disconnect() })
