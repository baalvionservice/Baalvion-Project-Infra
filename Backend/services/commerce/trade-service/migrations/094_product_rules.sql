-- 094 — What each product needs to cross a border, with the official source of every rule.
--
-- One row is one rule for one product group (an HS code prefix) in one country, for either exporting
-- from it or importing into it: a document that must be filed, a licence, an inspection, a ban, a duty
-- note. Every rule names its source (a government page) and the date it was last checked against it.
-- Nothing here is invented: a rule is loaded from a reviewed data file (see scripts/load-product-rules.js)
-- and only rows with status 'verified' are ever shown on an order.
--
-- This is shared reference data, not one organisation's data, so there is no organisation column and the
-- only policy lets any connection read verified rows. Nothing but the loader script writes to it.

CREATE TABLE IF NOT EXISTS tradeops.product_rules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    hs_prefix text NOT NULL CHECK (hs_prefix ~ '^[0-9]{4,10}$'),
    country char(2) NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
    direction text NOT NULL CHECK (direction IN ('export','import')),
    kind text NOT NULL CHECK (kind IN ('document','licence','inspection','restriction','duty','note')),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 160),
    detail text NOT NULL CHECK (length(btrim(detail)) BETWEEN 3 AND 1200),
    document_type text,
    source_name text NOT NULL CHECK (length(btrim(source_name)) BETWEEN 3 AND 160),
    source_url text NOT NULL CHECK (source_url ~ '^https://'),
    checked_on date NOT NULL,
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','verified','retired')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_product_rules UNIQUE (hs_prefix, country, direction, kind, title)
);

CREATE INDEX IF NOT EXISTS idx_product_rules_lookup ON tradeops.product_rules (country, direction, hs_prefix) WHERE status = 'verified';

ALTER TABLE tradeops.product_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE tradeops.product_rules FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_rules_read ON tradeops.product_rules;
CREATE POLICY product_rules_read ON tradeops.product_rules FOR SELECT USING (status = 'verified');
