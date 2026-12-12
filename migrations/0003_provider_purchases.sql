-- PayPal selling: provider_purchases is the server-side record of each
-- PayPal subscription (backend/payments.mjs keeps it in step with
-- subscription_status through the signature-verified webhook). The plan ids
-- checkout charges with live in wrangler.toml (PAYMENT_PLAN_*), not here.
CREATE TABLE IF NOT EXISTS provider_purchases (
  provider_ref TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  account_email TEXT NOT NULL,
  tier TEXT NOT NULL,
  period TEXT NOT NULL,
  status TEXT NOT NULL,
  period_end INTEGER,
  updated_at TEXT NOT NULL
);
