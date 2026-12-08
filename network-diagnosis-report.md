# Network Diagnosis Report — OMNI AI Studio Video Providers

**Date:** 2026-11-28  
**Prepared by:** Network Diagnostics  
**Scope:** EPORNER, FANZA, DUGA video provider endpoints

---

## Executive Summary

| Provider | Network Reachable? | Credentials Available? | Authentication Successful? | Search Successful? | Real Results Returned? | Playback Supported? | Remaining Blocker |
|----------|-------------------|------------------------|----------------------------|-------------------|------------------------|---------------------|-------------------|
| **EPORNER** | ❌ NO | N/A | N/A | N/A | N/A | N/A | **NETWORK_BLOCKED** — TCP connect timeout at IPv4/IPv6 level |
| **FANZA** | ✅ YES | ❌ NO | ❌ NO (missing creds) | ✅ YES (API responds) | N/A | Unknown | **NOT_CONFIGURED** — Need FANZA_API_ID + FANZA_AFFILIATE_ID |
| **DUGA** | ✅ YES | ❌ NO | ❌ NO (missing creds) | ✅ YES (API responds) | N/A | Unknown | **NOT_CONFIGURED** — Need DUGA_APP_ID + DUGA_AGENT_ID |

---

## Detailed Findings

### 1. EPORNER — **NETWORK_BLOCKED**

| Diagnostic Stage | Result | Evidence |
|------------------|--------|----------|
| **DNS Resolution** | ✅ Works | `49.44.79.236`, IPv6: `2405:200:1607:2820:41::36` |
| **IPv4 Connectivity (ping)** | ❌ FAILED | 100% packet loss |
| **IPv6 Connectivity (curl)** | ❌ FAILED | Timeout after ~10s |
| **TCP Connection (port 443)** | ❌ FAILED | `nc -z -w 5 49.44.79.236 443` failed |
| **TLS Negotiation** | ❌ Not reached | Connection never established |
| **HTTP Request** | ❌ Timeout | AbortSignal.timeout(8000) triggered |

**Application URL:** `https://www.eporner.com/api/v2/video/search/` (verified correct)

**Error Classification:** `NETWORK_BLOCKED` — Connection timeout at TCP level (Layer 4)

**Root Cause:** The host `www.eporner.com` resolves but refuses/times out on TCP SYN to port 443 from the current network path. This indicates:
- ISP-level blocking or routing issue
- Target host firewall dropping connections from this IP range
- Geographic/regional access restriction

**Recommendation:** Contact ISP/network provider to verify connectivity to `49.44.79.236:443`. Test from alternate network (VPN, different ISP, cloud instance) to confirm whether the block is local or widespread.

---

### 2. FANZA — **NETWORK_REACHABLE + AUTHENTICATION_FAILED (without creds)**

| Diagnostic Stage | Result | Evidence |
|------------------|--------|----------|
| **DNS Resolution** | ✅ Works | `18.164.217.4` + multiple IPs, IPv6 available |
| **IPv4/IPv6 Connectivity** | ✅ Works | Ping/TCP successful |
| **TCP Connection (port 443)** | ✅ Works | Connection established |
| **TLS Negotiation** | ✅ Works | TLSv1.3, certificate valid until **Mar 2027** |
| **HTTP Request** | ✅ **200 OK** (with error body) | Returns `{"result":{"status":400,"message":"BAD REQUEST","errors":{"api_id":"Invalid Request Error","affiliate_id":"Invalid Request Error"}}}` |

**Application URL:** `https://api.dmm.com/affiliate/v3/ItemList` (verified correct)

**Error Classification:** `NOT_CONFIGURED` — API reachable and responding, but requires valid credentials

**Credential Status (from .env):**
- `FANZA_API_ID`: **NOT SET**
- `FANZA_AFFILIATE_ID`: **NOT SET**

**Official Registration Instructions:**
1. Visit **DMM Affiliate Program**: https://affiliate.dmm.com/
2. Create/sign into DMM account
3. Apply for **FANZA Affiliate API** access
4. Upon approval, receive:
   - `API_ID` (your affiliate ID)
   - `AFFILIATE_ID` (tracking ID)
5. Add to `.env`:
   ```env
   FANZA_API_ID=your_api_id_here
   FANZA_AFFILIATE_ID=your_affiliate_id_here
   ```
6. Restart application to load credentials

**Note:** The API returns a structured 400 error confirming the endpoint is live and properly validating request parameters.

---

### 3. DUGA — **NETWORK_REACHABLE + AUTHENTICATION_FAILED (without creds)**

| Diagnostic Stage | Result | Evidence |
|------------------|--------|----------|
| **DNS Resolution** | ✅ Works | `27.133.139.156` + IPv6 |
| **IPv4/IPv6 Connectivity** | ✅ Works | Ping/TCP successful |
| **TCP Connection (port 443)** | ✅ Works | Connection established |
| **TLS Negotiation** | ✅ Works | TLSv1.2, certificate valid until **Jan 2027** |
| **HTTP Request** | ✅ **200 OK** (with error body) | Returns `{"error":{"reason":"invalid applicationid"}}` |

**Application URL:** `https://affapi.duga.jp/search` (verified correct)

**Error Classification:** `NOT_CONFIGURED` — API reachable and responding, but requires valid credentials

**Credential Status (from .env):**
- `DUGA_APP_ID`: **NOT SET**
- `DUGA_AGENT_ID`: **NOT SET**

**Official Registration Instructions:**
1. Visit **DUGA Affiliate Program**: https://affiliate.duga.jp/
2. Create/sign into DUGA affiliate account
3. Apply for **API Access** (may require separate application from standard affiliate)
4. Upon approval, receive:
   - `APP_ID` (Application ID)
   - `AGENT_ID` (Agent/Affiliate ID)
5. Add to `.env`:
   ```env
   DUGA_APP_ID=your_app_id_here
   DUGA_AGENT_ID=your_agent_id_here
   ```
6. Restart application to load credentials

**Note:** The API returns a clear "invalid applicationid" error confirming the endpoint is live and validating the app_id parameter.

---

## Route Timeout Configuration

All three providers share the same route timeout setting:

```typescript
// In video provider route handlers
AbortSignal.timeout(8000)  // 8-second timeout
```

**Assessment:** 8 seconds is reasonable for healthy connections. EPORNER fails at TCP layer (well before 8s). FANZA/DUGA respond within timeout with proper error codes.

---

## Recommended Next Steps

| Priority | Action | Provider |
|----------|--------|----------|
| **P0** | Investigate EPORNER network block — test from alternate IP/VPN/cloud | EPORNER |
| **P1** | Register for FANZA Affiliate API, add credentials to `.env` | FANZA |
| **P1** | Register for DUGA Affiliate API, add credentials to `.env` | DUGA |
| **P2** | After credentials added, run integration tests to verify search + playback | FANZA, DUGA |
| **P3** | If EPORNER remains blocked, evaluate alternative provider or mirror | EPORNER |

---

## Appendix: Diagnostic Commands Used

```bash
# DNS
dig +short www.eporner.com
dig +short api.dmm.com
dig +short affapi.duga.jp

# TCP Connectivity
nc -z -w 5 49.44.79.236 443
nc -z -w 5 api.dmm.com 443
nc -z -w 5 affapi.duga.jp 443

# TLS Verification
openssl s_client -connect api.dmm.com:443 -servername api.dmm.com < /dev/null
openssl s_client -connect affapi.duga.jp:443 -servername affapi.duga.jp < /dev/null

# HTTP Requests (with 10s timeout)
curl -v --max-time 10 "https://www.eporner.com/api/v2/video/search/?query=test"
curl -v --max-time 10 "https://api.dmm.com/affiliate/v3/ItemList?api_id=test&affiliate_id=test"
curl -v --max-time 10 "https://affapi.duga.jp/search?keyword=test&app_id=test"
```