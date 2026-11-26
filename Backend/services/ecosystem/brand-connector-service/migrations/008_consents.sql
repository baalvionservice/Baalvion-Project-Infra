BEGIN;
CREATE TABLE brand.media_consents (
    id SERIAL PRIMARY KEY, user_id VARCHAR(64) NOT NULL, version VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL, UNIQUE (user_id, version)
);
COMMIT;
