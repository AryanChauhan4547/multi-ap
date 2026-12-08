import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { canManageUserTarget } from '../src/lib/user-admin-policy.ts'
import { classifyChatRequest } from '../src/lib/live-search-router.ts'

test('canManageUserTarget protects self, SUPER_ADMIN, and configured owner from removal', () => {
  assert.equal(
    canManageUserTarget('owner-1', { id: 'owner-1', email: 'owner@example.com', role: 'USER' }, 'owner@example.com'),
    false,
  )
  assert.equal(
    canManageUserTarget('owner-1', { id: 'sa-2', email: 'sa@example.com', role: 'SUPER_ADMIN' }, 'owner@example.com'),
    false,
  )
  assert.equal(
    canManageUserTarget('admin-1', { id: 'owner-2', email: 'owner@example.com', role: 'USER' }, 'owner@example.com'),
    false,
  )
  assert.equal(
    canManageUserTarget('owner-1', { id: 'user-3', email: 'disposable@example.com', role: 'USER' }, 'owner@example.com'),
    true,
  )
})


test('ChatComposer renders a single + ChatToolsMenu without duplicate AttachmentButtons', () => {
  const composerSrc = readFileSync(new URL('../src/components/chat-composer.tsx', import.meta.url), 'utf8')
  assert.ok(composerSrc.includes('<ChatToolsMenu'))
  assert.equal(composerSrc.includes('<AttachmentButtons'), false)
})

test('Admin user removal route enforces owner-only permission and reauthentication', () => {
  const routeSrc = readFileSync(new URL('../src/app/api/admin/users/[userId]/route.ts', import.meta.url), 'utf8')
  assert.ok(routeSrc.includes('export async function DELETE'))
  assert.ok(routeSrc.includes('actorIsOwner'))
  assert.ok(routeSrc.includes('ADMIN_USER_DEACTIVATED'))
  assert.ok(routeSrc.includes('ADMIN_USER_DELETED'))
})

test('Qwen search router treats greetings as fast without triggering live search', () => {
  for (const greeting of ['hi', 'hii', 'hiii', 'hello', 'namaste', 'kaise ho', 'kya haal hai', 'what is 2+2?']) {
    assert.equal(classifyChatRequest(greeting, 'medium', 'auto'), 'fast', `Expected fast for "${greeting}"`)
    assert.equal(classifyChatRequest(greeting, 'medium', 'live'), 'fast', `Expected fast even in live mode for "${greeting}"`)
  }
  assert.equal(classifyChatRequest('latest AI news', 'medium', 'auto'), 'live_search')
})

test('MermaidCard enforces strict securityLevel and chat SSE route includes keepalive heartbeat', () => {
  const mermaidSrc = readFileSync(new URL('../src/components/MermaidCard.tsx', import.meta.url), 'utf8')
  assert.ok(mermaidSrc.includes("securityLevel: 'strict'"))
  const chatRouteSrc = readFileSync(new URL('../src/app/api/chat/route.ts', import.meta.url), 'utf8')
  assert.ok(chatRouteSrc.includes(': keepalive'))
  assert.ok(chatRouteSrc.includes('x-accel-buffering'))
})
