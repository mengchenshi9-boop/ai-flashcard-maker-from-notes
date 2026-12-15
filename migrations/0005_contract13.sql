-- Pricing contract 1.3 (Pro $4.99/mo and $47.99/yr; Studio $7.99/mo and
-- $79.99/yr): provider_purchases learns which contract each grant was bought
-- under and how much it charged. Rows written before this migration keep the
-- allowances they bought (pre-contract Pro sold at $6/$59 with 200 cloud
-- generations a month; the Exam Pass was a one-time 30-day Pro).
ALTER TABLE provider_purchases ADD COLUMN amount_usd REAL;
ALTER TABLE provider_purchases ADD COLUMN contract TEXT NOT NULL DEFAULT 'pre-1.3';
UPDATE provider_purchases SET amount_usd = CASE tier
  WHEN 'exam-pass' THEN 4.99
  WHEN 'pro-annual' THEN 59
  WHEN 'pro' THEN CASE period WHEN 'annual' THEN 59 ELSE 6 END
  ELSE NULL END
WHERE amount_usd IS NULL;
