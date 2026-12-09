-- Conversions: decks produced by POST /api/convert, kept 7 days
-- (the retention the tool states) and then deleted.
CREATE TABLE IF NOT EXISTS conversions (
  id TEXT PRIMARY KEY,
  account_email TEXT NOT NULL,
  deck_name TEXT NOT NULL DEFAULT '',
  source_text TEXT NOT NULL,
  cards_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_conversions_email_created ON conversions (account_email, created_at);
CREATE INDEX IF NOT EXISTS idx_conversions_expires ON conversions (expires_at);
