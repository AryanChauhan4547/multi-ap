-- Personal AI Experts: user-defined personas with system prompts, categories, and usage tracking
CREATE TABLE "experts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "system_prompt" TEXT NOT NULL,
    "avatar" TEXT,
    "category" TEXT NOT NULL DEFAULT 'Custom',
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "experts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "experts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
);

CREATE INDEX "experts_user_id_updated_at_idx" ON "experts" ("user_id", "updated_at");
CREATE INDEX "experts_is_default_idx" ON "experts" ("is_default");

CREATE TABLE "expert_usages" (
    "id" TEXT NOT NULL,
    "expert_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "tokens_used" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expert_usages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "expert_usages_expert_id_fkey" FOREIGN KEY ("expert_id") REFERENCES "experts" ("id") ON DELETE CASCADE,
    CONSTRAINT "expert_usages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
);

CREATE INDEX "expert_usages_expert_id_created_at_idx" ON "expert_usages" ("expert_id", "created_at");
CREATE INDEX "expert_usages_user_id_created_at_idx" ON "expert_usages" ("user_id", "created_at");
CREATE INDEX "expert_usages_conversation_id_idx" ON "expert_usages" ("conversation_id");

ALTER TABLE "conversations" ADD COLUMN "expert_id" TEXT;
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_expert_id_fkey" FOREIGN KEY ("expert_id") REFERENCES "experts" ("id") ON DELETE SET NULL;
CREATE INDEX "conversations_expert_id_idx" ON "conversations" ("expert_id");