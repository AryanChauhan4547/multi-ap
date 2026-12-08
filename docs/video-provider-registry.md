# Adult video provider registry

Audit date: 2026-11-29. “Working” requires actual API search and in-app playback with advancing media time. A documented iframe or HTTP 200 alone is not playback verification. Search/data rights and playable-media embedding rights are tracked separately.

| Provider | Official search/API | Credentials | Embed scope | Omni status | Playback evidence |
| --- | --- | --- | --- | --- | --- |
| AdultEmbed | [API docs](https://adultembed.com/api/docs/) document keyless search, filters, pagination and official player URLs. | No key for content endpoints; optional key for account features. | Official iframe documented. | Removed from OmniAI Studio. | Historical tests verified five isolated samples; one sample advanced in Omni. That does not establish five working Omni videos. No new verification claimed in this pass. |
| Eporner | [Official API v2](https://www.eporner.com/api/v2/) documents keyless search, thumbnails, sorting and pagination. | No API key. | [Terms §7](https://www.eporner.com/terms/) restrict its embed player to a personal, non-commercial site and require a prominent backlink. That condition is not established for OmniAI Studio. | Search metadata and provider link-out retained; iframe playback removed. | Historical API response was observed; prior playback timed out. Current playback deliberately unavailable in Omni. |
| ChiggyWiggy | No official search/API documentation or third-party integration grant found in this review. | Unknown. | No official embed authorization established. | Disabled; the prior HTML scraper was removed. | None. |
| FANZA / DMM | [DMM Web Service](https://affiliate.dmm.com/api/) and [FANZA registration help](https://support.fanza.jp/affiliate/article/48053) describe an affiliate API. | API ID and affiliate ID required; API endpoint was region-blocked from this research environment. | Catalog/affiliate API does not itself document a right to embed stream playback. | Removed from OmniAI Studio. | No credentials in environment; search and playback unverified. |
| DUGA | [DUGA Web API](https://duga.jp/aff/api.html) documents keyword search and filters for works. | Affiliate registration and app/agent IDs required; rate limit 60 calls/minute per app ID. | API metadata requires prescribed credit on sites/apps; the API page does not grant blanket playable-video embedding. | Removed from OmniAI Studio. | No credentials in environment; search and playback unverified. |

The worldwide candidate audit and evidence boundary are recorded in [video-provider-worldwide-audit-2026-11-29.md](video-provider-worldwide-audit-2026-11-29.md). No new provider met the full requirement for public/approved search plus documented playable embedding and commercial/territorial permission in this audit.

## External link-only directory

Added 2026-11-29. These providers are shown under **Explore External Video Websites** only after the existing adult access and age-confirmation gate. OmniAI does not query these sites, copy their results, or embed/play their media. Their verified HTTPS homepages and the live homepage search forms checked for this directory are listed in `src/lib/media-providers/external-video-providers.ts`.

| Link-only provider | Search deep link | Verification |
| --- | --- | --- |
| Pornhub | No verified query field; homepage only | HTTPS homepage returned provider-branded content; regional redirect observed. |
| XVideos | Yes | Homepage GET form: `/` with `k`. |
| RedTube | No verified stable deep-search URL | HTTPS homepage returned provider-branded content and showed a provider-controlled age-law restriction for one US state. |
| YouPorn | Yes | Homepage GET form: `/search/` with `query`. |
| Tube8 | Yes | Localized homepage GET form: `/searches.html` with `q`; `.com` redirected to `.es` during verification. |
| TNAFlix | Yes | Homepage GET form: `/search` with `what`. |
| XNXX | Yes | Homepage GET form: `/` with `k`. |
| DrTuber | Yes | Homepage GET form: `/search` with `search_query` and `search_type=videos`; `.com` redirected to provider-branded `.desi`. |
| Beeg | No verified query field; homepage only | HTTPS homepage returned a Beeg-branded page. |
| Porn.com | No verified stable deep-search URL | HTTPS homepage returned provider-branded content; search form uses dynamic attributes, so no URL was inferred. |
| Brazzers | No verified query field; homepage only | HTTPS homepage returned Brazzers-branded content. |
| Reality Kings | No verified query field; homepage only | HTTPS homepage returned Reality Kings-branded content. |
| Digital Playground | No verified query field; homepage only | HTTPS homepage returned Digital Playground-branded content. |
| Evil Angel | No verified query field; homepage only | HTTPS homepage returned Evil Angel-branded content. |
| Wicked Pictures | No verified query field; homepage only | `wickedpictures.com` redirected to a Wicked-branded HTTPS homepage. |
| Adult Time | No verified query field; homepage only | HTTPS homepage returned Adult Time-branded content. |
| Pure Taboo | No verified query field; homepage only | HTTPS homepage returned Pure Taboo-branded content. |
| TeamSkeet | No verified query field; homepage only | HTTPS homepage returned TeamSkeet-branded content. |
| BangBros | No verified query field; homepage only | HTTPS homepage returned BangBros-branded content. |
| Mofos | No verified query field; homepage only | HTTPS homepage returned Mofos-branded content. |
| 21Naturals | No verified query field; homepage only | HTTPS homepage returned 21Naturals-branded content. |

For all listed records, **Integration type** is `link_only`; no provider media, metadata, or search results are shown, so no content attribution is needed. Official terms pages linked from the provider sites were reviewed where available; those reviewed did not prohibit ordinary homepage linking. TeamSkeet's terms expressly permit linking to its homepage. DrTuber's terms require a backlink when its embeddable player is used; OmniAI does not use that player. Terms were not discoverable from the homepage for every provider, so this is not a blanket legal opinion or partner authorization. The directory uses only ordinary HTTPS navigation. Regional, age, and subscription controls remain on each provider site. Status means a homepage was reachable in the research environment, not that every country or user can access it.

The 71 remaining `unknown` candidates from the 100-provider audit were not added: the audit does not establish a verified official homepage plus a straight-focused public destination for them. This also excludes sites that returned a bot/access challenge, failed to load, redirected to another brand, or presented a mixed/unclear category. The other eight candidates remain governed by the existing API/permission findings in the audit; no existing API or playback adapter was changed by this directory.
