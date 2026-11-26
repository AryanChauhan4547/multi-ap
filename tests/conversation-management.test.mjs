import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { z } from 'zod'
import { readBoundedJsonRequest } from '../src/lib/bounded-json-request.ts'

async function harness({ user = { id: 'user' }, trusted = true, allowed = true, extraRows = [] } = {}) {
  const rows = [
    { id: 'mine', userId: 'user', title: 'Question', pinned: false, archived: false, deletedAt: null },
    { id: 'other', userId: 'other-user', title: 'Private', pinned: false, archived: false, deletedAt: null },
    { id: 'archived', userId: 'user', title: 'Earlier', pinned: false, archived: true, deletedAt: null },
    ...extraRows,
  ].map((row) => ({ updatedAt: new Date('2026-11-07T12:00:00Z'), ...row }))
  const matches = (row, where) => Object.entries(where).every(([key, value]) => {
    if (key === 'OR') return value.some((clause) => matches(row, clause))
    if (value && typeof value === 'object' && 'lt' in value) return row[key] < value.lt
    if (key === 'updatedAt') return row[key].getTime() === value.getTime()
    return row[key] === value
  })
  let writes = 0
  const db = { conversation: {
    updateMany: async ({ where, data }) => {
      assert.equal(where.user.isActive, true)
      assert.equal(where.user.emailVerified.not, null)
      const row = rows.find((item) => matches(item, { id: where.id, userId: where.userId, deletedAt: where.deletedAt }))
      if (!row) return { count: 0 }
      Object.assign(row, data)
      writes += 1
      return { count: 1 }
    },
    findFirst: async ({ where }) => rows.find((item) => matches(item, where)) ?? null,
    findMany: async ({ where, take }) => rows.filter((item) => matches(item, where))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
      .slice(0, take),
  } }
  const dependencies = {
    'next/server': { NextResponse: Response },
    zod: { z },
    '@/lib/current-user': { getCurrentUser: async () => user },
    '@/lib/prisma': { getPrisma: () => db },
    '@/lib/chat-history': {},
    '@/lib/chat-recovery': { recoverStaleChatRequests: async () => 0 },
    '@/lib/http-security': { isTrustedSameOrigin: () => trusted },
    '@/lib/rate-limit': { consumeRateLimit: async () => allowed ? { status: 'ok' } : { status: 'limited' } },
    '@/lib/bounded-json-request': { readBoundedJsonRequest },
  }
  const source = await readFile(new URL('../src/app/api/conversations/route.ts', import.meta.url), 'utf8')
  const exports = {}
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { exports, URL, require: (name) => {
    if (!(name in dependencies)) throw new Error(name)
    return dependencies[name]
  } })
  return { ...exports, rows, writes: () => writes }
}

const request = (data, method = 'PATCH') => new Request('https://omniai.test/api/conversations', {
  method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data),
})

test('conversation updates persist trimmed titles, pinning, archiving, and restoration for the authenticated account', async () => {
  const app = await harness()
  assert.equal((await app.PATCH(request({ id: 'mine', title: '  New title  ', pinned: true, archived: true }))).status, 200)
  assert.equal(app.rows[0].title, 'New title')
  assert.equal(app.rows[0].pinned, true)
  assert.equal(app.rows[0].archived, true)
  assert.equal((await app.PATCH(request({ id: 'mine', archived: false }))).status, 200)
  assert.equal(app.rows[0].archived, false)
})

test('another account conversation cannot be renamed or reassigned', async () => {
  const app = await harness()
  assert.equal((await app.PATCH(request({ id: 'other', title: 'Changed' }))).status, 404)
  assert.equal((await app.PATCH(request({ id: 'other', userId: 'user', title: 'Changed' }))).status, 400)
  assert.equal(app.rows[1].title, 'Private')
  assert.equal(app.writes(), 0)
})

test('conversation update rejects unauthenticated, cross-origin, and rate-limited requests before writes', async () => {
  for (const [options, status] of [[{ user: null }, 401], [{ trusted: false }, 403], [{ allowed: false }, 429]]) {
    const app = await harness(options)
    assert.equal((await app.PATCH(request({ id: 'mine', pinned: true }))).status, status)
    assert.equal(app.writes(), 0)
  }
})

test('conversation update rejects empty, oversized, and invalid changes', async () => {
  const app = await harness()
  for (const data of [{ id: 'mine' }, { id: 'mine', title: ' ' }, { id: 'mine', pinned: 'true' }, { id: 'mine', title: 'a'.repeat(81) }]) {
    assert.equal((await app.PATCH(request(data))).status, 400)
  }
  assert.equal((await app.PATCH(request({ id: 'mine', title: 'a'.repeat(3000) }))).status, 413)
  assert.equal(app.writes(), 0)
})

test('saved-chat listings expose only the authenticated account and requested archive state', async () => {
  const app = await harness()
  const active = await (await app.GET(new Request('https://omniai.test/api/conversations'))).json()
  const archived = await (await app.GET(new Request('https://omniai.test/api/conversations?archived=true'))).json()
  assert.deepEqual(active.conversations.map((row) => row.id), ['mine'])
  assert.deepEqual(archived.conversations.map((row) => row.id), ['archived'])
})

test('conversation pagination traverses pins and timestamp ties without skipping or repeating chats', async () => {
  const extraRows = Array.from({ length: 115 }, (_, index) => ({
    id: `chat-${String(index).padStart(3, '0')}`, userId: 'user', title: `Chat ${index}`,
    pinned: index < 55, archived: false, deletedAt: null,
    updatedAt: new Date(`2026-11-0${index % 2 ? 6 : 7}T12:00:00Z`),
  }))
  const app = await harness({ extraRows })
  const all = []
  let cursor = null
  let pages = 0
  do {
    const response = await app.GET(new Request(`https://omniai.test/api/conversations${cursor ? `?cursor=${cursor}` : ''}`))
    assert.equal(response.status, 200)
    const page = await response.json()
    assert.ok(page.conversations.length <= 50)
    all.push(...page.conversations)
    cursor = page.nextCursor
    assert.ok(++pages <= 3, 'Pagination must terminate')
  } while (cursor)
  const expected = app.rows.filter((row) => row.userId === 'user' && !row.archived)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt || (a.id < b.id ? 1 : -1))
  assert.deepEqual(all.map((row) => row.id), expected.map((row) => row.id))
  assert.equal(new Set(all.map((row) => row.id)).size, 116)
})

test('conversation cursors cannot access other accounts or a different archive view', async () => {
  const app = await harness()
  for (const cursor of ['other', 'archived', 'missing']) {
    assert.equal((await app.GET(new Request(`https://omniai.test/api/conversations?cursor=${cursor}`))).status, 404)
  }
  assert.equal((await app.GET(new Request(`https://omniai.test/api/conversations?cursor=${'a'.repeat(65)}`))).status, 400)
})

test('deletion removes only the owned chat from history and prevents later reads and edits', async () => {
  const app = await harness()
  assert.equal((await app.DELETE(request({ id: 'other' }, 'DELETE'))).status, 404)
  assert.equal((await app.DELETE(request({ id: 'mine' }, 'DELETE'))).status, 200)
  assert.ok(app.rows[0].deletedAt)
  const response = await app.GET(new Request('https://omniai.test/api/conversations'))
  assert.deepEqual((await response.json()).conversations, [])
  assert.equal((await app.GET(new Request('https://omniai.test/api/conversations?id=mine'))).status, 404)
  assert.equal((await app.PATCH(request({ id: 'mine', title: 'Changed' }))).status, 404)
  assert.equal(app.writes(), 1)
})
