ALTER TABLE "usage_reservations"
ADD COLUMN "estimated_input_tokens" BIGINT;

ALTER TABLE "usage_reservations"
ADD CONSTRAINT "usage_reservations_estimated_input_tokens_nonnegative"
CHECK ("estimated_input_tokens" IS NULL OR "estimated_input_tokens" >= 0);
