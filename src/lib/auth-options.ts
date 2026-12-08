import { createHmac, timingSafeEqual } from 'node:crypto'
import { CredentialsSignin, type NextAuthConfig, type User } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import GoogleProvider from 'next-auth/providers/google'
import { PrismaAdapter } from '@auth/prisma-adapter'
import { compare } from 'bcryptjs'
import { z } from 'zod'
import { lazyPrisma, getPrisma } from '@/lib/prisma'
import { getClientAddress, consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { startConfiguredTrial } from '@/lib/trials'
import { promoteConfiguredOwnerIfFirst } from '@/lib/owner-bootstrap'
import { mapVerifiedGoogleProfile } from '@/lib/google-oauth-policy'
import { omitPersistedOAuthTokens } from '@/lib/oauth-account-security'
import { shouldInvalidateAuthToken } from '@/lib/auth-session-policy'

const credentialsSchema = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(72).refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
})

// Keep the bcrypt work comparable when an address has no local password account.
// This is only a timing equalizer; it is not a credential and grants no access.
const DUMMY_PASSWORD_HASH = '$2b$12$/j37TyHKN7mfChhQINU7o.9CSQ9E5.5TOzEpJg34o1DYfeoP9E4MS'

class LoginRateLimited extends CredentialsSignin {
  code = 'login_rate_limited'
}

const providers: NextAuthConfig['providers'] = [
  CredentialsProvider({
    name: 'Email and password',
    credentials: {
      email: { label: 'Email', type: 'email' },
      password: { label: 'Password', type: 'password' },
    },
    async authorize(credentials, request) {
      const parsed = credentialsSchema.safeParse(credentials)
      console.log('[auth] Credentials parse result:', { success: !!parsed.success });
      if (!parsed.success) {
        console.log('[auth] Credentials parse failed');
        return null
      }

      const identifier = parsed.data.email.trim()
      const isEmail = identifier.includes('@')
      const normalized = identifier.toLowerCase()
      const address = getClientAddress(request.headers ?? {})
      const ipAllowed = address ? isRateLimitAllowed(await consumeRateLimit('login-ip', address, 8, 600)) === 'ok' : true
      const emailAllowed = isRateLimitAllowed(await consumeRateLimit('login-email', normalized, 8, 600)) === 'ok'
      if (!ipAllowed || !emailAllowed) throw new LoginRateLimited()

      let user: {
        id: string
        name: string | null
        email: string | null
        image: string | null
        passwordHash: string | null
        emailVerified: Date | null
        isActive: boolean
      } | null = null

      if (isEmail) {
        user = await getPrisma().user.findUnique({
          where: { email: normalized },
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            passwordHash: true,
            emailVerified: true,
            isActive: true,
          },
        })
      } else {
        const matches = await getPrisma().user.findMany({
          where: { name: { equals: identifier, mode: 'insensitive' }, isActive: true },
          take: 2,
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            passwordHash: true,
            emailVerified: true,
            isActive: true,
          },
        })
        user = matches.length === 1 ? matches[0] : null
      }

      const passwordMatches = await compare(parsed.data.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH)
      if (!user?.isActive || !user.emailVerified || !user.passwordHash || !passwordMatches) {
        return null
      }

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
      }
    },
  }),
  CredentialsProvider({
    id: 'passkey',
    name: 'Passkey',
    credentials: {
      passkeyToken: { label: 'Passkey Token', type: 'text' },
    },
    async authorize(credentials) {
      const token = typeof credentials?.passkeyToken === 'string' ? credentials.passkeyToken : ''
      const dot = token.indexOf('.')
      const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
      if (dot < 10 || !secret) return null
      const payloadStr = token.slice(0, dot)
      const sigStr = token.slice(dot + 1)
      const expectedSig = createHmac('sha256', secret).update(payloadStr).digest()
      let actualSig: Buffer
      try {
        actualSig = Buffer.from(sigStr, 'base64url')
      } catch {
        return null
      }
      if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) return null

      let parsed: { userId?: string; jti?: string; exp?: number }
      try {
        parsed = JSON.parse(Buffer.from(payloadStr, 'base64url').toString('utf8'))
      } catch {
        return null
      }
      if (!parsed.userId || !parsed.jti || !parsed.exp || Date.now() > parsed.exp) return null

      const db = getPrisma()
      const deleted = await db.systemSetting.deleteMany({ where: { key: `passkey-token:${parsed.jti}` } })
      if (deleted.count !== 1) return null

      const user = await db.user.findUnique({
        where: { id: parsed.userId },
        select: { id: true, name: true, email: true, image: true, isActive: true, emailVerified: true },
      })
      if (!user?.isActive || !user.emailVerified) return null
      return { id: user.id, name: user.name, email: user.email, image: user.image }
    },
  }),
]

const prismaAdapter = PrismaAdapter(lazyPrisma as never)
const authenticationAdapter: NonNullable<NextAuthConfig['adapter']> = {
  ...prismaAdapter,
  async linkAccount(account) {
    await prismaAdapter.linkAccount?.(omitPersistedOAuthTokens(account))
  },
}

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      profile(profile) {
        return mapVerifiedGoogleProfile(profile) as User
      },
    }),
  )
}

export const authOptions: NextAuthConfig = {
  adapter: authenticationAdapter,
  trustHost: process.env.AUTH_TRUST_HOST === 'true',
  useSecureCookies: process.env.NODE_ENV === 'production' && !process.env.NEXTAUTH_URL?.startsWith('http://'),
  providers,
  secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt', maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: '/auth/signin' },
  callbacks: {
    async jwt({ token, user }) {
      const userId = user?.id ?? token.sub
      if (!userId || !process.env.DATABASE_URL) return token

      const persisted = await getPrisma().user.findUnique({
        where: { id: userId },
        select: { isActive: true, emailVerified: true, sessionVersion: true },
      })
      if (!persisted || shouldInvalidateAuthToken(persisted, token.sessionVersion, Boolean(user?.id))) {
        return null
      }
      if (user?.id) {
        token.sub = user.id
        token.sessionVersion = persisted.sessionVersion
      } else if (token.sessionVersion !== persisted.sessionVersion) {
        delete token.sub
        delete token.sessionVersion
      }
      return token
    },
    async session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub
      return session
    },
  },
  events: {
    async createUser({ user }) {
      if (!user.id || !process.env.DATABASE_URL) return
      await getPrisma().$transaction((tx) => startConfiguredTrial(tx, user.id!))
    },
    async signIn({ user, account }) {
      if (!user.id) return
      await getPrisma().$transaction((tx) => promoteConfiguredOwnerIfFirst(tx, user.id!))
      await getPrisma().auditLog.create({
        data: {
          actorId: user.id,
          action: 'AUTH_SIGN_IN',
          targetType: account?.provider ?? 'unknown',
        },
      })
    },
  },
  logger: {
    error(error: Error) {
      // Do not log credentials, tokens, provider payloads, or adapter error details.
      console.error('[auth] Authentication error', {
        name: error.name,
        message: error.message,
      })
    },
  },
}
