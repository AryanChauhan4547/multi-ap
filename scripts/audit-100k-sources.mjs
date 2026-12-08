#!/usr/bin/env node
/**
 * 100K Domain Image-Source Audit Worker (sharded, resumable, zero new deps).
 *
 * Usage:
 *   node scripts/audit-100k-sources.mjs --shard=0 --shards=4 --concurrency=48 --timeout=5000
 *
 * Rules:
 * - Never fakes ACTIVE, never bypasses logins/CAPTCHAs/Cloudflare/paywalls/robots.txt.
 * - Respects User-agent: * Disallow: / in robots.txt.
 * - Appends each completed record immediately to data/source-audit/shard-<N>.jsonl.
 */

import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const INPUT_FILE = path.join(ROOT, 'data', 'image-sources-100k.txt')
const AUDIT_DIR = path.join(ROOT, 'data', 'source-audit')

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const ROBOTS_TIMEOUT_MS = 3000
const ROBOTS_MAX_REDIRECTS = 2
const ROBOTS_MAX_BYTES = 256 * 1024

const PAGE_MAX_REDIRECTS = 3
const PAGE_MAX_BYTES = 1_500_000

const IGNORED_IMAGE_SUBSTRINGS = /(1x1|spacer|logo|icon|sprite|favicon|blank|pixel)/i
const IMG_EXT_REGEX = /\.(?:jpe?g|png|webp|avif)$/i
const NON_IMAGE_EXT_REGEX = /\.(?:svg|ico|css|js|json|xml|html?|txt|pdf|mp4|webm|mp3)$/i

function parseArgs(argv) {
  const opts = {
    shard: 0,
    shards: 4,
    concurrency: 48,
    timeout: 5000,
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    let key
    let val
    if (arg.startsWith('--') && arg.includes('=')) {
      const idx = arg.indexOf('=')
      key = arg.slice(2, idx)
      val = arg.slice(idx + 1)
    } else if (arg.startsWith('--') && i + 1 < argv.length) {
      key = arg.slice(2)
      val = argv[++i]
    } else {
      continue
    }

    const num = Number(val)
    if (!Number.isFinite(num)) {
      throw new Error(`Invalid numeric value for --${key}: ${val}`)
    }
    if (key === 'shard') opts.shard = Math.trunc(num)
    else if (key === 'shards') opts.shards = Math.trunc(num)
    else if (key === 'concurrency') opts.concurrency = Math.trunc(num)
    else if (key === 'timeout') opts.timeout = Math.trunc(num)
  }

  if (opts.shards < 1) throw new Error('--shards must be >= 1')
  if (opts.shard < 0 || opts.shard >= opts.shards) {
    throw new Error(`--shard must be between 0 and ${opts.shards - 1}`)
  }
  if (opts.concurrency < 1) throw new Error('--concurrency must be >= 1')
  if (opts.timeout < 500) throw new Error('--timeout must be >= 500')

  return opts
}

function loadShardDomains(shard, shards) {
  const raw = fs.readFileSync(INPUT_FILE, 'utf8')
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const shardDomains = []
  for (let i = 0; i < lines.length; i++) {
    if (i % shards === shard) {
      shardDomains.push(lines[i])
    }
  }
  return shardDomains
}

function loadExistingProgress(outFile) {
  const doneSet = new Set()
  const statusCounts = {}
  if (!fs.existsSync(outFile)) {
    return { doneSet, statusCounts }
  }
  const content = fs.readFileSync(outFile, 'utf8')
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      const rec = JSON.parse(trimmed)
      if (rec && typeof rec.domain === 'string' && rec.domain.length > 0) {
        if (!doneSet.has(rec.domain)) {
          doneSet.add(rec.domain)
          const st = typeof rec.status === 'string' ? rec.status : 'OTHER'
          statusCounts[st] = (statusCounts[st] || 0) + 1
        }
      }
    } catch {
      // Ignore truncated trailing line from an interrupted run
    }
  }
  return { doneSet, statusCounts }
}

function classifyFetchError(err) {
  const code = String(err?.cause?.code || err?.code || '')
  const name = String(err?.name || err?.cause?.name || '')
  const msg = `${err?.message || ''} ${err?.cause?.message || ''}`.toLowerCase()

  if (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    code === 'UND_ERR_CONNECT_TIMEOUT' ||
    code === 'UND_ERR_HEADERS_TIMEOUT' ||
    code === 'UND_ERR_BODY_TIMEOUT' ||
    code === 'ETIMEDOUT' ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('aborted')
  ) {
    return { status: 'TIMEOUT', error: code || err?.message || 'Request timed out' }
  }

  if (
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'ENODATA' ||
    code === 'ESERVFAIL' ||
    msg.includes('enotfound') ||
    msg.includes('eai_again') ||
    msg.includes('getaddrinfo')
  ) {
    return { status: 'DNS_FAIL', error: code || err?.cause?.message || err?.message || 'DNS lookup failed' }
  }

  if (
    code.startsWith('ERR_TLS_') ||
    code.startsWith('CERT_') ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'ERR_SSL_WRONG_VERSION_NUMBER' ||
    msg.includes('certificate') ||
    msg.includes('ssl') ||
    msg.includes('tls') ||
    msg.includes('altnames')
  ) {
    return { status: 'TLS_ERROR', error: code || err?.cause?.message || err?.message || 'TLS error' }
  }

  return {
    status: 'CONN_ERROR',
    error: code || err?.cause?.message || err?.message || 'Connection failed',
  }
}

function singleHttpGet(urlStr, timeoutMs, maxBytes, accept) {
  return new Promise((resolve, reject) => {
    let parsed
    try {
      parsed = new URL(urlStr)
    } catch (err) {
      reject(err)
      return
    }
    const lib = parsed.protocol === 'http:' ? http : https
    let settled = false
    let req = null

    const finish = (fn, val) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn(val)
    }

    const timer = setTimeout(() => {
      const err = new Error('Request timeout')
      err.name = 'TimeoutError'
      err.code = 'ETIMEDOUT'
      if (req) req.destroy(err)
      finish(reject, err)
    }, Math.max(200, timeoutMs))

    req = lib.request(
      parsed,
      {
        method: 'GET',
        agent: false,
        family: 4,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: accept,
          'Accept-Language': 'en-US,en;q=0.9',
          Connection: 'close',
        },
      },
      (res) => {
        const status = res.statusCode || 0
        const location = res.headers.location || null
        const contentType = String(res.headers['content-type'] || '')

        if (status >= 300 && status < 400) {
          res.destroy()
          finish(resolve, { httpStatus: status, location, contentType, body: '' })
          return
        }

        const chunks = []
        let totalBytes = 0

        res.on('data', (chunk) => {
          if (settled) return
          const remaining = maxBytes - totalBytes
          if (remaining <= 0) {
            res.destroy()
            finish(resolve, {
              httpStatus: status,
              location,
              contentType,
              body: Buffer.concat(chunks).toString('utf8'),
            })
            return
          }
          if (chunk.length > remaining) {
            chunks.push(chunk.subarray(0, remaining))
            totalBytes += remaining
            res.destroy()
            finish(resolve, {
              httpStatus: status,
              location,
              contentType,
              body: Buffer.concat(chunks).toString('utf8'),
            })
            return
          }
          chunks.push(chunk)
          totalBytes += chunk.length
        })

        res.on('end', () => {
          finish(resolve, {
            httpStatus: status,
            location,
            contentType,
            body: chunks.length > 0 ? Buffer.concat(chunks).toString('utf8') : '',
          })
        })

        res.on('error', (err) => {
          if (chunks.length > 0 && !settled) {
            finish(resolve, {
              httpStatus: status,
              location,
              contentType,
              body: Buffer.concat(chunks).toString('utf8'),
            })
          } else {
            finish(reject, err)
          }
        })
      },
    )

    req.on('error', (err) => finish(reject, err))
    req.end()
  })
}

async function fetchWithRedirects(startUrl, { timeoutMs, maxRedirects, maxBytes, accept }) {
  let currentUrl = startUrl
  const deadline = Date.now() + timeoutMs

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const remainingMs = deadline - Date.now()
    if (remainingMs <= 100) {
      const err = new Error('Request timeout')
      err.name = 'TimeoutError'
      err.code = 'ETIMEDOUT'
      throw err
    }

    const res = await singleHttpGet(currentUrl, remainingMs, maxBytes, accept)

    if (res.httpStatus >= 300 && res.httpStatus < 400) {
      if (res.location && hop < maxRedirects) {
        let nextUrl
        try {
          nextUrl = new URL(res.location, currentUrl)
        } catch {
          return {
            httpStatus: res.httpStatus,
            finalUrl: currentUrl,
            contentType: res.contentType,
            body: '',
          }
        }
        if (nextUrl.protocol === 'http:' || nextUrl.protocol === 'https:') {
          currentUrl = nextUrl.toString()
          continue
        }
      }
      return {
        httpStatus: res.httpStatus,
        finalUrl: currentUrl,
        contentType: res.contentType,
        body: '',
      }
    }

    return {
      httpStatus: res.httpStatus,
      finalUrl: currentUrl,
      contentType: res.contentType,
      body: res.body,
    }
  }

  return {
    httpStatus: 310,
    finalUrl: currentUrl,
    contentType: '',
    body: '',
  }
}

function hasBlanketWildcardDisallow(robotsText) {
  let inWildcardGroup = false
  let sawRuleInGroup = false

  for (const rawLine of robotsText.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim()
    if (!line) continue

    const colonIdx = line.indexOf(':')
    if (colonIdx === -1) continue

    const key = line.slice(0, colonIdx).trim().toLowerCase()
    const val = line.slice(colonIdx + 1).trim()

    if (key === 'user-agent') {
      if (sawRuleInGroup) {
        inWildcardGroup = false
        sawRuleInGroup = false
      }
      if (val === '*') {
        inWildcardGroup = true
      }
    } else {
      sawRuleInGroup = true
      if (inWildcardGroup && key === 'disallow') {
        if (val === '/' || val === '/*') {
          return true
        }
      }
    }
  }
  return false
}

async function checkRobotsDisallowed(domain) {
  const robotsUrl = `https://${domain}/robots.txt`
  try {
    const res = await fetchWithRedirects(robotsUrl, {
      timeoutMs: ROBOTS_TIMEOUT_MS,
      maxRedirects: ROBOTS_MAX_REDIRECTS,
      maxBytes: ROBOTS_MAX_BYTES,
      accept: 'text/plain,text/*;q=0.9,*/*;q=0.8',
    })
    if (res.httpStatus >= 200 && res.httpStatus < 300) {
      const ct = res.contentType.toLowerCase()
      if (!ct.includes('text/html') && !ct.includes('application/xhtml+xml')) {
        if (hasBlanketWildcardDisallow(res.body)) {
          return { disallowed: true, finalUrl: res.finalUrl, httpStatus: res.httpStatus }
        }
      }
    }
    return { disallowed: false, errorInfo: null }
  } catch (err) {
    return { disallowed: false, errorInfo: classifyFetchError(err) }
  }
}

function isChallengePage(html) {
  if (!html) return false
  if (/cf-chl|cdn-cgi\/challenge-platform|_cf_chl_opt|challenge-running/i.test(html)) {
    return true
  }
  if (
    /<title[^>]*>\s*(?:just a moment|attention required|access denied|robot or human|verify you are human)/i.test(
      html,
    )
  ) {
    return true
  }
  if (
    /please verify you are (?:a )?human|checking your browser before accessing|enable javascript and cookies to continue|access to this page has been denied/i.test(
      html,
    )
  ) {
    return true
  }
  if (
    /class=["'][^"']*(?:g-recaptcha|h-captcha|cf-turnstile)[^"']*["']|id=["']challenge-form["']/i.test(
      html,
    )
  ) {
    return true
  }
  if (/\bcaptcha\b/i.test(html) && /\b(?:solve|verify|challenge|human|robot)\b/i.test(html)) {
    // Only treat as captcha challenge when paired with verification UI markers
    if (/<(?:form|div|iframe|script)[^>]*(?:captcha|challenge)/i.test(html)) {
      return true
    }
  }
  return false
}

function isPrivateOrLocalHost(hostname) {
  const h = hostname.toLowerCase()
  if (
    h === 'localhost' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.localhost')
  ) {
    return true
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4) {
    const a = Number(ipv4[1])
    const b = Number(ipv4[2])
    if (a === 10 || a === 127 || a === 0) return true
    if (a === 169 && b === 254) return true
    if (a === 192 && b === 168) return true
    if (a === 172 && b >= 16 && b <= 31) return true
  }
  return false
}

function normalizeQualifyingImage(rawUrl, baseUrl, requireImageExt) {
  if (!rawUrl || typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim().replace(/&amp;/g, '&')
  if (
    !trimmed ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('javascript:')
  ) {
    return null
  }

  let parsed
  try {
    parsed = new URL(trimmed, baseUrl)
  } catch {
    return null
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
  if (!parsed.hostname || !parsed.hostname.includes('.')) return null
  if (isPrivateOrLocalHost(parsed.hostname)) return null

  const pathname = parsed.pathname || ''
  if (requireImageExt) {
    if (!IMG_EXT_REGEX.test(pathname)) return null
  } else if (NON_IMAGE_EXT_REGEX.test(pathname)) {
    return null
  }

  const pathAndQuery = `${pathname}${parsed.search}`
  if (IGNORED_IMAGE_SUBSTRINGS.test(pathAndQuery)) return null

  return parsed.toString()
}

function decodeHtmlAttr(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

function getAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
  const m = tag.match(re)
  if (!m) return null
  return decodeHtmlAttr(m[1] ?? m[2] ?? m[3] ?? '')
}

function collectJsonLdImages(node, out) {
  if (!node) return
  if (typeof node === 'string') {
    out.push(node)
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) collectJsonLdImages(item, out)
    return
  }
  if (typeof node === 'object') {
    if ('image' in node) {
      collectJsonLdImages(node.image, out)
    }
    for (const [k, v] of Object.entries(node)) {
      if (k !== 'image' && v && typeof v === 'object') {
        if (typeof node.url === 'string' && (k === 'url' || k === 'contentUrl')) continue
        collectJsonLdImages(v, out)
      }
    }
    if (typeof node.url === 'string') out.push(node.url)
    if (typeof node.contentUrl === 'string') out.push(node.contentUrl)
  }
}

function collectJsonLdOnlyImageProp(node, out) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) collectJsonLdOnlyImageProp(item, out)
    return
  }
  if ('image' in node) {
    collectJsonLdImages(node.image, out)
  }
  for (const [k, v] of Object.entries(node)) {
    if (k !== 'image' && v && typeof v === 'object') {
      collectJsonLdOnlyImageProp(v, out)
    }
  }
}

function extractQualifyingImages(html, baseUrl) {
  const found = new Set()

  // 1. og:image & twitter:image meta tags
  const metaRegex = /<meta\b[^>]*>/gi
  let match
  while ((match = metaRegex.exec(html)) !== null) {
    const tag = match[0]
    const key = (getAttr(tag, 'property') || getAttr(tag, 'name') || '').trim().toLowerCase()
    if (
      key === 'og:image' ||
      key === 'og:image:url' ||
      key === 'og:image:secure_url' ||
      key === 'twitter:image' ||
      key === 'twitter:image:src'
    ) {
      const content = getAttr(tag, 'content')
      const normalized = normalizeQualifyingImage(content, baseUrl, false)
      if (normalized) found.add(normalized)
    }
  }

  // 2. JSON-LD image fields
  const jsonLdRegex = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  while ((match = jsonLdRegex.exec(html)) !== null) {
    const rawJson = match[1]?.trim()
    if (!rawJson) continue
    try {
      const parsed = JSON.parse(rawJson)
      const candidates = []
      collectJsonLdOnlyImageProp(parsed, candidates)
      for (const cand of candidates) {
        const normalized = normalizeQualifyingImage(cand, baseUrl, false)
        if (normalized) found.add(normalized)
      }
    } catch {
      // Ignore malformed JSON-LD
    }
  }

  // 3. <img src="..."> ending .jpg, .jpeg, .png, .webp, .avif
  const imgRegex = /<img\b[^>]*>/gi
  while ((match = imgRegex.exec(html)) !== null) {
    const src = getAttr(match[0], 'src')
    const normalized = normalizeQualifyingImage(src, baseUrl, true)
    if (normalized) found.add(normalized)
  }

  return found
}

async function auditDomain(domain, timeoutMs) {
  const start = Date.now()
  const checkedAt = new Date().toISOString()

  const makeRecord = ({
    status,
    httpStatus = null,
    imageCount = 0,
    sampleImage = null,
    finalUrl = null,
    error = null,
  }) => ({
    domain,
    status,
    httpStatus,
    imageCount,
    sampleImage,
    finalUrl,
    checkedAt,
    ms: Date.now() - start,
    error,
  })

  // Step a: robots.txt on https://<domain>/robots.txt
  const robots = await checkRobotsDisallowed(domain)
  if (robots.disallowed) {
    return makeRecord({
      status: 'ROBOTS_DISALLOWED',
      httpStatus: robots.httpStatus ?? 200,
      finalUrl: robots.finalUrl ?? `https://${domain}/robots.txt`,
      error: 'User-agent: * Disallow: /',
    })
  }

  // Step b: GET https://<domain>/ with fallback to https://www.<domain>/ on connection/DNS failure
  let pageRes = null
  let fetchErr = null

  try {
    pageRes = await fetchWithRedirects(`https://${domain}/`, {
      timeoutMs,
      maxRedirects: PAGE_MAX_REDIRECTS,
      maxBytes: PAGE_MAX_BYTES,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    })
  } catch (err) {
    fetchErr = classifyFetchError(err)
  }

  if (!pageRes && fetchErr && fetchErr.status !== 'TIMEOUT' && !domain.toLowerCase().startsWith('www.')) {
    // Also respect robots.txt on www. if apex couldn't be reached
    const wwwRobots = await checkRobotsDisallowed(`www.${domain}`)
    if (wwwRobots.disallowed) {
      return makeRecord({
        status: 'ROBOTS_DISALLOWED',
        httpStatus: wwwRobots.httpStatus ?? 200,
        finalUrl: wwwRobots.finalUrl ?? `https://www.${domain}/robots.txt`,
        error: 'User-agent: * Disallow: / (www)',
      })
    }
    try {
      pageRes = await fetchWithRedirects(`https://www.${domain}/`, {
        timeoutMs,
        maxRedirects: PAGE_MAX_REDIRECTS,
        maxBytes: PAGE_MAX_BYTES,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      })
      fetchErr = null
    } catch (err2) {
      fetchErr = classifyFetchError(err2)
    }
  }

  if (!pageRes) {
    return makeRecord({
      status: fetchErr?.status || 'CONN_ERROR',
      error: fetchErr?.error || 'Request failed',
    })
  }

  // Step c: Classify strictly
  const { httpStatus, finalUrl, contentType, body } = pageRes

  if (httpStatus === 429) {
    return makeRecord({
      status: 'RATE_LIMITED',
      httpStatus,
      finalUrl,
      error: 'HTTP 429 Too Many Requests',
    })
  }

  if (httpStatus === 401 || httpStatus === 403) {
    return makeRecord({
      status: 'BLOCKED',
      httpStatus,
      finalUrl,
      error: `HTTP ${httpStatus}`,
    })
  }

  const ctLower = contentType.toLowerCase()
  const looksHtml =
    ctLower.includes('text/html') ||
    ctLower.includes('application/xhtml+xml') ||
    (!ctLower && /^\s*(?:<!doctype\s+html|<html[\s>])/i.test(body))

  if (httpStatus >= 200 && httpStatus < 300) {
    if (!looksHtml) {
      return makeRecord({
        status: 'NOT_HTML',
        httpStatus,
        finalUrl,
        error: contentType ? `Content-Type: ${contentType}` : 'Non-HTML response',
      })
    }

    if (isChallengePage(body)) {
      return makeRecord({
        status: 'BLOCKED',
        httpStatus,
        finalUrl,
        error: 'Challenge or CAPTCHA gate detected',
      })
    }

    const images = extractQualifyingImages(body, finalUrl)
    if (images.size > 0) {
      const sampleImage = images.values().next().value ?? null
      return makeRecord({
        status: 'ACTIVE',
        httpStatus,
        imageCount: images.size,
        sampleImage,
        finalUrl,
      })
    }

    return makeRecord({
      status: 'NO_IMAGES',
      httpStatus,
      imageCount: 0,
      sampleImage: null,
      finalUrl,
    })
  }

  if (httpStatus === 503 && looksHtml && isChallengePage(body)) {
    return makeRecord({
      status: 'BLOCKED',
      httpStatus,
      finalUrl,
      error: 'HTTP 503 challenge gate detected',
    })
  }

  return makeRecord({
    status: `HTTP_${httpStatus}`,
    httpStatus,
    finalUrl,
    error: `HTTP ${httpStatus}`,
  })
}

function formatStatusSummary(counts) {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}:${v}`)
    .join(' ')
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  fs.mkdirSync(AUDIT_DIR, { recursive: true })

  const outFile = path.join(AUDIT_DIR, `shard-${opts.shard}.jsonl`)
  const shardDomains = loadShardDomains(opts.shard, opts.shards)
  const { doneSet, statusCounts } = loadExistingProgress(outFile)
  const pending = shardDomains.filter((d) => !doneSet.has(d))

  const total = shardDomains.length
  const resumed = doneSet.size

  if (resumed > 0) {
    console.log(
      `[shard ${opts.shard}] resumed=${resumed}/${total} pending=${pending.length} (${formatStatusSummary(statusCounts)})`,
    )
  } else {
    console.log(
      `[shard ${opts.shard}] starting total=${total} concurrency=${opts.concurrency} timeout=${opts.timeout}ms`,
    )
  }

  if (pending.length === 0) {
    console.log(`[shard ${opts.shard}] ${total}/${total} (${formatStatusSummary(statusCounts)}) | 0.0/s | ETA 0m`)
    return
  }

  let nextIdx = 0
  let processedThisRun = 0
  let doneTotal = resumed
  let consecutiveTimeouts = 0
  const runStart = Date.now()

  const logProgress = () => {
    const elapsedSec = Math.max(0.001, (Date.now() - runStart) / 1000)
    const rate = processedThisRun / elapsedSec
    const remaining = Math.max(0, total - doneTotal)
    const etaMin = rate > 0 ? Math.ceil(remaining / rate / 60) : 0
    console.log(
      `[shard ${opts.shard}] ${doneTotal}/${total} (${formatStatusSummary(statusCounts)}) | ${rate.toFixed(1)}/s | ETA ${etaMin}m`,
    )
  }

  async function worker() {
    while (true) {
      const idx = nextIdx++
      if (idx >= pending.length) return
      const domain = pending[idx]

      let record
      try {
        record = await auditDomain(domain, opts.timeout)
      } catch (err) {
        record = {
          domain,
          status: 'CONN_ERROR',
          httpStatus: null,
          imageCount: 0,
          sampleImage: null,
          finalUrl: null,
          checkedAt: new Date().toISOString(),
          ms: 0,
          error: err instanceof Error ? err.message : 'Unexpected worker error',
        }
      }

      fs.appendFileSync(outFile, `${JSON.stringify(record)}\n`, 'utf8')
      doneSet.add(domain)
      statusCounts[record.status] = (statusCounts[record.status] || 0) + 1
      processedThisRun++
      doneTotal++

      if (record.status === 'TIMEOUT') {
        consecutiveTimeouts++
        if (consecutiveTimeouts > 0 && consecutiveTimeouts % 200 === 0) {
          console.warn(`[shard ${opts.shard}] ${consecutiveTimeouts} consecutive TIMEOUTs — cooling down 8s`)
          await new Promise((r) => setTimeout(r, 8000))
        }
      } else {
        consecutiveTimeouts = 0
      }

      if (doneTotal % 500 === 0 || doneTotal === total) {
        logProgress()
      }
    }
  }

  const workerCount = Math.min(opts.concurrency, pending.length)
  await Promise.all(Array.from({ length: workerCount }, () => worker()))

  if (doneTotal % 500 !== 0 && doneTotal !== total) {
    logProgress()
  }
}

main().catch((err) => {
  console.error('[audit-100k-sources] Fatal error:', err)
  process.exit(1)
})
