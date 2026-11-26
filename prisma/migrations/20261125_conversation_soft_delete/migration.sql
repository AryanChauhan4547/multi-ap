-- Add soft-delete support to conversations so recently deleted chats can be restored.
ALTER TABLE "conversations" ADD COLUMN "deleted_at" TIMESTAMP;

CREATE INDEX "conversations_deleted_at_idx" ON "conversations" ("deleted_at");

CREATE INDEX "conversations_user_id_deleted_at_idx" ON "conversations" ("user_id", "deleted_at");
