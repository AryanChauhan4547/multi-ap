-- Link each streamed result to its usage reservation so interrupted work can
-- be settled idempotently after a server restart.
ALTER TABLE "comparison_results"
  ADD COLUMN "request_id" TEXT;

CREATE UNIQUE INDEX "comparison_results_request_id_key"
  ON "comparison_results"("request_id");

CREATE INDEX "comparison_results_status_created_at_idx"
  ON "comparison_results"("status", "created_at");
