export type PersistedSessionUser = {
  isActive: boolean
  emailVerified: Date | null
  sessionVersion: number
}

/** Keep JWT sessions aligned with account state stored in PostgreSQL. */
export function shouldInvalidateAuthToken(
  user: PersistedSessionUser | null,
  tokenSessionVersion: unknown,
  isNewSignIn: boolean,
): boolean {
  if (!user || !user.isActive || !user.emailVerified) return true
  return !isNewSignIn && tokenSessionVersion !== user.sessionVersion
}
