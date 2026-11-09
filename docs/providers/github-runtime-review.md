# Runtime repository review

Reviewed on 2026-11-08 in response to the request to find open-source projects that can help run the five selected providers. This was a focused review, not an exhaustive scan of GitHub.

- [Google Gen AI SDK](https://github.com/googleapis/python-genai): official client integration for Gemini. Requires a Gemini API key or supported Google Cloud authentication. It does not grant generation quota. OmniAI's existing direct HTTP adapter was sufficient and passed live streaming, so installing a second Python stack was unnecessary.
- [LiteLLM](https://github.com/BerriAI/litellm): multi-provider API gateway, with credentials supplied for the upstream providers. Useful for routing and normalization, but cannot repair rejected credentials or replenish upstream credit/quota.
- [LibreChat](https://github.com/LibreChat-AI/LibreChat): an existing chat application with multi-provider integration, file handling, and vision features. Reviewed its official repository on the follow-up request. It still needs authorized upstream access and does not supply the proprietary models' weights or paid API credit. Replacing this preserved OmniAI project with another application would not resolve the observed upstream errors. Attachment support was implemented in the existing app instead.
- [WebLLM](https://github.com/mlc-ai/web-llm): runs compatible local model weights using browser WebGPU. It does not run the proprietary hosted GPT, Claude, Gemini, or Grok flagship services locally. Adding it would introduce alternative local models, conflicting with the user's current five-provider selection.

Live findings: the saved Gemini credential listed models successfully. Argon generation returned 429 RESOURCE_EXHAUSTED with free-tier request/token violations. Gemini 3.8 Flash returned 503 UNAVAILABLE. With the user's explicit fallback approval, Gemini 3.5 Flash returned real text, then passed the existing production adapter/SSE parser and authenticated OmniAI chat/usage tests. Exactly one Gemini choice replaces Argon for now; four other provider slots remain.

Keys posted in chat are not recorded here or in scripts. The live tests used the already encrypted credential saved in Admin. Rotate exposed keys through Admin.

Follow-up conclusion: a gateway is a routing/integration layer, not an inference service or a source of account quota. Current blocking conditions are OpenAI credit exhaustion, DeepSeek insufficient balance, Google's model-specific quota/service availability, and missing valid Claude/xAI credentials. No downloaded repository can make these rejected requests operational without a usable upstream account or a separately authorized inference service. No unrelated repository code was installed or executed.
