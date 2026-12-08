import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { getBrowserSessionManager, resolveAddressBarTarget } from '../src/lib/browser-session-manager.ts'

test('resolveAddressBarTarget handles HTTPS URLs, bare domains, and search queries', () => {
  assert.deepEqual(resolveAddressBarTarget('https://example.com/docs'), {
    targetUrl: 'https://example.com/docs',
    isSearch: false,
  })
  assert.deepEqual(resolveAddressBarTarget('arxiv.org/abs/1905.09749'), {
    targetUrl: 'https://arxiv.org/abs/1905.09749',
    isSearch: false,
  })
  assert.deepEqual(resolveAddressBarTarget('quantum computing rsa', 'duckduckgo'), {
    targetUrl: 'https://duckduckgo.com/?q=quantum%20computing%20rsa',
    isSearch: true,
  })
  assert.deepEqual(resolveAddressBarTarget('quantum computing rsa'), {
    targetUrl: 'https://duckduckgo.com/?q=quantum%20computing%20rsa',
    isSearch: true,
  })
})

test('BrowserSessionManager isolates sessions, persists cookies across reloads, blocks SSRF, and streams CDP frames', async () => {
  const manager = getBrowserSessionManager()
  const userA = `test-user-a-${Date.now()}`
  const userB = `test-user-b-${Date.now()}`

  try {
    const stateA = await manager.getSessionState(userA)
    const stateB = await manager.getSessionState(userB)
    const tabA = stateA.tabs[0]
    const tabB = stateB.tabs[0]
    assert.notEqual(tabA.id, tabB.id)

    // Cross-user isolation
    await assert.rejects(() => manager.setActiveTab(userB, tabA.id), /Tab not found/)
    await assert.rejects(() => manager.closeTab(userB, tabA.id), /Tab not found/)
    await assert.rejects(() => manager.navigate(userB, tabA.id, 'https://example.com'), /Tab not found/)

    // SSRF / Private network / Cloud metadata blocking
    await assert.rejects(() => manager.navigate(userA, tabA.id, 'http://127.0.0.1:3000'))
    await assert.rejects(() => manager.navigate(userA, tabA.id, 'https://localhost:3000'))
    await assert.rejects(() => manager.navigate(userA, tabA.id, 'http://169.254.169.254/latest/meta-data/'))

    // Multi-tab creation & live navigation
    const secondTab = await manager.createTab(userA)
    const navResult = await manager.navigate(userA, secondTab.id, 'https://example.com')
    assert.equal(navResult.isSecure, true)
    assert.ok(navResult.url.startsWith('https://example.com'))

    // Verify cookie & localStorage persistence across session reload (CAPTCHA-reduction continuity)
    const sessionA = manager['sessions'].get(userA)
    const liveTab = sessionA.tabs.get(secondTab.id)
    await liveTab.page.evaluate(() => {
      document.cookie = 'omni_persist_test=ok; path=/'
      localStorage.setItem('omni_ls_test', 'persisted')
    })
    await manager.destroySession(userA, true)

    const reloadedStateA = await manager.getSessionState(userA)
    const reloadedTab = reloadedStateA.tabs[0]
    await manager.navigate(userA, reloadedTab.id, 'https://example.com')
    const persisted = await manager['sessions'].get(userA).tabs.get(reloadedTab.id).page.evaluate(() => ({
      cookie: document.cookie,
      ls: localStorage.getItem('omni_ls_test'),
    }))
    assert.ok(persisted.cookie.includes('omni_persist_test=ok'))
    assert.equal(persisted.ls, 'persisted')

    // Clear profile data wipes persisted state
    await manager.clearProfileData(userA)
    const clearedState = await manager.getSessionState(userA)
    await manager.navigate(userA, clearedState.tabs[0].id, 'https://example.com')
    const afterClear = await manager['sessions'].get(userA).tabs.get(clearedState.tabs[0].id).page.evaluate(() => ({
      cookie: document.cookie,
      ls: localStorage.getItem('omni_ls_test'),
    }))
    assert.equal(afterClear.ls, null)

    // CDP Screencast subscription delivers monotonic seq frames
    const seqs = []
    let firstFrame
    const unsub = await manager.subscribeScreencast(userA, clearedState.tabs[0].id, 'smooth', (f) => {
      seqs.push(f.seq)
      firstFrame ??= f.dataBase64
    })
    await manager.interact(userA, clearedState.tabs[0].id, { type: 'wheel', deltaX: 0, deltaY: 100 })
    await new Promise((r) => setTimeout(r, 250))
    await unsub()
    assert.ok(seqs.length >= 1)
    const { width, height } = await sharp(Buffer.from(firstFrame, 'base64')).metadata()
    // 'smooth' preset limits to 1280x720 per PERF_PRESETS
    assert.deepEqual({ width, height }, { width: 1280, height: 720 })
    for (let i = 1; i < seqs.length; i++) {
      assert.ok(seqs[i] > seqs[i - 1], 'Frame sequence IDs must be strictly monotonic')
    }
  } finally {
    await manager.clearProfileData(userA)
    await manager.clearProfileData(userB)
    await manager.shutdown()
  }
})
