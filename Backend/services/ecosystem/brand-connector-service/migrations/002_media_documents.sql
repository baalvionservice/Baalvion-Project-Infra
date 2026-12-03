BEGIN;
CREATE TABLE brand.media_documents (
    id SERIAL PRIMARY KEY,
    owner_user_id VARCHAR(64) NOT NULL,
    kind VARCHAR(20) NOT NULL,
    filename VARCHAR(160) NOT NULL,
    mime VARCHAR(40) NOT NULL,
    size INTEGER NOT NULL,
    storage_name VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);
COMMIT;
