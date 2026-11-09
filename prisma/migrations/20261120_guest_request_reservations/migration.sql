CREATE TABLE "guest_requests" (
  "id" TEXT NOT NULL,
  "request_id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "model_id" TEXT NOT NULL,
  "reserved_usd" DECIMAL(24,12) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'reserved',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "guest_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "guest_requests_nonnegative_cost" CHECK ("reserved_usd" >= 0),
  CONSTRAINT "guest_requests_status_check" CHECK ("status" IN ('reserved', 'finished')),
  CONSTRAINT "guest_requests_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "guest_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "guest_requests_request_id_key" ON "guest_requests"("request_id");
CREATE INDEX "guest_requests_created_at_idx" ON "guest_requests"("created_at");
CREATE INDEX "guest_requests_session_id_status_idx" ON "guest_requests"("session_id", "status");
