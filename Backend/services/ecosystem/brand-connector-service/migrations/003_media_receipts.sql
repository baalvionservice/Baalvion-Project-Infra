BEGIN;
CREATE TABLE brand.media_receipts (
    id SERIAL PRIMARY KEY,
    period VARCHAR(7) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    amount_minor BIGINT NOT NULL,
    bank_reference VARCHAR(120) NOT NULL UNIQUE,
    bank_currency VARCHAR(3),
    bank_amount_minor BIGINT,
    recorded_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);
CREATE TRIGGER media_receipts_immutable BEFORE UPDATE OR DELETE ON brand.media_receipts
    FOR EACH ROW EXECUTE FUNCTION brand.refuse_change();
COMMIT;
