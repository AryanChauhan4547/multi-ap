BEGIN;

ALTER TABLE "users"
  ADD COLUMN "age_verified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "age_verified_at" TIMESTAMP(3),
  ADD COLUMN "age_consent_given" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "age_consent_at" TIMESTAMP(3),
  ADD COLUMN "age_consent_purpose" TEXT,
  ADD COLUMN "age_consent_ip_hash" TEXT;

CREATE TABLE "age_verification_audits" (
  "id" TEXT PRIMARY KEY,
  "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "action" TEXT NOT NULL,
  "purpose" TEXT,
  "ip_hash" TEXT,
  "user_agent" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "age_verification_audits_user_id_idx" ON "age_verification_audits"("user_id");
CREATE INDEX "age_verification_audits_created_at_idx" ON "age_verification_audits"("created_at");

COMMIT;
