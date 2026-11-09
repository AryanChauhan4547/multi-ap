# Alibaba Cloud Model Studio (Qwen)

Set `DASHSCOPE_API_KEY` on the server. The default regional endpoint is `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`. For a workspace-specific or other supported regional endpoint, set `DASHSCOPE_BASE_URL` to its HTTPS OpenAI-compatible base URL ending in `/compatible-mode/v1`. The adapter accepts only Alibaba Model Studio hosts and rejects redirects; browser input cannot change the endpoint.

Admin model discovery uses the official paginated Model Studio catalogue, filters for text-generation models, and follows up to five pages. Select a discovered model and run its real streamed verification before enabling it. Availability depends on region, workspace permissions, API-key region, and the account's Model Studio access. Discovery and adapter contract tests use mocked HTTP; no live Alibaba account is configured in this environment.

The adapter uses the official OpenAI-compatible Responses API and preserves response text and reported token/cache/reasoning usage. After a successful generation check, the server re-reads the official catalogue and stores its description, context/output limits, modalities, features, and per-million-token prices. Browser-supplied metadata does not set billing values. No provider-reported per-request USD cost field is currently captured, so cost is calculated from configured registry pricing when present. Provider-side response retention has not been disabled because the documented Responses request contract does not establish support for `store: false`.

References:

- [Model Studio base URLs](https://help.aliyun.com/en/model-studio/base-url)
- [OpenAI-compatible Responses API](https://help.aliyun.com/en/model-studio/compatibility-with-openai-responses-api)
- [Model catalogue and pagination](https://help.aliyun.com/en/model-studio/list-models)
