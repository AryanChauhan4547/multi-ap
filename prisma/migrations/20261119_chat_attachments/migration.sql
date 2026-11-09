-- Additive: preserve existing conversation content and account ownership boundaries.
ALTER TABLE "messages" ADD COLUMN "attachments" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "messages" ADD CONSTRAINT "messages_attachments_array" CHECK (jsonb_typeof("attachments") = 'array' AND jsonb_array_length("attachments") <= 3);
