ALTER TABLE "usage_reservations"
ADD COLUMN "conversation_id" TEXT;

ALTER TABLE "usage_reservations"
ADD COLUMN "user_message_id" TEXT,
ADD COLUMN "provider_key" TEXT NOT NULL DEFAULT '',
ADD COLUMN "provider_model_id" TEXT NOT NULL DEFAULT '';

CREATE INDEX "usage_reservations_conversation_id_expires_at_idx"
ON "usage_reservations"("conversation_id", "expires_at");

CREATE INDEX "usage_reservations_user_id_expires_at_idx"
ON "usage_reservations"("user_id", "expires_at");

CREATE UNIQUE INDEX "usage_reservations_user_message_id_key"
ON "usage_reservations"("user_message_id");

ALTER TABLE "usage_reservations"
ADD CONSTRAINT "usage_reservations_conversation_id_fkey"
FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "usage_reservations"
ADD CONSTRAINT "usage_reservations_user_message_id_fkey"
FOREIGN KEY ("user_message_id") REFERENCES "messages"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
