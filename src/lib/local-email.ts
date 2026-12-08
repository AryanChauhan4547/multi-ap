import 'server-only'
import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'

export function isLocalEmailEnabled(): boolean {
  if (process.env.LOCAL_EMAIL_DELIVERY !== 'true') return false
  const allowedRuntime =
    process.env.NODE_ENV === 'development' ||
    (process.env.NODE_ENV === 'production' && process.env.LOCAL_EMAIL_ALLOW_LOOPBACK_PROD === 'true')
  if (!allowedRuntime) return false
  try {
    const url = new URL(process.env.NEXTAUTH_URL ?? '')
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  } catch { return false }
}

const directory = () => join(process.cwd(), '.local', 'mail')
export async function storeLocalEmail(message: { email: string; subject: string; text: string }) {
  if (!isLocalEmailEnabled()) throw new Error('Local email delivery is disabled.')
  await mkdir(directory(), { recursive: true, mode: 0o700 })
  await writeFile(join(directory(), `${Date.now()}-${randomUUID()}.json`), JSON.stringify(message), { mode: 0o600, flag: 'wx' })
}

export async function readLocalEmails(): Promise<Array<{ email: string; subject: string; text: string }>> {
  if (!isLocalEmailEnabled()) return []
  let names: string[]
  try { names = await readdir(directory()) } catch { return [] }
  const messages = await Promise.all(names.filter((name) => /^\d+-[a-f0-9-]+\.json$/.test(name)).sort().reverse().slice(0, 30).map(async (name) => {
    try {
      const contents = await readFile(join(directory(), name), 'utf8')
      if (contents.length > 16000) return null
      const message = JSON.parse(contents)
      return typeof message.email === 'string' && typeof message.subject === 'string' && typeof message.text === 'string' ? message : null
    } catch { return null }
  }))
  return messages.filter((message) => message !== null)
}
