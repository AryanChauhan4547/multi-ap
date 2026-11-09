ALTER TABLE "comparison_results" ADD COLUMN "user_rating" INTEGER;

ALTER TABLE "comparison_results" ADD CONSTRAINT "comparison_results_user_rating_check" CHECK ("user_rating" IS NULL OR ("user_rating" >= 1 AND "user_rating" <= 5));
