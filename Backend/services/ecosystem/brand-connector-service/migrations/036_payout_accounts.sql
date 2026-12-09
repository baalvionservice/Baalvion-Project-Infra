-- Where each creator wants to be paid. Run after 035.
-- Account numbers and tax IDs are encrypted by the service before they are stored (MEDIA_PAYOUT_KEY);
-- the database only ever holds the sealed text and a masked summary.
BEGIN;

CREATE TABLE IF NOT EXISTS brand.media_payout_accounts (
    id SERIAL PRIMARY KEY,
    creator_id INTEGER NOT NULL UNIQUE REFERENCES brand.media_creators (id) ON DELETE CASCADE,
    method VARCHAR(20) NOT NULL CHECK (method IN ('bank_in', 'upi', 'bank_intl', 'paypal')),
    holder_name VARCHAR(120) NOT NULL,
    country VARCHAR(2) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    details_sealed TEXT NOT NULL,
    summary VARCHAR(200) NOT NULL,
    tax_id_sealed TEXT,
    tax_id_summary VARCHAR(40),
    -- Any change by the creator puts the account back to 'to_check'.
    status VARCHAR(20) NOT NULL DEFAULT 'to_check' CHECK (status IN ('to_check', 'verified', 'rejected')),
    checked_by VARCHAR(64),
    checked_at TIMESTAMPTZ,
    check_note VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS media_payout_accounts_status ON brand.media_payout_accounts (status, updated_at DESC);

COMMIT;
