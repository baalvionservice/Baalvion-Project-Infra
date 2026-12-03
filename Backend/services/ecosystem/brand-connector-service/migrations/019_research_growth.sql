-- Pro-access ledger (trial, referral, coupon, admin), referral codes and claims, coupons, and staff-editable settings. Run after 018.
BEGIN;
CREATE TABLE brand.media_research_settings (
    key VARCHAR(60) PRIMARY KEY,
    value JSONB NOT NULL,
    updated_by VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
-- Accounts that already used research before this date do not get the new-account trial.
INSERT INTO brand.media_research_settings (key, value, created_at, updated_at)
VALUES ('trial_enabled_from', to_jsonb(to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), now(), now());

CREATE TABLE brand.media_research_trial_claims (
    user_id VARCHAR(64) PRIMARY KEY,
    ip_hash VARCHAR(64),
    outcome VARCHAR(30) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_trial_claims_ip ON brand.media_research_trial_claims (ip_hash, created_at);

CREATE TABLE brand.media_research_grants (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    source VARCHAR(12) NOT NULL,
    ref VARCHAR(80) NOT NULL,
    days INTEGER NOT NULL,
    requested_days INTEGER NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    note VARCHAR(200),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX media_research_grants_once ON brand.media_research_grants (user_id, source, ref);
CREATE INDEX media_research_grants_user ON brand.media_research_grants (user_id, ends_at);

CREATE TABLE brand.media_research_referral_codes (
    user_id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(12) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE brand.media_research_referrals (
    id SERIAL PRIMARY KEY,
    referrer_id VARCHAR(64) NOT NULL,
    referee_id VARCHAR(64) NOT NULL UNIQUE,
    code VARCHAR(12) NOT NULL,
    status VARCHAR(12) NOT NULL,
    reason VARCHAR(60),
    ip_hash VARCHAR(64),
    rewarded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_referrals_referrer ON brand.media_research_referrals (referrer_id, status);

CREATE TABLE brand.media_research_coupons (
    id SERIAL PRIMARY KEY,
    code VARCHAR(40) NOT NULL UNIQUE,
    kind VARCHAR(12) NOT NULL,
    value INTEGER NOT NULL,
    currency VARCHAR(3),
    audience VARCHAR(12) NOT NULL DEFAULT 'anyone',
    campaign VARCHAR(80),
    influencer VARCHAR(80),
    max_redemptions INTEGER,
    redeemed INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE brand.media_research_coupon_redemptions (
    id SERIAL PRIMARY KEY,
    coupon_id INTEGER NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    grant_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX media_research_coupon_once ON brand.media_research_coupon_redemptions (coupon_id, user_id);
CREATE INDEX media_research_coupon_user ON brand.media_research_coupon_redemptions (user_id);
COMMIT;
