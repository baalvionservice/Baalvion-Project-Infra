BEGIN;
ALTER TABLE brand.media_channels ADD COLUMN invited_at TIMESTAMPTZ, ADD COLUMN terms_accepted_at TIMESTAMPTZ;
ALTER TABLE brand.media_earnings ADD COLUMN funds_reference VARCHAR(120), ADD COLUMN funds_confirmed_by VARCHAR(64);
CREATE TABLE brand.media_privacy_requests (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    email VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'open',
    due_at TIMESTAMPTZ NOT NULL,
    outcome VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
COMMIT;
