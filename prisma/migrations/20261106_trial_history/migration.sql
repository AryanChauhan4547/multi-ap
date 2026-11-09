-- Preserve a user's trial history so expired, canceled, or replaced records
-- cannot be used to obtain another free trial.
ALTER TABLE "users" ADD COLUMN "trial_started_at" TIMESTAMP(3);

-- Preserve trial history from databases created before this column existed.
UPDATE "users" AS u
SET "trial_started_at" = prior_trial."first_trial_at"
FROM (
  SELECT s."user_id", MIN(s."created_at") AS "first_trial_at"
  FROM "subscriptions" AS s
  INNER JOIN "subscription_plans" AS p ON p."id" = s."plan_id"
  WHERE p."key" = 'free-trial'
  GROUP BY s."user_id"
) AS prior_trial
WHERE u."id" = prior_trial."user_id";

CREATE INDEX "users_trial_started_at_idx" ON "users"("trial_started_at");
