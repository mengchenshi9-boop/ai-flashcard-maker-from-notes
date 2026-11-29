-- AI Flashcard Maker From Notes — initial schema.
-- Sessions (Google sign-in), per-period usage metering, the contact form's
-- stored messages, and the subscription tier a paid buyer's webhook writes.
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
