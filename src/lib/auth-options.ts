import { CredentialsSignin, type NextAuthConfig, type User } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import GoogleProvider from 'next-auth/providers/google'
import { PrismaAdapter } from '@auth/prisma-adapter'
import { compare } from 'bcryptjs'
import { z } from 'zod'
import { lazyPrisma, getPrisma } from '@/lib/prisma'
import { getClientAddress, consumeRateLimit } from '@/lib/rate-limit'
import { startConfiguredTrial } from '@/lib/trials'
import { mapVerifiedGoogleProfile } from '@/lib/google-oauth-policy'
import { omitPersistedOAuthTokens } from '@/lib/oauth-account-security'
import { shouldInvalidateAuthToken } from '@/lib/auth-session-policy'

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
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

      const email = parsed.data.email.toLowerCase()
      console.log('[auth] Login attempt email:', email);
      const address = getClientAddress(request.headers ?? {})
      const ipAllowed = address ? await consumeRateLimit('login-ip', address, 8, 600) : true
      const emailAllowed = await consumeRateLimit('login-email', email, 8, 600)
      console.log('[auth] Rate limit check:', { ipAllowed, emailAllowed });
      if (!ipAllowed || !emailAllowed) throw new LoginRateLimited()
      const user = await getPrisma().user.findUnique({
        where: { email },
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

      const passwordMatches = await compare(parsed.data.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH)
      console.log('[auth] Password check:', { passwordMatches, userFound: !!user, isActive: user?.isActive, emailVerified: !!user?.emailVerified, hasPasswordHash: !!user?.passwordHash });
      if (!user?.isActive || !user.emailVerified || !user.passwordHash || !passwordMatches) {
        console.log('[auth] Login rejected:', { reason: !user?.isActive ? 'inactive' : !user.emailVerified ? 'not verified' : !user.passwordHash ? 'no hash' : 'password mismatch' });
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
