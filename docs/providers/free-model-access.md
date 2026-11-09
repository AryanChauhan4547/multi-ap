# Free model access checked on 2026-11-09

The user's FreeLLMAPI screenshot shows routing preferences, catalog quotas and intelligence ranks. Enabled switches, a 1M-context badge or a displayed monthly allowance are not evidence of usable credentials, remaining quota, successful generation or measured intelligence percentages. The repository's scoring code combines configured capability tiers and catalog ranks; it is not our own head-to-head benchmark.

## Dots3 Note Preview via Kilo

The public Kilo catalog currently lists `dots-studio/dots-3-note-preview:free` with a 512,000-token context and zero input/output token prices. A direct anonymous request to Kilo's Chat Completions endpoint returned HTTP 200, visible `OK`, a completed finish reason and provider-reported cost 0. The test sent only a generic verification prompt and no credentials, private documents or user conversation history. It proves one small real generation, not the entire advertised context or a permanent availability guarantee.

[Kilo's authentication documentation](https://kilo.ai/docs/gateway/authentication) permits anonymous access to eligible free models. [Its usage documentation](https://kilo.ai/docs/gateway/usage-and-billing) states **200 free requests per hour per IP**, shared across free models, with zero token billing for `:free` routes. Upstream capacity and model availability can impose further limits. Do not multiply this into a guaranteed monthly allocation or attempt to evade IP limits.

[Kilo's desktop quickstart](https://kilo.ai/docs/desktop/quickstart) warns that free models may use data for training; its usage documentation also notes that some free routes require data collection. Dots3 is now selectable in OmniAI's manual chat after real gateway/app verification. A visible checkbox requires explicit consent before prompts, extracted files or conversation history are sent. The HTTP route and reservation helper both enforce that consent. It is excluded from the initial default, Auto Mode, guests, comparison and consensus until those flows support equivalent explicit consent.

The gateway's anonymous Kilo entry is scoped only to the Dots3 free model and excluded from automatic fallback. The adapter sends the exact `kilo:dots-studio/dots-3-note-preview:free` member, keeping the separately verified OVH Qwen route explicit. No paid provider key was added. The app model ID is `dots3-note-preview`, label **Dots3 Note Preview · Free via Kilo**; configure a 512,000-token context and **65,536-token app output cap**, below the catalog's advertised 460,800 maximum. Long-context/maximum-output stress testing was not run, so these are configured ceilings rather than guarantees for every request.

The real signed-in HTTP regression checked refusal without consent before prompt persistence, exclusion from automatic recommendations, and a consented request that correctly read a controlled text-attachment marker across streamed chunks and saved successful usage. Only public synthetic test content was sent. All 267 tests, lint, TypeScript and production build passed; the local signed preview was restarted. Refresh http://localhost:3217/workspace/chat, select the Dots3 model and review its data-use checkbox.

## Gemini 3.8/3.7 and Qwen 3.8 27B

The local FreeLLMAPI `/v1/models` response currently reports Gemini 3.8 Flash and Gemini 3.7 Flash unavailable with `no_key`. OmniAI's separate native Gemini credential does not automatically populate this gateway. Earlier dated OmniAI tests of stronger Gemini models received timeout/service/quota errors; a catalog entry does not change the project's quota. No new Gemini generation was claimed in this check.

Qwen 3.8 27B is listed as available by the existing anonymous OVH key. Its usable rate is still subject to [OVH's anonymous two-requests-per-minute per IP/model limit](https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-getting-started). No real Qwen 3.8 generation or comparative intelligence test was run during this check. The working OmniAI Qwen 3.5 397B route remains separately verified and now explicitly pins the OVH member.
