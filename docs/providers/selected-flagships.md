# Five-model product lineup

Checked against official provider documentation on 2026-11-08. These are curated high-capability choices, not an objective ranking across providers. Access, credits, and a real successful generation test are still required; registry presence alone does not enable chat.

- OpenAI GPT-6 Astra: `gpt-6-astra`. [Official catalogue](https://developers.openai.com/api/docs/models).
- Claude Fable 5.1: `claude-fable-5-1`. Anthropic recommends it for demanding reasoning beyond Opus. [Official model overview](https://platform.claude.com/docs/en/models/overview).
- Gemini 3.5 Flash: `gemini-3.5-flash`, a temporary fallback explicitly approved by the user after the saved Google project's Argon generation request failed with free-tier quota violations. Actual production-adapter and authenticated app streaming succeeded. The preferred future target remains Gemini 4 Argon: `gemini-4-argon`. [Official Argon release and API ID](https://cloud.google.com/blog/products/ai-machine-learning/gemini-4-argon-available-on-google-cloud).
- Grok 4.7: `grok-4.7`. [Official developer guide](https://docs.x.ai/developers/grok-4-7).
- DeepSeek V4 Pro: `deepseek-v4-pro`. [Official API guide](https://api-docs.deepseek.com/quick_start/pricing).

The shared policy is `src/lib/flagship-models.ts`. Chat model listing and owner verification enforce it. Admin hides other providers and historical model rows; historical records remain preserved, and nonselected registry models/providers are disabled. Legacy adapters remain archived implementation code and do not count as available product models.

The local-only reconciliation script is `node --env-file=.env.local --experimental-strip-types scripts/configure-flagship-lineup.mjs`. It never deletes conversations or credentials, never marks untested models operational, and never sends inference requests. Run it only for the named local development database.
