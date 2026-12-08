# Worldwide adult-video provider API and embedding audit

**Date:** 2026-11-29  
**Scope:** 100 unique provider/service candidates across North America, Europe, Japan, South Korea and other markets. Six duplicate spellings/API aliases were removed from the 106 candidate mentions. No explicit media was opened. “Unknown” means the first-party material located did not establish the specific integration right; it is not a finding that a private partner API does not exist.

## Decision standard

A provider is eligible for an Omni integration only when first-party documentation or written authorization establishes (1) catalog search and credentials, (2) authorized third-party player embedding for the intended Omni product context, (3) the applicable commercial, age and regional conditions, and (4) a testable playback path. Search APIs, affiliate links, and player URLs are separate permissions. No scraping, undocumented endpoints, or circumvention is accepted.

## Results

| Measure | Count | Meaning |
| --- | ---: | --- |
| Unique providers/services researched | 100 | Candidate entries below after removing duplicate spellings and duplicate provider/API aliases. |
| Confirmed eligible for a new API/playback integration | 0 | No new candidate cleared all documented search, embedding and permission requirements. |
| Conditional existing/documented paths | 5 | AdultEmbed, DUGA, FANZA/DMM, FC2 Video (adult catalog), and Naughty America via Adultnext affiliate materials; the scope or credentials remain material conditions. AdultEmbed is already present and was not reimplemented. |
| Rejected for the intended Omni use | 3 | Eporner iframe embedding (its terms limit this to personal, non-commercial sites); OnlyFans and Fansly (the reviewed terms do not authorize the proposed third-party commercial embedding absent written permission). |
| Unknown for API/playback authorization | 92 | No first-party documentation located that establishes the required API and playback integration. This is not proof of prohibition. The 21 link-only websites below are a subset of these candidates, not additional candidates. |
| Newly integrated API/playback providers | 0 | No provider passed the API/playback eligibility gate. |
| Verified external link-only websites added | 21 | HTTPS homepages returned provider-branded pages during live verification; no content is fetched or embedded by OmniAI. |
| Verified search deep links | 6 | Query fields and GET paths were read from the provider homepage search forms. |

## Provider-by-provider disposition

**Conditional (5)**

| Provider | First-party evidence and requirements | Remaining condition |
| --- | --- | --- |
| AdultEmbed | [API docs](https://adultembed.com/api/docs/) specify open search without a key, filters/pagination, thumbnails, and iframe/signed embed support. | Existing integration. The docs explain integration mechanics, but do not clearly settle all commercial product-model and worldwide territory conditions. No new work was done on this provider. |
| DUGA | [Web API](https://duga.jp/aff/api.html) supports keyword search and filters; requires an application ID under its affiliate program, a visible credit, and limits each app ID to 60 requests/minute. | No credentials are configured. The API docs cover catalog data, not a blanket right to embed playable streams. |
| FANZA / DMM | [DMM API](https://affiliate.dmm.com/api/) and [FANZA help](https://support.fanza.jp/affiliate/article/48053) point to affiliate registration and API credentials. | Credentials absent. DMM API endpoint redirected to a regional unavailability page during this check. Product metadata/affiliate links do not grant stream embedding. |
| FC2 Adult / FC2 Video | [External player manual](https://help.fc2.com/video/manual/group10/155?nc=1) documents embedding a supplied player code on external sites; [content settings](https://help.fc2.com/video/manual/group10/1070?nc=1) let uploaders control external use. | The uploader must permit external use; the audit did not establish the adult-only search API plus a suitable catalog/search integration and region permissions. No adapter added. |
| Naughty America through Adultnext | [Adultnext terms](https://adultnext.com/terms) permit embedding videos supplied through its affiliate API/RSS in the affiliate-program scope. | This does not establish that the Naughty America property, Omni’s exact commercial deployment, credentials, and all audiences are covered. Obtain program authorization and test credentials first. |

**Rejected for the requested in-app playback use (3)**

| Provider | Reason |
| --- | --- |
| Eporner | Its [official API](https://www.eporner.com/api/v2/) is documented, keyless, and supports search, thumbnails and paging. However, [terms §7](https://www.eporner.com/terms/) limit the embeddable player to a personal, non-commercial website and require a prominent backlink. Omni’s authorization for that use is not established, so the iframe has been removed. Search metadata/link-out remains available pending confirmation of API reuse scope. |
| OnlyFans | Reviewed [terms](https://onlyfans.com/terms) do not authorize commercial reuse/framing of creator material for this proposed integration absent express permission. |
| Fansly | [Terms](https://fansly.com/tos) restrict use and prohibit unauthorized copying/exploitation and framing/mirroring; no applicable integration grant was located. |

**Unknown (92)**

For each name below, first-party documentation located in this sweep did not establish all required search/authentication, third-party embed, commercial and territory permissions. The next acceptable evidence is a provider-controlled API/affiliate agreement or written permission for the exact use. Unknown is not a categorical rejection.

| # | Candidate | Specific finding / unresolved requirement |
| ---: | --- | --- |
| 1 | Pornhub | No first-party public search API and embed/commercial grant established. |
| 2 | XVideos | No first-party public search API and embed/commercial grant established. |
| 3 | xHamster | Creator documentation does not establish catalog API or third-party embedding permission. |
| 4 | RedTube | No first-party public search API and embed/commercial grant established. |
| 5 | YouPorn | No first-party public search API and embed/commercial grant established. |
| 6 | Tube8 | No first-party public search API and embed/commercial grant established. |
| 7 | SpankBang | No first-party public search API and embed/commercial grant established. |
| 8 | TNAFlix | No first-party public search API and embed/commercial grant established. |
| 9 | XNXX | No first-party public search API and embed/commercial grant established. |
| 10 | KeezMovies | No first-party public search API and embed/commercial grant established. |
| 11 | DrTuber | No first-party public search API and embed/commercial grant established. |
| 12 | PornOne | No first-party public search API and embed/commercial grant established. |
| 13 | Beeg | No first-party public search API and embed/commercial grant established. |
| 14 | Motherless | No first-party public search API and embed/commercial grant established. |
| 15 | ThisVid | No first-party public search API and embed/commercial grant established. |
| 16 | VeePorn | No first-party public search API and embed/commercial grant established. |
| 17 | PornTrex | No first-party public search API and embed/commercial grant established. |
| 18 | PornDoe | No first-party public search API and embed/commercial grant established. |
| 19 | HClips | No first-party public search API and embed/commercial grant established. |
| 20 | PornHD | No first-party public search API and embed/commercial grant established. |
| 21 | HQPorner | No first-party public search API and embed/commercial grant established. |
| 22 | Porn00 | No first-party public search API and embed/commercial grant established. |
| 23 | PornHits | No first-party public search API and embed/commercial grant established. |
| 24 | PornMaki | No first-party public search API and embed/commercial grant established. |
| 25 | PornMD | Search aggregation alone would not grant source-video reuse; no first-party embed grant established. |
| 26 | ThePornDude | No first-party public search API and embed/commercial grant established. |
| 27 | Nuvid | No first-party public search API and embed/commercial grant established. |
| 28 | Porn.com | No first-party public search API and embed/commercial grant established. |
| 29 | ChiggyWiggy | No official API/search or embed grant established; prior HTML scraping is disabled. |
| 30 | ManyVids | Affiliate/creator materials located did not establish public search API and authorized playable embedding for Omni. |
| 31 | Clips4Sale | No first-party search API and third-party player/commercial scope established. |
| 32 | XVideos Red | No first-party search API and third-party player/commercial scope established. |
| 33 | xHamster Premium | No first-party search API and third-party player/commercial scope established. |
| 34 | Brazzers | No first-party search API and third-party player/commercial scope established. |
| 35 | Reality Kings | No first-party search API and third-party player/commercial scope established. |
| 36 | Vixen | No first-party search API and third-party player/commercial scope established. |
| 37 | Blacked | No first-party search API and third-party player/commercial scope established. |
| 38 | Tushy | No first-party search API and third-party player/commercial scope established. |
| 39 | Deeper | Subscription/territorial terms do not establish a catalog API or external player grant. |
| 40 | Digital Playground | No first-party search API and third-party player/commercial scope established. |
| 41 | Evil Angel | No first-party search API and third-party player/commercial scope established. |
| 42 | Elegant Angel | No first-party search API and third-party player/commercial scope established. |
| 43 | Wicked Pictures | No first-party search API and third-party player/commercial scope established. |
| 44 | Kink.com | No first-party search API and third-party player/commercial scope established. |
| 45 | Bellesa | No first-party search API and third-party player/commercial scope established. |
| 46 | Erika Lust | Affiliate materials alone do not establish API access or permission to embed playable video. |
| 47 | Lust Cinema | Adult-only access conditions found; no API/player integration grant established. |
| 48 | Adult Time | Terms include territory and media-use restrictions; no catalog API/player grant established. |
| 49 | Girlsway | No first-party search API and third-party player/commercial scope established. |
| 50 | Pure Taboo | No first-party search API and third-party player/commercial scope established. |
| 51 | Passion-HD | No first-party search API and third-party player/commercial scope established. |
| 52 | TeamSkeet | No first-party search API and third-party player/commercial scope established. |
| 53 | BangBros | No first-party search API and third-party player/commercial scope established. |
| 54 | Mofos | No first-party search API and third-party player/commercial scope established. |
| 55 | Reality Dudes | No first-party search API and third-party player/commercial scope established. |
| 56 | Twistys | No first-party search API and third-party player/commercial scope established. |
| 57 | 21Naturals | No first-party search API and third-party player/commercial scope established. |
| 58 | LegalPorno | No first-party search API and third-party player/commercial scope established. |
| 59 | FakeHub | No first-party search API and third-party player/commercial scope established. |
| 60 | ModelHub | No first-party search API and third-party player/commercial scope established. |
| 61 | R18.com | No first-party search API and third-party player/commercial scope established. |
| 62 | SOD Prime | No first-party search API and third-party player/commercial scope established. |
| 63 | MGS Theater | No first-party search API and third-party player/commercial scope established. |
| 64 | XCITY | No first-party search API and third-party player/commercial scope established. |
| 65 | Tokyo-Hot | Affiliate listing does not establish search API or playable embedding rights. |
| 66 | Caribbeancom | No first-party search API and third-party player/commercial scope established. |
| 67 | 1Pondo | No first-party search API and third-party player/commercial scope established. |
| 68 | HEYZO | No first-party search API and third-party player/commercial scope established. |
| 69 | Getchu | No first-party adult-video search API or player grant established. |
| 70 | JAVLibrary | No first-party API/search or player authorization established. |
| 71 | JavBus | No first-party API/search or player authorization established. |
| 72 | JavDB | No first-party API/search or player authorization established. |
| 73 | MissAV | No first-party API/search or player authorization established. |
| 74 | Tktube | No first-party API/search or player authorization established. |
| 75 | Jav.guru | No first-party API/search or player authorization established. |
| 76 | Javmost | No first-party API/search or player authorization established. |
| 77 | JavHD | No first-party API/search or player authorization established. |
| 78 | Javfree | No first-party API/search or player authorization established. |
| 79 | Javcl | No first-party API/search or player authorization established. |
| 80 | 7mmtv | No first-party API/search or player authorization established. |
| 81 | AVgle | No first-party official API and embed grant established. |
| 82 | JavFinder | No first-party API/search or player authorization established. |
| 83 | Jav.land | No first-party API/search or player authorization established. |
| 84 | Javhoo | No first-party API/search or player authorization established. |
| 85 | Javxxx | No first-party API/search or player authorization established. |
| 86 | JavTrail | No first-party API/search or player authorization established. |
| 87 | Javgg | No first-party API/search or player authorization established. |
| 88 | S-Cute | Official page reports its former video service ended 2024-09-19; no current API/embed authorization established. |
| 89 | H4610 | No first-party API/search or player authorization established. |
| 90 | Prestige | No first-party API/search or player authorization established. |
| 91 | Attackers | No first-party API/search or player authorization established. |
| 92 | Moodyz | No first-party API/search or player authorization established. |

## Implementation and verification in OmniAI Studio

- **New API or playback integrations:** 0. No candidate cleared the existing eligibility gate for provider search APIs or embedded playback.
- **New link-only websites:** 21; 6 have verified search deep links and the other 15 open their verified official homepage. See the [provider registry](video-provider-registry.md) for the names and URL evidence.
- **Link-only candidate disposition:** 21 of the 92 API/playback-unknown candidates were suitable for an ordinary external HTTPS directory link after an official provider homepage was verified. The other 71 were not added because a verified official homepage and straight-focused public destination were not both established in this audit. The provider-by-provider table above records each API/playback evidence gap; this link-only decision does not classify those providers as legally prohibited.
- **Existing providers:** AdultEmbed remains unchanged. Eporner's official keyless search and link-out remain, but its embed was removed because Omni's commercial/personal-site eligibility is not demonstrated. ChiggyWiggy's undocumented HTML scraper and embed are disabled. FANZA and DUGA remain credential-gated and expose no fabricated access path.
- **Search/playback checks:** No new provider was integrated, so there were no new-provider searches or playbacks to claim. FANZA and DUGA credentials were not present in the runtime; the DMM endpoint was region-blocked. DUGA's official API also requires affiliate registration, credit display and request-rate compliance.
- **Playback count:** 0 videos verified playing in this execution. Historical AdultEmbed evidence is separated in the registry and is not counted here.
- **External-link semantics:** Link-only cards are presented only behind the existing adult-access and age-confirmation gate. Search links navigate to the provider with the encoded query; OmniAI does not claim it searched those providers and renders no external results or thumbnails.
- **Required next evidence:** DUGA app/agent credentials, FANZA API/affiliate credentials with permitted-region access, written commercial embed scope for conditional properties, and a first-party authorization for any ChiggyWiggy integration.

## Research coverage and limits

Regional coverage was considered for US/EU studio and creator services, Japanese catalog/affiliate services, and international tube sites. The exact official documentation discovered is linked above. For “unknown” candidates, targeted first-party documentation checks did not produce verifiable search/authentication plus embed/commercial permission; no third-party wrapper or scraped page was treated as proof. This is a documented negative search result, not proof that no private partner program exists. The audit therefore stops new integrations at the evidence gate instead of guessing or bypassing access controls.
