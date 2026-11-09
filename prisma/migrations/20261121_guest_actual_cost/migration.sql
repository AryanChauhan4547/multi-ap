ALTER TABLE "guest_requests" ADD COLUMN "actual_usd" DECIMAL(24,12);
ALTER TABLE "guest_requests" ADD CONSTRAINT "guest_requests_actual_cost_nonnegative" CHECK ("actual_usd" IS NULL OR "actual_usd" >= 0);
