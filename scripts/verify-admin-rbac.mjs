#!/usr/bin/env node
/**
 * Verifies Admin RBAC and UI navigation permission gating in the real browser:
 * 1. standardUser: /workspace sidebar must NOT show Admin Panel; /admin redirects/denies.
 * 2. delegatedAdmin: /admin sidebar shows permitted sections and hides ownerOnly (RBAC, Settings).
 */
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { BASE_URL, resolveChromiumExecutable } from '../tests/e2e/redesign/lib/config.mjs'
import { cleanupAll, createSessionContext } from '../tests/e2e/redesign/lib/auth.mjs'

async function main() {
  const executablePath = resolveChromiumExecutable()
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  })

  let stdSession = null
  let delSession = null

  try {
    // 1. Standard user check
    stdSession = await createSessionContext(browser, 'standardUser')
    const stdPage = await stdSession.context.newPage()
    await stdPage.goto(`${BASE_URL}/workspace`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    const adminLinkCount = await stdPage.locator('aside a[href="/admin"]').count()
    assert.equal(adminLinkCount, 0, 'standardUser must not see Admin Panel link in sidebar')

    await stdPage.goto(`${BASE_URL}/admin`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    const stdAdminUrl = stdPage.url()
    assert.ok(
      !stdAdminUrl.endsWith('/admin') || (await stdPage.locator('nav[aria-label="Admin navigation"]').count()) === 0,
      `standardUser must not access Admin shell (url=${stdAdminUrl})`,
    )
    console.log('PASS: standardUser cannot see Admin Panel link or enter /admin shell')

    // 2. Delegated admin check
    delSession = await createSessionContext(browser, 'delegatedAdmin')
    const delPage = await delSession.context.newPage()
    await delPage.goto(`${BASE_URL}/admin`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    const usersNavCount = await delPage.locator('nav[aria-label="Admin navigation"] a[href="/admin/users"]').count()
    const rbacNavCount = await delPage.locator('nav[aria-label="Admin navigation"] a[href="/admin/rbac"]').count()
    const settingsNavCount = await delPage.locator('nav[aria-label="Admin navigation"] a[href="/admin/settings"]').count()
    assert.ok(usersNavCount >= 1, 'delegatedAdmin with users.read must see Users nav item')
    assert.equal(rbacNavCount, 0, 'delegatedAdmin must NOT see ownerOnly RBAC nav item')
    assert.equal(settingsNavCount, 0, 'delegatedAdmin must NOT see ownerOnly Settings nav item')
    console.log('PASS: delegatedAdmin sees permitted items and hides ownerOnly items (RBAC, Settings)')
  } finally {
    if (stdSession) await stdSession.cleanup().catch(() => {})
    if (delSession) await delSession.cleanup().catch(() => {})
    await browser.close().catch(() => {})
    await cleanupAll().catch(() => {})
  }
}

main().catch((err) => {
  console.error('RBAC check failed:', err)
  process.exit(1)
})
