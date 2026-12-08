import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { chromium } from 'playwright-core'

const __dirname = dirname(fileURLToPath(import.meta.url))

export const PROJECT_ROOT = resolve(__dirname, '../../../..')

// Load .env.local first (without overriding explicit shell env), then .env fallback
dotenv.config({ path: join(PROJECT_ROOT, '.env.local') })
dotenv.config({ path: join(PROJECT_ROOT, '.env') })

export const BASE_URL = (process.env.E2E_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '')

export const VIEWPORTS = Object.freeze({
  desktop: { name: 'desktop', width: 1440, height: 900 },
  laptop: { name: 'laptop', width: 1280, height: 800 },
  tablet: { name: 'tablet', width: 768, height: 1024 },
  mobile: { name: 'mobile', width: 390, height: 844 },
})

export const TIMEOUTS = Object.freeze({
  navigation: 20_000,
  action: 10_000,
  stream: 45_000,
  short: 5_000,
})

function computeUseSecureCookies() {
  if (process.env.E2E_BASE_URL?.startsWith('https://')) return true
  const configured = process.env.NEXTAUTH_URL
  return process.env.NODE_ENV === 'production' && Boolean(configured) && !configured.startsWith('http://')
}

export const COOKIE_NAMES = Object.freeze({
  sessionToken: computeUseSecureCookies() ? '__Secure-authjs.session-token' : 'authjs.session-token',
  guestToken:
    process.env.NODE_ENV === 'production' && Boolean(process.env.NEXTAUTH_URL?.startsWith('https://'))
      ? '__Host-omniai-guest'
      : 'omniai-guest',
})

export function resolveChromiumExecutable() {
  const envPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  if (envPath && existsSync(envPath)) return envPath

  try {
    const pwPath = chromium.executablePath()
    if (pwPath && existsSync(pwPath)) return pwPath
  } catch {
    // Fall back to cache/system probe
  }

  const macCacheDir = join(homedir(), 'Library', 'Caches', 'ms-playwright')
  if (existsSync(macCacheDir)) {
    const entries = readdirSync(macCacheDir)
      .filter((name) => name.startsWith('chromium-'))
      .sort()
      .reverse()
    for (const entry of entries) {
      for (const arch of ['chrome-mac-arm64', 'chrome-mac-x64']) {
        const bin = join(
          macCacheDir,
          entry,
          arch,
          'Google Chrome for Testing.app',
          'Contents',
          'MacOS',
          'Google Chrome for Testing',
        )
        if (existsSync(bin)) return bin
      }
    }
  }

  const sysChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  if (existsSync(sysChrome)) return sysChrome

  throw new Error(
    'No Chromium executable found. Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH or install Playwright Chromium.',
  )
}

export async function assertServerReachable(baseUrl = BASE_URL) {
  let response
  try {
    response = await fetch(baseUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUTS.short),
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`E2E server unreachable at ${baseUrl}: ${message}`)
  }
  if (response.status >= 500) {
    throw new Error(`E2E server at ${baseUrl} responded with HTTP ${response.status}`)
  }
  return response.status
}
