-- Expand the attachment count without modifying existing content.
ALTER TABLE "messages" DROP CONSTRAINT "messages_attachments_array";
ALTER TABLE "messages" ADD CONSTRAINT "messages_attachments_array" CHECK (jsonb_typeof("attachments") = 'array' AND jsonb_array_length("attachments") <= 10);
