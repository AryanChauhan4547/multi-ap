import { POST } from '@/app/api/media/animation/generate/route'
import { getPrisma } from '@/lib/prisma'

test('rejects user without animation entitlement with 403', async () => {
  const request = new Request('http://localhost/api/media/animation/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'origin': 'http://localhost' },
    body: JSON.stringify({ prompt: 'animation of a cat', duration: 10, resolution: '4k', fps: 60 }),
  })
  const response = await POST(request)
  expect(response.status).toBe(403)
})

test('accepts resolution=4k fps=60 parameters', async () => {
  const request = new Request('http://localhost/api/media/animation/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'origin': 'http://localhost' },
    body: JSON.stringify({ prompt: 'animation of a cat', duration: 10, resolution: '4k', fps: 60, modelId: 'test-model' }),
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