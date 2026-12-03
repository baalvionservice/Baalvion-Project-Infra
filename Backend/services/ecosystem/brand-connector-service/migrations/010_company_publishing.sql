-- Company publishing: our own channels, publishing details and approval before release.
-- Run after 009. The service creates missing tables on boot but never adds columns, so run this first.
BEGIN;
CREATE TABLE brand.media_company_channels (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    platform VARCHAR(20) NOT NULL DEFAULT 'youtube',
    url VARCHAR(500),
    language VARCHAR(10),
    made_for_kids BOOLEAN,
    owner_staff_id INTEGER REFERENCES brand.staff_members (id),
    backup_staff_id INTEGER REFERENCES brand.staff_members (id),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE brand.media_productions
    ADD COLUMN company_channel_id INTEGER REFERENCES brand.media_company_channels (id),
    ADD COLUMN description VARCHAR(5000),
    ADD COLUMN tags VARCHAR(500),
    ADD COLUMN synthetic BOOLEAN,
    ADD COLUMN review_url VARCHAR(500),
    ADD COLUMN authors JSONB NOT NULL DEFAULT '[]',
    ADD COLUMN approved_at TIMESTAMPTZ,
    ADD COLUMN approved_by_staff_id INTEGER REFERENCES brand.staff_members (id);
CREATE INDEX media_productions_company_channel_id ON brand.media_productions (company_channel_id);
COMMIT;
