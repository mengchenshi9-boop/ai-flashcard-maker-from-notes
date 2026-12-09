-- Cloud generation records (metadata only, never note text) and the
-- cancel-at-period-end flag the billing page reads.
ALTER TABLE subscription_status ADD COLUMN cancel_at_period_end INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS cloud_generations (
  generation_id TEXT PRIMARY KEY,
  account_email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  input_chars INTEGER NOT NULL,
  card_count INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cloud_generations_email ON cloud_generations (account_email, created_at);
