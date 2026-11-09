import { createHash } from 'node:crypto'

export function hashOneTimeToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
