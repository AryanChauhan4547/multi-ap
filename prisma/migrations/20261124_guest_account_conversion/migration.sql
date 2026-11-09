ALTER TABLE "guest_sessions"
  ADD COLUMN "converted_at" TIMESTAMP(3),
  ADD COLUMN "converted_user_id" TEXT,
  ADD COLUMN "imported_conversation_ids" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "guest_sessions" ADD CONSTRAINT "guest_sessions_converted_user_id_fkey"
  FOREIGN KEY ("converted_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
