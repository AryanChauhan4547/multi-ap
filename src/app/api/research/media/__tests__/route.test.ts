import assert from 'node:assert/strict'
import test from 'node:test'
import { GET } from '../route.ts'

test('GET returns nextOffset and hasMore for pagination', async () => {
  const req = new Request('http://localhost/api/research/media?q=cats&limit=10&offset=0')
  const res = await GET(req)
  const data = await res.json()
  assert.ok(data.hasOwnProperty('nextOffset'))
  assert.ok(data.hasOwnProperty('hasMore'))
  assert.ok(data.nextOffset > 0)
})

test('GET respects offset parameter', async () => {
  const req1 = new Request('http://localhost/api/research/media?q=cats&limit=5&offset=0')
  const req2 = new Request('http://localhost/api/research/media?q=cats&limit=5&offset=5')
  const res1 = await GET(req1)
  const res2 = await GET(req2)
  const data1 = await res1.json()
  const data2 = await res2.json()
  assert.notEqual(data1.media[0]?.url, data2.media[0]?.url)
})