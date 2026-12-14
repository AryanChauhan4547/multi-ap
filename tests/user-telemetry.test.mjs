import assert from 'node:assert/strict'
import test from 'node:test'
import {
  clearUserTelemetryHistory,
  maskIpAddress,
  parseUserAgentSummary,
  readUserTelemetryRecord,
  recordUserTelemetryEvent,
  saveUserConsentAndProfile,
} from '../src/lib/user-telemetry.ts'

function createMockDb() {
  const settings = new Map()
  const audits = []
  const userUpdates = []
  return {
    settings,
    audits,
    userUpdates,
    systemSetting: {
      async findUnique({ where }) {
        return settings.has(where.key) ? { value: settings.get(where.key) } : null
      },
      async upsert({ where, create, update }) {
        settings.set(where.key, settings.has(where.key) ? update.value : create.value)
        return { key: where.key, value: settings.get(where.key) }
      },
    },
    auditLog: {
      async create({ data }) {
        audits.push(data)
        return data
      },
    },
    user: {
      async update(args) {
        userUpdates.push(args)
        return args.data
      },
    },
  }
}

test('parseUserAgentSummary classifies desktop, mobile, and tablet browsers/OS', () => {
  assert.deepEqual(
    parseUserAgentSummary('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'),
    { browser: 'Chrome', os: 'macOS', deviceType: 'desktop' },
  )
  assert.deepEqual(
    parseUserAgentSummary('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'),
    { browser: 'Safari', os: 'iOS', deviceType: 'mobile' },
  )
  assert.deepEqual(
    parseUserAgentSummary('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'),
    { browser: 'Safari', os: 'iOS', deviceType: 'tablet' },
  )
})

test('maskIpAddress masks the last octet and returns a deterministic short fingerprint', () => {
  const first = maskIpAddress('192.168.1.42')
  const second = maskIpAddress('192.168.1.42')
  assert.equal(first.ipMasked, '192.168.1.xxx')
  assert.equal(first.ipFingerprint?.length, 12)
  assert.equal(first.ipFingerprint, second.ipFingerprint)
  assert.deepEqual(maskIpAddress(null), { ipMasked: null, ipFingerprint: null })
})

test('recordUserTelemetryEvent strictly enforces user consent flags before storing data', async () => {
  const db = createMockDb()

  // Before consent: nothing is tracked
  const denied = await recordUserTelemetryEvent(db, 'user-1', {
    type: 'page_view',
    path: '/workspace/chat',
    label: 'Chat',
    device: { screenResolution: '1440x900', timezone: 'Asia/Kolkata' },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0',
    clientIp: '127.0.0.1',
  })
  assert.equal(denied.tracked, false)
  assert.equal(denied.record.device, null)
  assert.equal(denied.record.counters.totalPageViews, 0)

  // Grant consent + save personal profile
  const saved = await saveUserConsentAndProfile(db, 'user-1', {
    consent: {
      acknowledge: true,
      usageAndRouteTracking: true,
      deviceAndEnvironment: true,
      personalProfileAndInterests: true,
      personalizedAdsAndPush: true,
    },
    profile: {
      fullName: 'Aryan Chauhan',
      phone: '+91 99999 00000',
      city: 'Delhi',
      country: 'India',
      occupation: 'Software Developer',
      interests: ['Coding & Software', 'AI Agents & Automation'],
    },
  })
  assert.ok(saved.consent.acknowledgedAt)
  assert.equal(saved.profile.city, 'Delhi')
  assert.equal(db.audits.at(-1).action, 'USER_DATA_PREFERENCES_UPDATED')

  // Track page view + device + ad impression + ad click
  const pv = await recordUserTelemetryEvent(db, 'user-1', {
    type: 'page_view',
    path: '/workspace/chat',
    label: 'OmniAI Chat',
    device: { screenResolution: '1440x900', viewport: '1280x800', timezone: 'Asia/Kolkata', language: 'en-IN', colorScheme: 'dark' },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0',
    clientIp: '127.0.0.1',
  })
  assert.equal(pv.tracked, true)
  assert.equal(pv.record.counters.totalPageViews, 1)
  assert.equal(pv.record.counters.routeVisits['/workspace/chat'], 1)
  assert.equal(pv.record.device?.browser, 'Chrome')
  assert.equal(pv.record.device?.ipMasked, '127.0.0.xxx')

  await recordUserTelemetryEvent(db, 'user-1', {
    type: 'ad_impression',
    path: '/workspace/chat',
    label: 'Pro Offer',
  })
  const clicked = await recordUserTelemetryEvent(db, 'user-1', {
    type: 'ad_click',
    path: '/workspace/chat',
    label: 'Pro Offer',
  })
  assert.equal(clicked.record.counters.adImpressions, 1)
  assert.equal(clicked.record.counters.adClicks, 1)

  // Clear history keeps consent & profile intact while wiping device/events/counters
  const cleared = await clearUserTelemetryHistory(db, 'user-1', false)
  assert.equal(cleared.device, null)
  assert.equal(cleared.events.length, 0)
  assert.equal(cleared.counters.totalPageViews, 0)
  assert.equal(cleared.profile.city, 'Delhi')
  assert.equal((await readUserTelemetryRecord(db, 'user-1')).consent.personalizedAdsAndPush, true)
})
