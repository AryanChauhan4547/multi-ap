CREATE TABLE "account_deletion_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "account_deletion_tokens_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "users" ADD COLUMN "billing_checkout_expires_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "account_deletion_tokens_token_hash_key" ON "account_deletion_tokens"("token_hash");
CREATE INDEX "account_deletion_tokens_user_id_expires_at_idx" ON "account_deletion_tokens"("user_id", "expires_at");

ALTER TABLE "account_deletion_tokens" ADD CONSTRAINT "account_deletion_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
