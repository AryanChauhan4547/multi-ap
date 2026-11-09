-- Preserve xAI's exact USD tick precision and estimated token costs (1 USD = 10^10 ticks).
ALTER TABLE "usage_records"
  ALTER COLUMN "provider_cost" TYPE DECIMAL(24,12);

ALTER TABLE "comparison_results"
  ALTER COLUMN "provider_cost" TYPE DECIMAL(24,12);
