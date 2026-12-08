-- The image cache upsert identifies rows by query, so the database must enforce
-- the same uniqueness that the Prisma schema and generated client expect.
CREATE UNIQUE INDEX "image_cache_query_key" ON "image_cache"("query");

DROP INDEX "image_cache_query_idx";
