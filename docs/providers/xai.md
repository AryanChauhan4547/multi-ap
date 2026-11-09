# xAI (Grok) provider

Set `XAI_API_KEY` in the server environment or secret manager. The application sends text requests to the official xAI Responses API and sets `store: false` so the provider does not retain the request for later retrieval. Model discovery calls the official language-model list endpoint using the same server-side key.

Only models returned by the authenticated catalogue can be selected for verification. A model becomes operational only after the admin runs a real generation test. No current model is pre-seeded or assumed to work.

The Responses API can return exact per-request cost in `usage.cost_in_usd_ticks`. OmniAI stores that amount in USD when the provider includes it; it does not estimate Grok cost from a generic model price table.

References:

- [xAI Responses API](https://docs.x.ai/developers/rest-api-reference/inference/responses)
- [xAI models API](https://docs.x.ai/developers/rest-api-reference/inference/models)
- [xAI cost tracking](https://docs.x.ai/developers/cost-tracking)
