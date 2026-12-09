-- Data protection: a user can erase their Baalvion AI data. The row survives (payments and the
-- credit ledger must be kept for accounting) but its link to the platform identity is cut, so a
-- later sign-in starts a fresh, unconnected account.
ALTER TABLE ai.users ADD COLUMN erased_at timestamptz;

-- Billing details a customer chooses to put on their receipts (business buyers need their
-- GSTIN on a tax invoice). Personal data: removed on erasure.
CREATE TABLE ai.billing_profiles (
    user_id    uuid PRIMARY KEY REFERENCES ai.users(id),
    legal_name text CHECK (legal_name IS NULL OR length(legal_name) <= 200),
    gstin      text CHECK (gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
    address    text CHECK (address IS NULL OR length(address) <= 500),
    state_code char(2) CHECK (state_code IS NULL OR state_code ~ '^[0-9]{2}$'),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Receipt numbers are sequential within an Indian financial year (April-March) and never reused.
-- Assigned once, the first time a receipt is issued, under a row lock on the year's counter.
CREATE TABLE ai.receipt_counters (
    fiscal_year text PRIMARY KEY CHECK (fiscal_year ~ '^[0-9]{4}-[0-9]{2}$'),
    last_number integer NOT NULL DEFAULT 0
);
ALTER TABLE ai.payments ADD COLUMN receipt_number text UNIQUE;
ALTER TABLE ai.payments ADD COLUMN receipt_issued_at timestamptz;
