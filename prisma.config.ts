import { defineConfig } from 'prisma/config'

const databaseUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL
const commandArgs = process.argv.slice(2)
const requiresDatabase =
  commandArgs[0] === 'db' ||
  (commandArgs[0] === 'migrate' && commandArgs[1] !== 'diff')

if (!databaseUrl && requiresDatabase) {
  throw new Error('Set DATABASE_URL (and optionally DIRECT_URL) before running database commands.')
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    // Schema generation does not connect. Database commands fail closed above without a real URL.
    url: databaseUrl ?? 'postgresql://not-configured:not-configured@127.0.0.1:1/omniai',
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
})
