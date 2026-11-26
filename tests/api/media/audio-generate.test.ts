import { POST } from '@/app/api/media/audio/generate/route'
import { getPrisma } from '@/lib/prisma'

test('rejects user without audio entitlement with 403', async () => {
  const request = new Request('http://localhost/api/media/audio/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'origin': 'http://localhost' },
    body: JSON.stringify({ prompt: 'upbeat pop song', duration: 30 }),
  })
  const response = await POST(request)
  expect(response.status).toBe(403)
})

test('streams SSE events for valid request with audio entitlement', async () => {
  const request = new Request('http://localhost/api/media/audio/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'origin': 'http://localhost' },
    body: JSON.stringify({ prompt: 'upbeat pop song', duration: 30, modelId: 'test-model' }),
  })
  const response = await POST(request)
  expect(response.status).toBe(200)
  const reader = response.body?.getReader()
  if (!reader) return
  const { done, value } = await reader.read()
  expect(done).toBe(false)
  const text = new TextDecoder().decode(value)
  expect(text).toContain('phase')
})