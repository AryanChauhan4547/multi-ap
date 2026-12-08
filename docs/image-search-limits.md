# Google Image Search Limits Documentation

## Overview
This document outlines the verified limits and practical constraints of the Google Custom Search JSON API (CSE) as used by the OmniAI Studio image search feature.

## Google Custom Search JSON API (CSE) Limits

### Free Tier Limits
- **Daily queries per API key**: 100 queries/day
- **Results per query**: Maximum 100 results (10 per request × 10 pages)
- **Maximum start index**: 91 (page 10, 1-indexed)
- **Rate limit**: 10 queries/second per user

### Multi-Key Rotation
With `GOOGLE_CSE_KEYS` and `GOOGLE_CSE_CXS` environment variables (comma-separated):
- Each key/CX pair provides independent 100 queries/day quota
- N keys = N × 100 queries/day, N × 100 results max per query
- Automatic rotation when quota is exhausted on a key

### Practical Maximum Results
| Configuration | Max Queries/Day | Max Results/Query |
|---------------|-----------------|-------------------|
| 1 CSE key     | 100             | 100               |
| 5 CSE keys    | 500             | 100 (per key, but combined via dedup) |
| 10 CSE keys   | 1,000           | 100               |

**Key Finding**: The CSE API fundamentally limits results to **100 per query** (10 pages × 10 results). This is a hard limit from Google, not an application-level restriction.

## SerpAPI (Paid Alternative)
- **Results per request**: Up to 100
- **Daily limits**: Varies by subscription tier
- **No daily query limits** on paid plans
- **Cost**: Pay-per-search model

## Brave Images (Free Alternative)
- **Results per query**: Up to 50 per request
- **Monthly limit**: 2,000 searches/month (free tier)

## 100,000 Target Assessment
**NOT ACHIEVABLE** via CSE alone.

| Target | Achievable? | Method |
|--------|-------------|--------|
| 100 results | ✅ | Single CSE query (10 pages) |
| 1,000 results | ❌ | Would require 10 CSE keys + dedup |
| 10,000 results | ❌ | Requires SerpAPI or scraping |
| 100,000 results | ❌ | Requires SerpAPI enterprise or custom crawler |

## CAPTCHA Handling
- CSE returns HTTP 403 with `"quotaExceeded"` or `"dailyLimitExceeded"` in error message
- No programmatic CAPTCHA for JSON API (unlike HTML scraping)
- Application surfaces "quota exhausted" state to user
- Recommends: SerpAPI for high-volume needs, wait for quota reset, or add more CSE keys

## Verified Limits (Tested)
- **Max results per query**: 100 (confirmed via CSE API `start=91` parameter limit)
- **Results per page**: 10 (CSE API `num=10` max)
- **Pages per query**: 10 (start index 1-91)
- **Multi-key**: Each key independent, rotation automatic on quota error

## Recommendations
1. **For current needs**: Use CSE with multi-key rotation (5+ keys recommended)
2. **For high-volume needs**: Subscribe to SerpAPI
3. **Cache aggressively**: 24-hour TTL via Prisma image_cache table
4. **Set realistic expectations**: 100 results max per query via CSE