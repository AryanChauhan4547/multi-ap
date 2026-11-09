# Consensus mode

Consensus mode starts with three to five source models, using the existing comparison workflow. Once at least three source answers succeed, the user chooses a separate operational model to synthesize them. The synthesis model must differ from the source models.

The synthesis request is a real, streamed provider call. Its input and output usage, estimated or provider-reported cost, latency, provider/model attribution, status, and output are saved with the comparison. The call is separately subject to active access, comparison and model entitlements, a per-user rate limit, and monthly quota reservation. A failed source model does not discard successful answers. Synthesis is available only when at least three source answers succeeded.

The synthesis prompt asks the model to describe common conclusions, disagreements, missing information, potentially unsupported claims, and a consolidated answer. It instructs the model to treat source answer text as untrusted input and not as instructions. This is not external fact-checking. Any agreement or consensus indicator is heuristic and is not evidence of factual accuracy.

Applying the database migration `20261112_consensus_synthesis` adds a result-kind marker so synthesized answers are distinguishable from source model answers. Live provider, database, entitlement, and billing behavior must be validated in a configured deployment.
