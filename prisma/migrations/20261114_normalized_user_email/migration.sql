-- Normalize legacy email values before enforcing case-insensitive uniqueness.
-- Refuse migration when two existing accounts collapse to the same address;
-- operators must resolve those identities explicitly before retrying.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM users
    WHERE email IS NOT NULL
    GROUP BY lower(btrim(email))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot normalize user emails: duplicate case-insensitive addresses exist. Resolve duplicate accounts before retrying.';
  END IF;
END $$;

UPDATE users
SET email = lower(btrim(email))
WHERE email IS NOT NULL
  AND email <> lower(btrim(email));

CREATE UNIQUE INDEX "users_email_normalized_key"
  ON users (lower(btrim(email)))
  WHERE email IS NOT NULL;
