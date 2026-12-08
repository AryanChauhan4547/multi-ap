import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { hash as bcryptHash } from 'bcryptjs'
import { encode as jwtEncode } from 'next-auth/jwt'
import pg from 'pg'
import { BASE_URL, COOKIE_NAMES, TIMEOUTS, VIEWPORTS } from './config.mjs'

const { Pool } = pg

export const DEFAULT_DELEGATED_ADMIN_PERMISSIONS = Object.freeze([
  'users.read',
  'plans.read',
  'providers.read',
  'billing.read',
  'analytics.read',
  'guests.read',
  'audit.read',
  'support.read',
  'support.write',
])

const RUN_TAG = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
let seqCounter = 0

function nextSeq() {
  seqCounter += 1
  return seqCounter
}

let sharedPool = null

export function getDbPool() {
  if (!sharedPool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) {
      throw new Error('DATABASE_URL is not configured. Check .env.local or .env.')
    }
    sharedPool = new Pool({ connectionString, max: 5 })
  }
  return sharedPool
}

function getAuthSecret() {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!secret || secret.length < 16) {
    throw new Error('AUTH_SECRET (or NEXTAUTH_SECRET) is missing or too short.')
  }
  return secret
}

export function rateLimitBucketId(scope, identity) {
  const secret = getAuthSecret()
  return createHmac('sha256', secret)
    .update(`${scope}:${identity.trim().toLowerCase().slice(0, 320)}`)
    .digest('hex')
}

export async function clearRateLimitBuckets(entries) {
  if (!entries.length) return
  const ids = entries.map(([scope, identity]) => rateLimitBucketId(scope, identity))
  const pool = getDbPool()
  await pool.query('DELETE FROM rate_limit_buckets WHERE id = ANY($1::text[])', [ids])
}

const registry = {
  userIds: new Set(),
  planKeys: new Set(),
  guestSessionIds: new Set(),
  guestTokenHashes: new Set(),
  ownerAdminIdsCleared: new Set(),
  guestPolicySnapshot: undefined, // undefined = untouched; null = did not exist; object = original row
}

function makeId(prefix = 'e2e') {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 20)}`
}

async function queryOperationalModelIds(pool) {
  const res = await pool.query(`
    SELECT p.key AS provider_key, m.provider_model_id
    FROM ai_models m
    JOIN providers p ON p.id = m.provider_id
    WHERE m.status = 'OPERATIONAL' AND p.status = 'OPERATIONAL'
  `)
  return res.rows.map((r) => `${r.provider_key}:${r.provider_model_id}`)
}

async function createIsolatedPlan(pool, options = {}) {
  const seq = nextSeq()
  const key = `e2e-plan-${RUN_TAG}-${seq}`
  const name = `E2E Test Plan ${seq}`
  const features = Array.isArray(options.features)
    ? options.features
    : ['chat', 'compare', 'research', 'image', 'audio', 'animation']
  const modelIds = Array.isArray(options.modelIds)
    ? options.modelIds
    : await queryOperationalModelIds(pool)

  const id = makeId('plan')
  const entitlements = { features, modelIds }
  await pool.query(
    `INSERT INTO subscription_plans (
       id, key, name, description, monthly_price_minor, yearly_price_minor,
       currency, trial_days, monthly_token_allowance, feature_entitlements,
       is_active, created_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, 'INR', 0, $7, $8::jsonb, true, NOW(), NOW())`,
    [
      id,
      key,
      name,
      'Ephemeral E2E test plan',
      99900,
      999000,
      '5000000',
      JSON.stringify(entitlements),
    ],
  )
  registry.planKeys.add(key)
  return { id, key }
}

async function attachSubscription(pool, userId, options = {}) {
  if (options.useFreeTrial) {
    const trialRes = await pool.query(
      `SELECT id, key FROM subscription_plans WHERE key = 'free-trial' AND is_active = true LIMIT 1`,
    )
    if (trialRes.rows.length > 0) {
      const plan = trialRes.rows[0]
      const subId = makeId('sub')
      await pool.query(
        `INSERT INTO subscriptions (
           id, user_id, plan_id, status, trial_ends_at, current_period_ends_at,
           cancel_at_period_end, created_at, updated_at
         ) VALUES ($1, $2, $3, 'TRIALING', NOW() + INTERVAL '7 days', NOW() + INTERVAL '7 days', false, NOW(), NOW())`,
        [subId, userId, plan.id],
      )
      return { subscriptionId: subId, planKey: plan.key }
    }
  }

  const plan = await createIsolatedPlan(pool, options)
  const subId = makeId('sub')
  await pool.query(
    `INSERT INTO subscriptions (
       id, user_id, plan_id, status, billing_interval, current_period_ends_at,
       cancel_at_period_end, created_at, updated_at
     ) VALUES ($1, $2, $3, 'ACTIVE', 'MONTHLY', NOW() + INTERVAL '7 days', false, NOW(), NOW())`,
    [subId, userId, plan.id],
  )
  return { subscriptionId: subId, planKey: plan.key }
}

async function signInViaCredentials(context, email, password) {
  await clearRateLimitBuckets([
    ['login-ip', '127.0.0.1'],
    ['login-ip', '::1'],
    ['login-email', email],
  ])

  const csrfRes = await context.request.get(`${BASE_URL}/api/auth/csrf`, {
    timeout: TIMEOUTS.action,
  })
  if (!csrfRes.ok()) {
    throw new Error(`Failed to fetch CSRF token: HTTP ${csrfRes.status()}`)
  }
  const { csrfToken } = await csrfRes.json()
  if (!csrfToken) {
    throw new Error('CSRF token missing from /api/auth/csrf response')
  }

  const loginRes = await context.request.post(`${BASE_URL}/api/auth/callback/credentials`, {
    form: {
      csrfToken,
      email,
      password,
      callbackUrl: `${BASE_URL}/workspace`,
      json: 'true',
    },
    headers: {
      origin: BASE_URL,
    },
    timeout: TIMEOUTS.action,
  })
  if (loginRes.status() >= 400) {
    throw new Error(`Credentials login failed with HTTP ${loginRes.status()}`)
  }

  const cookies = await context.cookies(BASE_URL)
  const hasSessionCookie = cookies.some((c) => c.name === COOKIE_NAMES.sessionToken && Boolean(c.value))
  if (!hasSessionCookie) {
    throw new Error(`Credentials login succeeded but cookie ${COOKIE_NAMES.sessionToken} was not set`)
  }
}

async function injectJwtCookie(context, userId, sessionVersion = 0) {
  const secret = getAuthSecret()
  const cookieName = COOKIE_NAMES.sessionToken
  const token = await jwtEncode({
    token: {
      sub: userId,
      sessionVersion,
    },
    secret,
    salt: cookieName,
    maxAge: 60 * 60 * 24,
  })

  await context.addCookies([
    {
      name: cookieName,
      value: token,
      url: BASE_URL,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ])
}

async function ensureGuestPolicyEnabled(pool) {
  if (registry.guestPolicySnapshot === undefined) {
    const existing = await pool.query(`SELECT id, settings FROM guest_policies WHERE id = 'global' LIMIT 1`)
    registry.guestPolicySnapshot = existing.rows.length > 0 ? existing.rows[0].settings : null
  }
  const enabledSettings = {
    enabled: true,
    dailyRequestLimit: 25,
    dailyBudgetUsd: 1.0,
    allowedModelIds: [],
    updatedByTest: true,
  }
  await pool.query(
    `INSERT INTO guest_policies (id, settings, updated_at)
     VALUES ('global', $1::jsonb, NOW())
     ON CONFLICT (id) DO UPDATE SET settings = $1::jsonb, updated_at = NOW()`,
    [JSON.stringify(enabledSettings)],
  )
}

/**
 * Create an isolated browser context authenticated as one of 5 roles:
 * - 'unauthenticated'
 * - 'guest'
 * - 'standardUser'
 * - 'delegatedAdmin'
 * - 'ownerAdmin'
 */
export async function createSessionContext(browser, role, options = {}) {
  const viewport = options.viewport ?? VIEWPORTS.desktop
  const context = await browser.newContext({ viewport })
  const pool = getDbPool()

  if (role === 'unauthenticated') {
    return {
      role,
      context,
      userId: null,
      email: null,
      cleanup: async () => {
        await context.close().catch(() => {})
      },
    }
  }

  if (role === 'guest') {
    if (options.ensureGuestPolicy) {
      await ensureGuestPolicyEnabled(pool)
    }

    const policyRow = await pool.query(`SELECT settings FROM guest_policies WHERE id = 'global' LIMIT 1`)
    const guestEnabled = Boolean(policyRow.rows[0]?.settings?.enabled)

    if (!guestEnabled) {
      return {
        role,
        context,
        userId: null,
        email: null,
        guestEnabled: false,
        cleanup: async () => {
          await context.close().catch(() => {})
        },
      }
    }

    const res = await context.request.post(`${BASE_URL}/api/guest/session`, {
      headers: { origin: BASE_URL },
      timeout: TIMEOUTS.action,
    })

    if (!res.ok()) {
      return {
        role,
        context,
        userId: null,
        email: null,
        guestEnabled: false,
        status: res.status(),
        cleanup: async () => {
          await context.close().catch(() => {})
        },
      }
    }

    const cookies = await context.cookies(BASE_URL)
    const guestCookie = cookies.find((c) => c.name === COOKIE_NAMES.guestToken)
    if (guestCookie?.value) {
      const tokenHash = createHash('sha256').update(guestCookie.value).digest('hex')
      registry.guestTokenHashes.add(tokenHash)
    }

    return {
      role,
      context,
      userId: null,
      email: null,
      guestEnabled: true,
      cleanup: async () => {
        await context.close().catch(() => {})
      },
    }
  }

  if (role === 'ownerAdmin') {
    const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase()
    if (!ownerEmail) {
      await context.close().catch(() => {})
      throw new Error('OWNER_EMAIL is not configured in .env.local; cannot mint ownerAdmin session.')
    }

    const ownerRes = await pool.query(
      `SELECT id, email, role, is_active, email_verified, session_version, age_consent_given
       FROM users
       WHERE role = 'SUPER_ADMIN' AND lower(email) = $1
       LIMIT 1`,
      [ownerEmail],
    )
    const owner = ownerRes.rows[0]
    if (!owner || !owner.is_active || !owner.email_verified) {
      await context.close().catch(() => {})
      throw new Error('Configured SUPER_ADMIN owner account is missing, inactive, or unverified.')
    }

    await clearRateLimitBuckets([
      ['admin-read', owner.id],
      ['admin-write', owner.id],
      ['age-verify', owner.id],
      ['eporner-catalog', owner.id],
    ])
    registry.ownerAdminIdsCleared.add(owner.id)

    await injectJwtCookie(context, owner.id, owner.session_version ?? 0)

    const handle = {
      role,
      context,
      userId: owner.id,
      email: owner.email,
      isExistingOwner: true,
      ageConsentGiven: Boolean(owner.age_consent_given),
      cleanup: async () => {
        await clearRateLimitBuckets([
          ['admin-read', owner.id],
          ['admin-write', owner.id],
          ['age-verify', owner.id],
          ['eporner-catalog', owner.id],
        ]).catch(() => {})
        await context.close().catch(() => {})
      },
    }
    return handle
  }

  if (role === 'standardUser' || role === 'delegatedAdmin') {
    const seq = nextSeq()
    const dbRole = role === 'delegatedAdmin' ? 'ADMIN' : 'USER'
    const prefix = role === 'delegatedAdmin' ? 'e2e-admin' : 'e2e-user'
    const email = `${prefix}-${RUN_TAG}-${seq}@omniai.local`
    const userId = makeId(role === 'delegatedAdmin' ? 'adm' : 'usr')
    const password = randomBytes(18).toString('base64url') + '!A1'
    const passwordHash = await bcryptHash(password, 8)
    const ageConsent = Boolean(options.ageConsent)

    await pool.query(
      `INSERT INTO users (
         id, name, email, email_verified, password_hash, role, is_active,
         billing_exempt, session_version, age_verified, age_verified_at,
         age_consent_given, age_consent_at, age_consent_purpose,
         created_at, updated_at
       ) VALUES (
         $1, $2, $3, NOW(), $4, $5::"Role", true,
         false, 0, $6, CASE WHEN $6 THEN NOW() ELSE NULL END,
         $6, CASE WHEN $6 THEN NOW() ELSE NULL END, CASE WHEN $6 THEN 'research' ELSE NULL END,
         NOW(), NOW()
       )`,
      [
        userId,
        options.name ?? (role === 'delegatedAdmin' ? `E2E Admin ${seq}` : `E2E User ${seq}`),
        email,
        passwordHash,
        dbRole,
        ageConsent,
      ],
    )
    registry.userIds.add(userId)

    let subscriptionInfo = null
    if (options.subscribed !== false) {
      subscriptionInfo = await attachSubscription(pool, userId, options)
    }

    if (role === 'delegatedAdmin' && Array.isArray(options.permissions)) {
      const grantId = makeId('grant')
      await pool.query(
        `INSERT INTO admin_permission_grants (id, user_id, permissions, note, created_at, updated_at)
         VALUES ($1, $2, $3::jsonb, 'E2E isolated grant', NOW(), NOW())`,
        [grantId, userId, JSON.stringify(options.permissions)],
      )
    }

    if (options.authMethod === 'jwt') {
      await injectJwtCookie(context, userId, 0)
    } else {
      await signInViaCredentials(context, email, password)
    }

    const handle = {
      role,
      context,
      userId,
      email,
      subscriptionInfo,
      isExistingOwner: false,
      cleanup: async () => {
        await cleanupSession(handle)
      },
    }
    return handle
  }

  await context.close().catch(() => {})
  throw new Error(`Unsupported E2E role: ${role}`)
}

async function deleteUserTree(pool, userIds) {
  if (!userIds.length) return

  const projRes = await pool.query('SELECT id FROM projects WHERE user_id = ANY($1::text[])', [userIds])
  const projectIds = projRes.rows.map((r) => r.id)
  if (projectIds.length) {
    const commentKeys = projectIds.map((pid) => `project-comments:${pid}`)
    await pool.query('DELETE FROM system_settings WHERE key = ANY($1::text[])', [commentKeys])
    await pool.query('UPDATE conversations SET project_id = NULL WHERE project_id = ANY($1::text[])', [projectIds])
    await pool.query('DELETE FROM projects WHERE id = ANY($1::text[])', [projectIds])
  }

  for (const uid of userIds) {
    await pool.query('DELETE FROM system_settings WHERE key LIKE $1 OR updated_by_id = $2', [`%${uid}%`, uid])
  }

  await pool.query('DELETE FROM usage_records WHERE user_id = ANY($1::text[])', [userIds])
  await pool.query('DELETE FROM audit_logs WHERE actor_id = ANY($1::text[])', [userIds])
  await pool.query('UPDATE guest_sessions SET converted_user_id = NULL WHERE converted_user_id = ANY($1::text[])', [userIds])
  await pool.query('DELETE FROM admin_permission_grants WHERE user_id = ANY($1::text[])', [userIds])
  await pool.query('DELETE FROM users WHERE id = ANY($1::text[])', [userIds])
}

export async function cleanupSession(handle) {
  if (!handle) return
  if (handle.context) {
    await handle.context.close().catch(() => {})
  }
  const pool = getDbPool()
  if (handle.userId && !handle.isExistingOwner && registry.userIds.has(handle.userId)) {
    await deleteUserTree(pool, [handle.userId])
    registry.userIds.delete(handle.userId)
  }
  if (handle.subscriptionInfo?.planKey && handle.subscriptionInfo.planKey.startsWith('e2e-plan-')) {
    await pool.query('DELETE FROM subscription_plans WHERE key = $1', [handle.subscriptionInfo.planKey])
    registry.planKeys.delete(handle.subscriptionInfo.planKey)
  }
}

export async function cleanupAll() {
  const pool = getDbPool()

  try {
    if (registry.guestTokenHashes.size > 0) {
      const hashes = [...registry.guestTokenHashes]
      const gsRes = await pool.query('SELECT id FROM guest_sessions WHERE token_hash = ANY($1::text[])', [hashes])
      const gsIds = gsRes.rows.map((r) => r.id)
      if (gsIds.length) {
        await pool.query('DELETE FROM guest_requests WHERE session_id = ANY($1::text[])', [gsIds])
        await pool.query('DELETE FROM guest_sessions WHERE id = ANY($1::text[])', [gsIds])
      }
      registry.guestTokenHashes.clear()
    }

    if (registry.userIds.size > 0) {
      const userIds = [...registry.userIds]
      await deleteUserTree(pool, userIds)
      registry.userIds.clear()
    }

    if (registry.planKeys.size > 0) {
      const planKeys = [...registry.planKeys]
      await pool.query('DELETE FROM subscription_plans WHERE key = ANY($1::text[])', [planKeys])
      registry.planKeys.clear()
    }

    if (registry.guestPolicySnapshot !== undefined) {
      if (registry.guestPolicySnapshot === null) {
        await pool.query(`DELETE FROM guest_policies WHERE id = 'global'`)
      } else {
        await pool.query(
          `INSERT INTO guest_policies (id, settings, updated_at)
           VALUES ('global', $1::jsonb, NOW())
           ON CONFLICT (id) DO UPDATE SET settings = $1::jsonb, updated_at = NOW()`,
          [JSON.stringify(registry.guestPolicySnapshot)],
        )
      }
      registry.guestPolicySnapshot = undefined
    }

    for (const ownerId of registry.ownerAdminIdsCleared) {
      await clearRateLimitBuckets([
        ['admin-read', ownerId],
        ['admin-write', ownerId],
        ['age-verify', ownerId],
        ['eporner-catalog', ownerId],
      ]).catch(() => {})
    }
    registry.ownerAdminIdsCleared.clear()

    await clearRateLimitBuckets([
      ['login-ip', '127.0.0.1'],
      ['login-ip', '::1'],
    ]).catch(() => {})
  } finally {
    if (sharedPool) {
      await sharedPool.end().catch(() => {})
      sharedPool = null
    }
  }
}
