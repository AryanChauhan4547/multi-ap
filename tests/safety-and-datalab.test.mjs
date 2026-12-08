import assert from 'node:assert/strict'
import test from 'node:test'
import { escapeCsvCell } from '../src/lib/csv-escape.ts'
import { isPrivateOrReservedIp, isPublicHttpsSyntax, assertSafePublicHttpsUrl } from '../src/lib/url-safety.ts'

test('escapeCsvCell neutralizes spreadsheet formula injection prefixes', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), "'=CMD(\"calc\")".includes('"') ? `"'=CMD(""calc"")"` : "'=CMD")
  assert.equal(escapeCsvCell('+1+1'), "'+1+1")
  assert.equal(escapeCsvCell('-10'), "'-10")
  assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)")
  assert.equal(escapeCsvCell('normal value'), 'normal value')
})

test('url-safety rejects private IPv4, IPv6 loopback/ULA/mapped IPv4, non-HTTPS, and localhost', async () => {
  for (const badIp of ['127.0.0.1', '10.0.0.1', '172.16.5.4', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateOrReservedIp(badIp), true, `Expected ${badIp} to be private`)
  }
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false)

  for (const badUrl of ['http://example.com', 'file:///etc/passwd', 'https://localhost/admin', 'https://127.0.0.1:8080', 'https://user:pass@example.com', 'https://169.254.169.254/latest']) {
    assert.equal(isPublicHttpsSyntax(badUrl), null, `Expected ${badUrl} to be rejected`)
    await assert.rejects(() => assertSafePublicHttpsUrl(badUrl))
  }

  assert.ok(isPublicHttpsSyntax('https://en.wikipedia.org/wiki/TypeScript'))
})
