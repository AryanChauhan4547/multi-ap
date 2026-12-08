# FANZA Integration Credential Registration Guide

## Overview

The FANZA adapter at `src/app/api/media/fanza/route.ts` is fully implemented and correct. It connects to the **DMM Affiliate API v3** (`https://api.dmm.com/affiliate/v3/ItemList`) to provide video catalog search functionality.

**Current status**: The API is reachable and responding — only credentials are needed to enable the feature.

---

## Required Credentials

Two environment variables must be set:

| Variable | Purpose |
|----------|---------|
| `FANZA_API_ID` | Your DMM API ID (issued upon affiliate program approval) |
| `FANZA_AFFILIATE_ID` | Your DMM Affiliate ID (issued upon affiliate program approval) |

These are defined in `.env.example` (lines 91-92):
```
# Optional FANZA catalog search for eligible admins
FANZA_API_ID=
FANZA_AFFILIATE_ID=
```

---

## Adapter Code Verification ✅

The implementation is complete and handles all required aspects:

### Endpoint ✅
- `GET /api/media/fanza?page=&q=` — queries the DMM Affiliate API

### Required Parameters ✅
```
api_id: <FANZA_API_ID>
affiliate_id: <FANZA_AFFILIATE_ID>
site: FANZA
service: digital
floor: videoa
keyword: <search term>
hits: 50
offset: <offset>
output: json
```

### Authentication ✅
- API ID + Affiliate ID passed as query parameters

### Response Parsing ✅
- Zod schema validates the catalog response structure
- Maps `result.status` and `result.items` with proper types

### Error Handling ✅
- **401/403**: "FANZA rejected the server credentials or API access"
- **429**: "FANZA is rate limiting requests. Try again later."
- **Timeout (8s)**: "FANZA did not respond before the 8-second timeout"
- Generic 502 fallback: "FANZA could not complete the search"

### Pagination ✅
- Offset-based: `offset = (page - 1) * 50 + 1`

### Metadata Normalization ✅
- `content_id` → `id`
- `title` → `title`
- `URL` / `affiliateURL` → normalized `url` (validates dmm.co.jp hosts)
- `imageURL.list` → `thumbnail` (validates `pics.dmm.co.jp` host)
- `sampleMovieURL` → `preview` (extracts sample movie preview URLs)

### Preview Handling ✅
- Extracts `sampleMovieURL` values and validates they are DMM player URLs

---

## Registration Process

### Step 1: Apply for the DMM Affiliate Program

1. Visit the official registration page:
   **https://affiliate.dmm.com/**

2. Click **"新規登録"** (Register) or **"Sign Up"**

3. Complete the registration form with:
   - Basic account information
   - Website or platform where you'll promote DMM content
   - Preferred payment method for affiliate earnings

### Step 2: Wait for Approval

1. DMM reviews applications (typically 1–3 business days)
2. **Important**: You must be approved for **adult content (FANZA floor)** to access the `FANZA` site parameter
3. You'll receive approval notification via email

### Step 3: Obtain Your Credentials

Once approved, log into the affiliate dashboard to retrieve:

- **API ID** (`FANZA_API_ID`) — your unique API identifier
- **Affiliate ID** (`FANZA_AFFILIATE_ID`) — your unique affiliate identifier

These are typically found in:
- Dashboard → API Settings
- My Account → API Keys
- Or displayed immediately after approval

### Step 4: Add Credentials to Your Environment

Add the values to your `.env.local` file (never commit `.env.local` to version control):

```bash
# In multi ap/.env.local
FANZA_API_ID=your_api_id_here
FANZA_AFFILIATE_ID=your_affiliate_id_here
```

**Note**: If using a hosted deployment (Vercel, etc.), add these as environment variables in the platform's dashboard.

### Step 5: Restart the Development Server

After adding the credentials, restart your server for the changes to take effect:

```bash
# Development
npm run dev

# Or restart production
npm run start-production
```

---

## Verification

Once credentials are set, verify the integration works:

```bash
# Test the endpoint directly
curl "http://localhost:3000/api/media/fanza?q=studio&page=1"

# Expected: JSON array of video results
# Without credentials: 503 "FANZA search requires server-side API and affiliate IDs."
```

---

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `403` error | Credentials incorrect or not approved for FANZA floor | Re-verify API ID + Affiliate ID are correct and you have adult content approval |
| `429` rate limit | Too many requests in 60-second window | Wait ~60 seconds, or increase rate limit in code (admin only) |
| Empty results | No videos match the keyword | Try different search terms; verify `floor=videoa` is appropriate |
| Thumbnails not loading | URL validation issue | Check that image URLs use `https://pics.dmm.co.jp` |

---

## API Reference (from implementation)

**Base URL**: `https://api.dmm.com/affiliate/v3/ItemList`

**Query Parameters**:
| Param | Value | Description |
|-------|-------|-------------|
| `api_id` | `<FANZA_API_ID>` | Your API identifier |
| `affiliate_id` | `<FANZA_AFFILIATE_ID>` | Your affiliate identifier |
| `site` | `FANZA` | Fixed — FANZA content domain |
| `service` | `digital` | Fixed — digital video service |
| `floor` | `videoa` | Fixed — video category |
| `keyword` | search term | User-provided search query |
| `hits` | `50` | Number of results per page |
| `offset` | `(page-1)*50+1` | Pagination offset |
| `output` | `json` | Response format |

**Success Response** (200):
```json
{
  "result": {
    "status": 200,
    "items": [
      {
        "content_id": "string",
        "title": "string",
        "URL": "string|null",
        "affiliateURL": "string|null",
        "imageURL": { "list": "string|null" },
        "sampleMovieURL": {
          "size_720_480": "string|null",
          "size_644_414": "string|null",
          "size_560_360": "string|null",
          "size_476_306": "string|null"
        }|null
      }
    ]
  }
}
```

---

## Code Ownership

- **Adapter file**: `src/app/api/media/fanza/route.ts`
- **Environment config**: `.env.example` (lines 91-92)
- **Last analyzed**: 2026-11-28
- **Integration status**: ✅ Code complete, ⏳ Credentials needed

---