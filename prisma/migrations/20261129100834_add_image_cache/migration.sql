-- AlterTable
ALTER TABLE "ai_models" ADD COLUMN     "knowledge_cutoff" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "coupons" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "discount_percentage" INTEGER,
    "discount_amount" DECIMAL(10,2),
    "expires_at" TIMESTAMP(3),
    "max_uses" INTEGER,
    "per_user_limit" INTEGER,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "subscription_plan_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paperclip_integrations" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "company_name" TEXT NOT NULL,
    "issue_prefix" TEXT NOT NULL,
    "access_token" TEXT NOT NULL,
    "refresh_token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "scope" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "paperclip_integrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "image_cache" (
    "id" TEXT NOT NULL,
    "query" VARCHAR(200) NOT NULL,
    "imagesJson" JSONB NOT NULL,
    "provider" VARCHAR(50) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "image_cache_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_subscription_plan_id_key" ON "coupons"("code", "subscription_plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "paperclip_integrations_user_id_key" ON "paperclip_integrations"("user_id");

-- CreateIndex
CREATE INDEX "image_cache_query_idx" ON "image_cache"("query");

-- CreateIndex
CREATE INDEX "image_cache_expiresAt_idx" ON "image_cache"("expiresAt");

-- AddForeignKey
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_subscription_plan_id_fkey" FOREIGN KEY ("subscription_plan_id") REFERENCES "subscription_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paperclip_integrations" ADD CONSTRAINT "paperclip_integrations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
