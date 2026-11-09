CREATE TYPE "ComparisonResultKind" AS ENUM ('MODEL', 'SYNTHESIS');

ALTER TABLE "comparison_results"
ADD COLUMN "kind" "ComparisonResultKind" NOT NULL DEFAULT 'MODEL';
