# Database entity relationship diagram

The Prisma schema and SQL migration are the source of truth. This diagram shows the principal persisted relationships.

```mermaid
erDiagram
    USER ||--o{ ACCOUNT : links
    USER ||--o{ SESSION : owns
    USER ||--o{ SUBSCRIPTION : has
    SUBSCRIPTION_PLAN ||--o{ SUBSCRIPTION : defines
    PROVIDER ||--o{ AI_MODEL : offers
    USER ||--o{ CONVERSATION : owns
    CONVERSATION ||--o{ MESSAGE : contains
    USER ||--o{ COMPARISON_RUN : owns
    COMPARISON_RUN ||--o{ COMPARISON_RESULT : contains
    AI_MODEL o|--o{ COMPARISON_RESULT : identifies
    USER ||--o{ USAGE_RECORD : incurs
    AI_MODEL ||--o{ USAGE_RECORD : measures
    USER ||--o{ USAGE_RESERVATION : reserves
    AI_MODEL ||--o{ USAGE_RESERVATION : reserves_for
    USER o|--o{ AUDIT_LOG : acts
    USER ||--o{ RATE_LIMIT_BUCKET : consumes
    USER ||--o{ VERIFICATION_TOKEN : verifies
    USER ||--o{ PASSWORD_RESET_TOKEN : resets
```

Conversation, comparison history, and reservation queries are scoped to a user ID. Usage records retain actual provider usage and optional cost; reservations account for in-flight requests before a provider call. Comparison results preserve model/provider identity and output even if the catalog entry is later removed.
