-- The paid cloud pass's quality-retention store (privacy policy "Your Files"):
-- the input a cloud generation ran on is kept at most 7 days when the
-- visitor's switch beside the upload control is on (the default), then
-- deleted by purgeExpiredGenerations. A pass with the switch off stores
-- nothing here; the site keeps only an anonymous summary of the job.
CREATE TABLE IF NOT EXISTS generations (
  id TEXT PRIMARY KEY,
  account_email TEXT NOT NULL,
  input_text TEXT NOT NULL,
  mode TEXT,
  created_at TEXT NOT NULL,
  purge_after INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_generations_purge ON generations (purge_after);
