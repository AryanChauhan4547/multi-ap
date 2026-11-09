ALTER TABLE "guest_requests"
  ADD COLUMN "prompt" TEXT,
  ADD COLUMN "response_text" TEXT,
  ADD COLUMN "completed_at" TIMESTAMP(3),
  ADD COLUMN "success" BOOLEAN,
  ADD COLUMN "error_code" TEXT,
  ADD COLUMN "input_tokens" INTEGER,
  ADD COLUMN "output_tokens" INTEGER,
  ADD COLUMN "token_counts_estimated" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "guest_requests"
  ADD CONSTRAINT "guest_requests_prompt_size" CHECK ("prompt" IS NULL OR octet_length("prompt") <= 8000),
  ADD CONSTRAINT "guest_requests_response_size" CHECK ("response_text" IS NULL OR octet_length("response_text") <= 32768),
  ADD CONSTRAINT "guest_requests_input_nonnegative" CHECK ("input_tokens" IS NULL OR "input_tokens" >= 0),
  ADD CONSTRAINT "guest_requests_output_nonnegative" CHECK ("output_tokens" IS NULL OR "output_tokens" >= 0),
  ADD CONSTRAINT "guest_requests_error_code_size" CHECK ("error_code" IS NULL OR length("error_code") <= 128);
CREATE INDEX "guest_requests_session_id_created_at_id_idx" ON "guest_requests"("session_id", "created_at", "id");
