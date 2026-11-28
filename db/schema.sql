-- AI Flashcard Maker From Notes — the full schema in one file, for tools that
-- provision an empty D1 in one shot. This mirrors migrations/0001_init.sql and
-- migrations/0002_events.sql exactly; the migrations/ files remain the record
-- applied to the real preview and production databases.
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  account_email TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS usage_counts (
  id TEXT PRIMARY KEY,
  account_email TEXT,
  visitor_id TEXT,
  route TEXT,
  period TEXT,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_usage_account_period ON usage_counts (account_email, period);
CREATE INDEX IF NOT EXISTS idx_usage_visitor_period ON usage_counts (visitor_id, period);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  message TEXT NOT NULL,
  email TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS subscription_status (
  account_email TEXT PRIMARY KEY,
  tier TEXT NOT NULL,
  period_end INTEGER
);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_time ON shipsite_events (occurred_at);
