# Mistral AI

Set `MISTRAL_API_KEY` in the server environment. The adapter uses Mistral's stable Chat Completions endpoint at `https://api.mistral.ai/v1/chat/completions` and sends the exact model identifier returned by Mistral's authenticated `/v1/models` catalogue. Discovery filters out archived models and entries that explicitly do not support chat completion. A discovered model is not enabled until the admin runs a real streamed generation test.

The adapter sends text chat messages and `max_tokens`, streams SSE deltas, and records provider token counts when returned. If the stream does not include usage, the shared accounting layer records its documented estimate. Mistral's model catalogue provides model context limits and tool/vision capability flags; it does not provide per-token prices in the list response, so provider pricing must be supplied separately before costs can be calculated.

Contract tests use mocked HTTP and SSE. No live Mistral key is configured in this environment.

References:

- [Mistral Chat Completion API](https://docs.mistral.ai/api)
- [Mistral Models API](https://docs.mistral.ai/api/endpoint/models)
