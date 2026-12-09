/*
  Warnings:

  - You are about to drop the column `current_jobs` on the `workers` table. All the data in the column will be lost.
  - You are about to drop the column `endpoint` on the `workers` table. All the data in the column will be lost.
  - You are about to drop the column `max_jobs` on the `workers` table. All the data in the column will be lost.
  - You are about to drop the column `metadata` on the `workers` table. All the data in the column will be lost.
  - Added the required column `system_info` to the `workers` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updated_at` to the `workers` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ImageSourceStatus" AS ENUM ('ACTIVE', 'ACTIVE_VERIFIED', 'ACTIVE_LOW_VOLUME', 'NO_QUALIFIED_IMAGES', 'CONFIGURED', 'RATE_LIMITED', 'FAILING', 'UNSUPPORTED', 'AUTH_REQUIRED', 'BLOCKED', 'ROBOTS_DISALLOWED', 'DNS_FAILED', 'TIMEOUT', 'TLS_ERROR', 'INVALID_IMAGE_CONTENT', 'TEMPORARILY_UNAVAILABLE');

-- CreateEnum
CREATE TYPE "ImageSourcePriority" AS ENUM ('CREATOR', 'HIGH', 'NORMAL', 'LOW');

-- CreateEnum
CREATE TYPE "IngestionJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'RETRYING');

-- AlterTable
ALTER TABLE "workers" DROP COLUMN "current_jobs",
DROP COLUMN "endpoint",
DROP COLUMN "max_jobs",
DROP COLUMN "metadata",
ADD COLUMN     "active_jobs" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "max_concurrent_jobs" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "ollama_models" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "system_info" JSONB NOT NULL,
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "zimage_enabled" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "type" SET DEFAULT 'LOCAL',
ALTER COLUMN "status" SET DEFAULT 'IDLE',
ALTER COLUMN "last_heartbeat_at" DROP DEFAULT;

-- CreateTable
CREATE TABLE "image_sources" (
    "id" TEXT NOT NULL,
    "domain" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "category" VARCHAR(64) NOT NULL DEFAULT 'web',
    "connector_type" VARCHAR(64) NOT NULL DEFAULT 'unimplemented',
    "endpoint_url" TEXT,
    "status" "ImageSourceStatus" NOT NULL DEFAULT 'CONFIGURED',
    "priority" "ImageSourcePriority" NOT NULL DEFAULT 'NORMAL',
    "auth_required" BOOLEAN NOT NULL DEFAULT false,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "last_checked_at" TIMESTAMP(3),
    "last_success_at" TIMESTAMP(3),
    "last_published_at" TIMESTAMP(3),
    "next_check_at" TIMESTAMP(3),
    "failure_count" INTEGER NOT NULL DEFAULT 0,
    "consecutive_failures" INTEGER NOT NULL DEFAULT 0,
    "retry_status" VARCHAR(32) NOT NULL DEFAULT 'idle',
    "rate_limit_status" VARCHAR(32) NOT NULL DEFAULT 'ok',
    "rate_limit_reset_at" TIMESTAMP(3),
    "rate_limit_errors" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "unique_images_count" INTEGER NOT NULL DEFAULT 0,
    "duplicates_rejected_count" INTEGER NOT NULL DEFAULT 0,
    "avg_discovery_delay_sec" INTEGER,
    "checkpoint" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "image_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indexed_images" (
    "id" TEXT NOT NULL,
    "canonical_url" TEXT NOT NULL,
    "full_url" TEXT NOT NULL,
    "thumb_url" TEXT NOT NULL,
    "source_url" TEXT NOT NULL,
    "domain" VARCHAR(255) NOT NULL,
    "source_id" TEXT,
    "title" VARCHAR(500) NOT NULL,
    "description" TEXT,
    "creator_name" VARCHAR(200),
    "subject_tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "category" VARCHAR(64) NOT NULL DEFAULT 'web',
    "provider" VARCHAR(80) NOT NULL,
    "width" INTEGER NOT NULL DEFAULT 0,
    "height" INTEGER NOT NULL DEFAULT 0,
    "aspect_ratio" DOUBLE PRECISION,
    "file_size_bytes" INTEGER,
    "mime_type" VARCHAR(64),
    "license" VARCHAR(120),
    "attribution" VARCHAR(255),
    "verification_status" VARCHAR(32) NOT NULL DEFAULT 'verified',
    "content_hash" VARCHAR(64),
    "perceptual_hash" VARCHAR(32),
    "cdn_key" VARCHAR(255),
    "filename_stem_key" VARCHAR(255),
    "cluster_id" VARCHAR(64),
    "published_at" TIMESTAMP(3),
    "published_at_verified" BOOLEAN NOT NULL DEFAULT false,
    "discovered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "indexed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_clean_photo" BOOLEAN NOT NULL DEFAULT true,
    "is_ai_generated" BOOLEAN NOT NULL DEFAULT false,
    "is_news_thumbnail" BOOLEAN NOT NULL DEFAULT false,
    "is_adult" BOOLEAN NOT NULL DEFAULT false,
    "relevance_confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "engagement_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "search_hits" INTEGER NOT NULL DEFAULT 0,
    "download_count" INTEGER NOT NULL DEFAULT 0,
    "source_credibility" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "trending_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "has_trending_signals" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "indexed_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "image_ingestion_jobs" (
    "id" TEXT NOT NULL,
    "job_type" VARCHAR(64) NOT NULL,
    "source_id" TEXT,
    "target_key" VARCHAR(255),
    "status" "IngestionJobStatus" NOT NULL DEFAULT 'QUEUED',
    "priority" INTEGER NOT NULL DEFAULT 50,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "next_retry_at" TIMESTAMP(3),
    "checkpoint" JSONB,
    "images_discovered" INTEGER NOT NULL DEFAULT 0,
    "images_indexed" INTEGER NOT NULL DEFAULT 0,
    "duplicates_rejected" INTEGER NOT NULL DEFAULT 0,
    "rate_limit_errors" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "image_ingestion_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monitored_creators" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "slug" VARCHAR(200) NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "official_sources" JSONB NOT NULL DEFAULT '[]',
    "achievable_refresh_delay_sec" INTEGER NOT NULL DEFAULT 900,
    "platform_limitations" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_checked_at" TIMESTAMP(3),
    "last_new_image_at" TIMESTAMP(3),
    "next_check_at" TIMESTAMP(3),
    "total_indexed_images" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "monitored_creators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "image_search_query_stats" (
    "id" TEXT NOT NULL,
    "query_normalized" VARCHAR(180) NOT NULL,
    "display_query" VARCHAR(180) NOT NULL,
    "search_count" INTEGER NOT NULL DEFAULT 1,
    "recent_24h_count" INTEGER NOT NULL DEFAULT 1,
    "last_searched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "image_search_query_stats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "image_source_checks" (
    "id" TEXT NOT NULL,
    "source_id" TEXT,
    "domain" VARCHAR(255) NOT NULL,
    "status" "ImageSourceStatus" NOT NULL,
    "http_status" INTEGER,
    "dns_ok" BOOLEAN NOT NULL DEFAULT false,
    "tls_ok" BOOLEAN NOT NULL DEFAULT false,
    "robots_allowed" BOOLEAN NOT NULL DEFAULT true,
    "qualified_images" INTEGER NOT NULL DEFAULT 0,
    "rejected_images" INTEGER NOT NULL DEFAULT 0,
    "latency_ms" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "checked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "image_source_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ingestion_job_logs" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "level" VARCHAR(16) NOT NULL DEFAULT 'info',
    "message" TEXT NOT NULL,
    "meta" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ingestion_job_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_health" (
    "id" TEXT NOT NULL,
    "provider_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    "auth_required" BOOLEAN NOT NULL DEFAULT false,
    "avg_latency_ms" INTEGER NOT NULL DEFAULT 0,
    "success_count" INTEGER NOT NULL DEFAULT 0,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "rate_limit_count" INTEGER NOT NULL DEFAULT 0,
    "last_success_at" TIMESTAMP(3),
    "last_error_at" TIMESTAMP(3),
    "last_error" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "provider_health_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "domain_audit_results" (
    "id" TEXT NOT NULL,
    "domain" VARCHAR(255) NOT NULL,
    "canonical_domain" VARCHAR(255) NOT NULL,
    "status" "ImageSourceStatus" NOT NULL DEFAULT 'CONFIGURED',
    "http_status" INTEGER,
    "dns_ok" BOOLEAN NOT NULL DEFAULT false,
    "tls_ok" BOOLEAN NOT NULL DEFAULT false,
    "robots_allowed" BOOLEAN NOT NULL DEFAULT true,
    "qualified_image_count" INTEGER NOT NULL DEFAULT 0,
    "rejected_image_count" INTEGER NOT NULL DEFAULT 0,
    "sample_image_url" TEXT,
    "sample_width" INTEGER,
    "sample_height" INTEGER,
    "sample_bytes" INTEGER,
    "discovery_source" VARCHAR(64) NOT NULL DEFAULT 'tranco',
    "last_verified_at" TIMESTAMP(3),
    "last_ingested_at" TIMESTAMP(3),
    "next_check_at" TIMESTAMP(3),
    "failure_count" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "domain_audit_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "image_duplicates" (
    "id" TEXT NOT NULL,
    "canonical_url" TEXT NOT NULL,
    "duplicate_of_id" TEXT,
    "match_reason" VARCHAR(32) NOT NULL,
    "domain" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "image_duplicates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_discovery_queue" (
    "id" TEXT NOT NULL,
    "domain" VARCHAR(255) NOT NULL,
    "discovery_source" VARCHAR(64) NOT NULL DEFAULT 'web',
    "priority" INTEGER NOT NULL DEFAULT 50,
    "status" VARCHAR(24) NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3),
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "source_discovery_queue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "image_sources_domain_key" ON "image_sources"("domain");

-- CreateIndex
CREATE INDEX "image_sources_status_priority_idx" ON "image_sources"("status", "priority");

-- CreateIndex
CREATE INDEX "image_sources_next_check_at_idx" ON "image_sources"("next_check_at");

-- CreateIndex
CREATE INDEX "image_sources_category_idx" ON "image_sources"("category");

-- CreateIndex
CREATE UNIQUE INDEX "indexed_images_canonical_url_key" ON "indexed_images"("canonical_url");

-- CreateIndex
CREATE INDEX "indexed_images_published_at_idx" ON "indexed_images"("published_at" DESC);

-- CreateIndex
CREATE INDEX "indexed_images_discovered_at_idx" ON "indexed_images"("discovered_at" DESC);

-- CreateIndex
CREATE INDEX "indexed_images_indexed_at_idx" ON "indexed_images"("indexed_at" DESC);

-- CreateIndex
CREATE INDEX "indexed_images_trending_score_idx" ON "indexed_images"("trending_score" DESC);

-- CreateIndex
CREATE INDEX "indexed_images_width_height_idx" ON "indexed_images"("width", "height");

-- CreateIndex
CREATE INDEX "indexed_images_domain_idx" ON "indexed_images"("domain");

-- CreateIndex
CREATE INDEX "indexed_images_creator_name_idx" ON "indexed_images"("creator_name");

-- CreateIndex
CREATE INDEX "indexed_images_perceptual_hash_idx" ON "indexed_images"("perceptual_hash");

-- CreateIndex
CREATE INDEX "indexed_images_content_hash_idx" ON "indexed_images"("content_hash");

-- CreateIndex
CREATE INDEX "indexed_images_cdn_key_idx" ON "indexed_images"("cdn_key");

-- CreateIndex
CREATE INDEX "indexed_images_filename_stem_key_idx" ON "indexed_images"("filename_stem_key");

-- CreateIndex
CREATE INDEX "indexed_images_category_is_clean_photo_is_adult_idx" ON "indexed_images"("category", "is_clean_photo", "is_adult");

-- CreateIndex
CREATE INDEX "image_ingestion_jobs_status_priority_next_retry_at_idx" ON "image_ingestion_jobs"("status", "priority", "next_retry_at");

-- CreateIndex
CREATE INDEX "image_ingestion_jobs_job_type_completed_at_idx" ON "image_ingestion_jobs"("job_type", "completed_at" DESC);

-- CreateIndex
CREATE INDEX "image_ingestion_jobs_source_id_idx" ON "image_ingestion_jobs"("source_id");

-- CreateIndex
CREATE UNIQUE INDEX "monitored_creators_name_key" ON "monitored_creators"("name");

-- CreateIndex
CREATE UNIQUE INDEX "monitored_creators_slug_key" ON "monitored_creators"("slug");

-- CreateIndex
CREATE INDEX "monitored_creators_is_active_next_check_at_idx" ON "monitored_creators"("is_active", "next_check_at");

-- CreateIndex
CREATE UNIQUE INDEX "image_search_query_stats_query_normalized_key" ON "image_search_query_stats"("query_normalized");

-- CreateIndex
CREATE INDEX "image_search_query_stats_recent_24h_count_last_searched_at_idx" ON "image_search_query_stats"("recent_24h_count" DESC, "last_searched_at" DESC);

-- CreateIndex
CREATE INDEX "image_source_checks_domain_checked_at_idx" ON "image_source_checks"("domain", "checked_at" DESC);

-- CreateIndex
CREATE INDEX "image_source_checks_source_id_checked_at_idx" ON "image_source_checks"("source_id", "checked_at" DESC);

-- CreateIndex
CREATE INDEX "ingestion_job_logs_job_id_created_at_idx" ON "ingestion_job_logs"("job_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "provider_health_provider_id_key" ON "provider_health"("provider_id");

-- CreateIndex
CREATE UNIQUE INDEX "domain_audit_results_domain_key" ON "domain_audit_results"("domain");

-- CreateIndex
CREATE INDEX "domain_audit_results_status_qualified_image_count_idx" ON "domain_audit_results"("status", "qualified_image_count" DESC);

-- CreateIndex
CREATE INDEX "domain_audit_results_canonical_domain_idx" ON "domain_audit_results"("canonical_domain");

-- CreateIndex
CREATE INDEX "domain_audit_results_next_check_at_idx" ON "domain_audit_results"("next_check_at");

-- CreateIndex
CREATE INDEX "image_duplicates_domain_created_at_idx" ON "image_duplicates"("domain", "created_at" DESC);

-- CreateIndex
CREATE INDEX "image_duplicates_match_reason_idx" ON "image_duplicates"("match_reason");

-- CreateIndex
CREATE UNIQUE INDEX "source_discovery_queue_domain_key" ON "source_discovery_queue"("domain");

-- CreateIndex
CREATE INDEX "source_discovery_queue_status_priority_next_attempt_at_idx" ON "source_discovery_queue"("status", "priority" DESC, "next_attempt_at");

-- CreateIndex
CREATE INDEX "workers_type_idx" ON "workers"("type");

-- AddForeignKey
ALTER TABLE "indexed_images" ADD CONSTRAINT "indexed_images_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "image_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "image_ingestion_jobs" ADD CONSTRAINT "image_ingestion_jobs_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "image_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "image_source_checks" ADD CONSTRAINT "image_source_checks_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "image_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ingestion_job_logs" ADD CONSTRAINT "ingestion_job_logs_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "image_ingestion_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
