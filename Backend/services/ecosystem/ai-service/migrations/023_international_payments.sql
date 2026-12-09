-- Credit packs may also be sold in US dollars through PayPal. No price is filled in: a pack is
-- offered abroad only once finance sets one.
ALTER TABLE ai.credit_packs ADD COLUMN usd_price_minor bigint CHECK (usd_price_minor IS NULL OR usd_price_minor >= 100);
