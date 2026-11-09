ALTER TABLE "messages" ADD COLUMN "continuation_of_id" TEXT;
ALTER TABLE "messages" ADD CONSTRAINT "messages_continuation_of_id_fkey" FOREIGN KEY ("continuation_of_id") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "messages_continuation_of_id_idx" ON "messages"("continuation_of_id");
