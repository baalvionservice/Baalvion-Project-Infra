-- Creator business tools (self-recorded deals, invoices, payments) and the public media kit with its enquiry inbox. Run after 021.
BEGIN;
CREATE TABLE brand.media_research_business (
    user_id VARCHAR(64) PRIMARY KEY,
    legal_name VARCHAR(160),
    address VARCHAR(500),
    tax_id VARCHAR(60),
    payment_instructions VARCHAR(600),
    default_currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    next_invoice_no INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE brand.media_research_deals (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    brand_name VARCHAR(160) NOT NULL,
    title VARCHAR(200) NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'lead',
    currency VARCHAR(3) NOT NULL,
    fee_minor BIGINT,
    source VARCHAR(16) NOT NULL DEFAULT 'manual',
    source_ref VARCHAR(40),
    due_on DATE,
    deliverables JSONB NOT NULL DEFAULT '[]',
    notes VARCHAR(3000),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_deals_user ON brand.media_research_deals (user_id, status);
CREATE UNIQUE INDEX media_research_deals_source ON brand.media_research_deals (user_id, source, source_ref) WHERE source_ref IS NOT NULL;
CREATE TABLE brand.media_research_invoices (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    deal_id INTEGER,
    number VARCHAR(20) NOT NULL,
    client_name VARCHAR(160) NOT NULL,
    client_address VARCHAR(500),
    currency VARCHAR(3) NOT NULL,
    lines JSONB NOT NULL,
    tax_label VARCHAR(30),
    tax_bps INTEGER NOT NULL DEFAULT 0,
    subtotal_minor BIGINT NOT NULL,
    tax_minor BIGINT NOT NULL,
    total_minor BIGINT NOT NULL,
    issue_on DATE NOT NULL,
    due_on DATE,
    status VARCHAR(8) NOT NULL DEFAULT 'draft',
    notes VARCHAR(1000),
    seller JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX media_research_invoices_number ON brand.media_research_invoices (user_id, number);
CREATE TABLE brand.media_research_payments (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    deal_id INTEGER,
    invoice_id INTEGER,
    amount_minor BIGINT NOT NULL,
    currency VARCHAR(3) NOT NULL,
    received_on DATE NOT NULL,
    method VARCHAR(40),
    reference VARCHAR(80),
    note VARCHAR(300),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_payments_user ON brand.media_research_payments (user_id, received_on);
CREATE TABLE brand.media_research_kits (
    user_id VARCHAR(64) PRIMARY KEY,
    handle VARCHAR(30) NOT NULL UNIQUE,
    published BOOLEAN NOT NULL DEFAULT FALSE,
    display_name VARCHAR(80) NOT NULL,
    tagline VARCHAR(140),
    bio VARCHAR(1500),
    country VARCHAR(2),
    languages JSONB NOT NULL DEFAULT '[]',
    categories JSONB NOT NULL DEFAULT '[]',
    availability VARCHAR(8) NOT NULL DEFAULT 'open',
    links JSONB NOT NULL DEFAULT '[]',
    past_work JSONB NOT NULL DEFAULT '[]',
    rates JSONB NOT NULL DEFAULT '[]',
    show_connections JSONB NOT NULL DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE brand.media_research_kit_enquiries (
    id SERIAL PRIMARY KEY,
    kit_user_id VARCHAR(64) NOT NULL,
    from_name VARCHAR(100) NOT NULL,
    from_email VARCHAR(254) NOT NULL,
    company VARCHAR(120),
    budget_note VARCHAR(120),
    message VARCHAR(2000) NOT NULL,
    status VARCHAR(8) NOT NULL DEFAULT 'new',
    ip_hash VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX media_research_kit_enquiries_kit ON brand.media_research_kit_enquiries (kit_user_id, created_at DESC);
COMMIT;
