BEGIN;
CREATE TABLE brand.media_brand_members (
    id SERIAL PRIMARY KEY, brand_id INTEGER NOT NULL, user_id VARCHAR(64) UNIQUE, label VARCHAR(120) NOT NULL,
    role VARCHAR(10) NOT NULL, code_hash VARCHAR(64), expires_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX ON brand.media_brand_members (brand_id);
CREATE INDEX ON brand.media_brand_members (code_hash);
CREATE TABLE brand.media_shortlists (
    id SERIAL PRIMARY KEY, brand_id INTEGER NOT NULL, creator_id INTEGER NOT NULL, created_at TIMESTAMPTZ NOT NULL, UNIQUE (brand_id, creator_id)
);
CREATE TABLE brand.media_messages (
    id SERIAL PRIMARY KEY, invite_id INTEGER NOT NULL, side VARCHAR(10) NOT NULL, author_id VARCHAR(64) NOT NULL,
    body VARCHAR(2000) NOT NULL, created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX ON brand.media_messages (invite_id, id);
CREATE TABLE brand.media_referrals (
    id SERIAL PRIMARY KEY, referrer_creator_id INTEGER NOT NULL, referred_creator_id INTEGER NOT NULL UNIQUE, created_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE brand.media_lessons (
    id SERIAL PRIMARY KEY, creator_id INTEGER NOT NULL, slug VARCHAR(80) NOT NULL, created_at TIMESTAMPTZ NOT NULL, UNIQUE (creator_id, slug)
);
COMMIT;
