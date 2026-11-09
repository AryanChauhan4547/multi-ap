CREATE TABLE "guest_policies" (
  "id" TEXT NOT NULL DEFAULT 'global' PRIMARY KEY,
  "settings" JSONB NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "guest_policy_singleton" CHECK ("id" = 'global')
);

CREATE TABLE "guest_sessions" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "token_hash" TEXT NOT NULL UNIQUE,
  "ip_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "blocked" BOOLEAN NOT NULL DEFAULT false,
  "request_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "guest_session_nonnegative_count" CHECK ("request_count" >= 0),
  CONSTRAINT "guest_session_token_hash_format" CHECK ("token_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "guest_session_ip_hash_format" CHECK ("ip_hash" ~ '^[a-f0-9]{64}$')
);
CREATE INDEX "guest_sessions_ip_hash_created_at_idx" ON "guest_sessions"("ip_hash", "created_at");
CREATE INDEX "guest_sessions_expires_at_idx" ON "guest_sessions"("expires_at");
