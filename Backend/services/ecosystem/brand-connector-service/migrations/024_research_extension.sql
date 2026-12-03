-- Browser-extension pairing: single-use codes and revocable device tokens. Only hashes are stored. Run after 023.
BEGIN;
CREATE TABLE brand.media_research_extension_codes (
    code_hash CHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_extension_codes_user ON brand.media_research_extension_codes (user_id, created_at DESC);
CREATE TABLE brand.media_research_extension_tokens (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    label VARCHAR(60) NOT NULL,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_extension_tokens_user ON brand.media_research_extension_tokens (user_id);
COMMIT;
