# Security remediation evidence

Inventory reconstructed from the attached Security Remediation Master Prompt. The original Cloudflare report, detailed findings, findings JSON, architecture and coverage ledger were unavailable in the workspace search. Names below describe reported findings and do not establish that the current checkout is vulnerable.

| Severity | Reported finding | Current evidence |
| --- | --- | --- |
| High | Delegated admin credit adjustments | Current route requires `credits.write` and checks the target in the transaction. The policy now also explicitly requires a verified delegated admin or configured owner. Two isolated policy tests passed. Route-level verification is pending. |
| High | Cross-user passkey overwrite or deletion | Current registration creates a unique global lookup in a serializable transaction and maps duplicate keys to conflict. Deletion looks up the ID in the current user's list and checks the global lookup owner. Route-level verification is pending. |
| Medium | Admin subscription authorization | Pending |
| Medium | Email update security | Pending |
| Medium | Email update CSRF | Pending |
| Medium | Paperclip OAuth security | Pending |
| Medium | Browser agent subresource SSRF | Pending |
| Medium | DNS rebinding and time-of-check/time-of-use | Pending |
| Medium | AI prompt injection | Pending |
| Medium | FFmpeg input security | Pending |
| Medium | Unbounded payment webhook body | Pending |
| Medium | Webhook event validation | Pending |
| Low | Preview postMessage validation | Pending |
| Low | Share revocation | Pending |
| Low | CSV formula injection | Pending |
| Low | BYOK key derivation | Pending |
| Low | Paperclip credential encoding | Pending |

`node --experimental-strip-types --test tests/admin-credit-policy.test.mjs` passed 2/2. `npm test` passed 269/269. No finding has yet met the complete verification criteria.
