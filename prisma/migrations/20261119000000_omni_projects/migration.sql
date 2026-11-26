-- Add Projects model and link conversations to projects
CREATE TABLE "projects" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "instructions" TEXT,
    "color" TEXT NOT NULL DEFAULT 'indigo',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "projects_user_id_updated_at_idx" ON "projects" ("user_id", "updated_at");

ALTER TABLE "conversations"
    ADD COLUMN "project_id" TEXT;

ALTER TABLE "conversations"
    ADD CONSTRAINT "conversations_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "projects" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "conversations_project_id_updated_at_idx" ON "conversations" ("project_id", "updated_at");
