CREATE TABLE "knowledge_bases" (
 "id" TEXT PRIMARY KEY, "user_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
 "name" TEXT NOT NULL, "description" TEXT, "embedding_model" TEXT NOT NULL DEFAULT 'text-embedding-3-small',
 "chunk_size" INTEGER NOT NULL DEFAULT 1000, "chunk_overlap" INTEGER NOT NULL DEFAULT 200,
 "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "knowledge_documents" (
 "id" TEXT PRIMARY KEY, "base_id" TEXT NOT NULL REFERENCES "knowledge_bases"("id") ON DELETE CASCADE,
 "title" TEXT NOT NULL, "content" TEXT NOT NULL, "file_name" TEXT NOT NULL, "file_type" TEXT NOT NULL,
 "file_size" INTEGER NOT NULL, "status" TEXT NOT NULL DEFAULT 'READY',
 "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL
);
