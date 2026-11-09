CREATE TYPE "ComparisonResultStatus" AS ENUM ('RUNNING', 'SUCCESS', 'ERROR');

CREATE TABLE "comparison_runs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "max_output_tokens" INTEGER NOT NULL,
    "selected_model_ids" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "comparison_runs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "comparison_results" (
    "id" TEXT NOT NULL,
    "comparison_run_id" TEXT NOT NULL,
    "model_id" TEXT,
    "provider_key" TEXT NOT NULL,
    "provider_model_id" TEXT NOT NULL,
    "model_name" TEXT NOT NULL,
    "provider_name" TEXT NOT NULL,
    "response_text" TEXT NOT NULL DEFAULT '',
    "status" "ComparisonResultStatus" NOT NULL,
    "error" TEXT,
    "input_tokens" BIGINT,
    "output_tokens" BIGINT,
    "cached_input_tokens" BIGINT,
    "reasoning_tokens" BIGINT,
    "token_counts_estimated" BOOLEAN NOT NULL DEFAULT true,
    "provider_cost" DECIMAL(14,8),
    "provider_cost_currency" TEXT,
    "latency_ms" INTEGER NOT NULL,
    "platform_billing_exempt" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "comparison_results_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "comparison_runs_user_id_created_at_idx" ON "comparison_runs"("user_id", "created_at");
CREATE UNIQUE INDEX "comparison_runs_user_id_request_id_key" ON "comparison_runs"("user_id", "request_id");
CREATE UNIQUE INDEX "comparison_results_comparison_run_id_provider__key" ON "comparison_results"("comparison_run_id", "provider_key", "provider_model_id");
CREATE INDEX "comparison_results_model_id_idx" ON "comparison_results"("model_id");

ALTER TABLE "comparison_runs" ADD CONSTRAINT "comparison_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "comparison_results" ADD CONSTRAINT "comparison_results_comparison_run_id_fkey" FOREIGN KEY ("comparison_run_id") REFERENCES "comparison_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "comparison_results" ADD CONSTRAINT "comparison_results_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "ai_models"("id") ON DELETE SET NULL ON UPDATE CASCADE;
