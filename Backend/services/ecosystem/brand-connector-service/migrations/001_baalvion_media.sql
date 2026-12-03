-- Baalvion Media tables. Run once against an empty set of these tables, before first start.
-- Generated from the models with pg_dump; the protections at the end are hand-written.
BEGIN;
CREATE SCHEMA IF NOT EXISTS brand;
CREATE TABLE brand.audit_events (
    id integer NOT NULL,
    actor_id character varying(64) NOT NULL,
    actor_role character varying(40) NOT NULL,
    action character varying(60) NOT NULL,
    target_type character varying(40) NOT NULL,
    target_id character varying(64) NOT NULL,
    before jsonb,
    after jsonb,
    note character varying(500),
    created_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.audit_events_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.audit_events_id_seq OWNED BY brand.audit_events.id;
CREATE TABLE brand.enquiries (
    id integer NOT NULL,
    type character varying(20) NOT NULL,
    name character varying(120) NOT NULL,
    email character varying(255) NOT NULL,
    channel_url character varying(500),
    audience_size integer,
    topic character varying(120),
    message text,
    status character varying(20) DEFAULT 'new'::character varying NOT NULL,
    reviewed_by character varying(64),
    reviewed_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.enquiries_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.enquiries_id_seq OWNED BY brand.enquiries.id;
CREATE TABLE brand.media_assets (
    id integer NOT NULL,
    creator_id integer NOT NULL,
    title character varying(160) NOT NULL,
    kind character varying(20) NOT NULL,
    reference_url character varying(500) NOT NULL,
    ownership_note character varying(1000) NOT NULL,
    status character varying(30) DEFAULT 'declared'::character varying NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_assets_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_assets_id_seq OWNED BY brand.media_assets.id;
CREATE TABLE brand.media_brands (
    id integer NOT NULL,
    user_id character varying(64) NOT NULL,
    company_name character varying(160) NOT NULL,
    website character varying(500) NOT NULL,
    contact_name character varying(120) NOT NULL,
    email character varying(255) NOT NULL,
    country character varying(2),
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_brands_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_brands_id_seq OWNED BY brand.media_brands.id;
CREATE TABLE brand.media_briefs (
    id integer NOT NULL,
    brand_id integer NOT NULL,
    title character varying(160) NOT NULL,
    goals character varying(2000) NOT NULL,
    deliverables character varying(2000) NOT NULL,
    usage_rights character varying(1000) NOT NULL,
    cancellation_terms character varying(1000) NOT NULL,
    budget numeric(14,2) NOT NULL,
    currency character varying(3) NOT NULL,
    deadline date NOT NULL,
    status character varying(20) DEFAULT 'submitted'::character varying NOT NULL,
    review_note character varying(500),
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_briefs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_briefs_id_seq OWNED BY brand.media_briefs.id;
CREATE TABLE brand.media_cases (
    id integer NOT NULL,
    creator_id integer NOT NULL,
    kind character varying(30) NOT NULL,
    content_url character varying(500) NOT NULL,
    description character varying(2000) NOT NULL,
    deadline date,
    status character varying(30) DEFAULT 'open'::character varying NOT NULL,
    staff_note character varying(2000),
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_cases_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_cases_id_seq OWNED BY brand.media_cases.id;
CREATE TABLE brand.media_channels (
    id integer NOT NULL,
    creator_id integer NOT NULL,
    platform character varying(20) NOT NULL,
    external_id character varying(100) NOT NULL,
    url character varying(500) NOT NULL,
    verification_code character varying(40) NOT NULL,
    verified_at timestamp with time zone,
    network_status character varying(30) DEFAULT 'none'::character varying NOT NULL,
    revenue_share_bps integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_channels_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_channels_id_seq OWNED BY brand.media_channels.id;
CREATE TABLE brand.media_contracts (
    id integer NOT NULL,
    creator_id integer NOT NULL,
    title character varying(160) NOT NULL,
    body text NOT NULL,
    content_hash character varying(64) NOT NULL,
    status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    accepted_name character varying(120),
    accepted_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_contracts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_contracts_id_seq OWNED BY brand.media_contracts.id;
CREATE TABLE brand.media_creators (
    id integer NOT NULL,
    user_id character varying(64),
    enquiry_id integer,
    display_name character varying(120) NOT NULL,
    email character varying(255) NOT NULL,
    channel_url character varying(500) NOT NULL,
    niche character varying(60),
    country character varying(2),
    bio character varying(1000),
    relationship character varying(20) DEFAULT 'independent'::character varying NOT NULL,
    status character varying(20) DEFAULT 'applied'::character varying NOT NULL,
    manager_user_id character varying(64),
    listed_consent boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_creators_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_creators_id_seq OWNED BY brand.media_creators.id;
CREATE TABLE brand.media_deliverables (
    id integer NOT NULL,
    invite_id integer NOT NULL,
    link character varying(500) NOT NULL,
    notes character varying(1000),
    status character varying(20) DEFAULT 'submitted'::character varying NOT NULL,
    feedback character varying(1000),
    reviewed_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_deliverables_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_deliverables_id_seq OWNED BY brand.media_deliverables.id;
CREATE TABLE brand.media_earnings (
    id integer NOT NULL,
    creator_id integer NOT NULL,
    source character varying(20) NOT NULL,
    reference character varying(120) NOT NULL,
    currency character varying(3) NOT NULL,
    gross_minor bigint NOT NULL,
    commission_bps integer NOT NULL,
    commission_minor bigint NOT NULL,
    net_minor bigint NOT NULL,
    batch_id integer,
    created_by character varying(64) NOT NULL,
    created_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_earnings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_earnings_id_seq OWNED BY brand.media_earnings.id;
CREATE TABLE brand.media_invites (
    id integer NOT NULL,
    brief_id integer NOT NULL,
    creator_id integer NOT NULL,
    fee numeric(14,2) NOT NULL,
    status character varying(20) DEFAULT 'invited'::character varying NOT NULL,
    responded_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_invites_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_invites_id_seq OWNED BY brand.media_invites.id;
CREATE TABLE brand.media_outbox (
    id integer NOT NULL,
    to_email character varying(255) NOT NULL,
    subject character varying(200) NOT NULL,
    body character varying(1000) NOT NULL,
    status character varying(20) DEFAULT 'recorded'::character varying NOT NULL,
    created_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_outbox_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_outbox_id_seq OWNED BY brand.media_outbox.id;
CREATE TABLE brand.media_payout_batches (
    id integer NOT NULL,
    currency character varying(3) NOT NULL,
    total_minor bigint NOT NULL,
    status character varying(30) DEFAULT 'prepared'::character varying NOT NULL,
    prepared_by character varying(64) NOT NULL,
    approved_by character varying(64),
    payment_reference character varying(200),
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_payout_batches_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_payout_batches_id_seq OWNED BY brand.media_payout_batches.id;
CREATE TABLE brand.media_ticket_messages (
    id integer NOT NULL,
    ticket_id integer NOT NULL,
    from_staff boolean NOT NULL,
    author_id character varying(64) NOT NULL,
    internal boolean DEFAULT false NOT NULL,
    body character varying(4000) NOT NULL,
    created_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_ticket_messages_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_ticket_messages_id_seq OWNED BY brand.media_ticket_messages.id;
CREATE TABLE brand.media_tickets (
    id integer NOT NULL,
    user_id character varying(64) NOT NULL,
    email character varying(255) NOT NULL,
    subject character varying(160) NOT NULL,
    category character varying(30) NOT NULL,
    status character varying(20) DEFAULT 'open'::character varying NOT NULL,
    priority character varying(10) DEFAULT 'normal'::character varying NOT NULL,
    assignee_id character varying(64),
    due_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.media_tickets_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.media_tickets_id_seq OWNED BY brand.media_tickets.id;
CREATE TABLE brand.staff_members (
    id integer NOT NULL,
    user_id character varying(64) NOT NULL,
    display_name character varying(120) NOT NULL,
    role character varying(40) NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone NOT NULL
);
CREATE SEQUENCE brand.staff_members_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE brand.staff_members_id_seq OWNED BY brand.staff_members.id;
ALTER TABLE ONLY brand.audit_events ALTER COLUMN id SET DEFAULT nextval('brand.audit_events_id_seq'::regclass);
ALTER TABLE ONLY brand.enquiries ALTER COLUMN id SET DEFAULT nextval('brand.enquiries_id_seq'::regclass);
ALTER TABLE ONLY brand.media_assets ALTER COLUMN id SET DEFAULT nextval('brand.media_assets_id_seq'::regclass);
ALTER TABLE ONLY brand.media_brands ALTER COLUMN id SET DEFAULT nextval('brand.media_brands_id_seq'::regclass);
ALTER TABLE ONLY brand.media_briefs ALTER COLUMN id SET DEFAULT nextval('brand.media_briefs_id_seq'::regclass);
ALTER TABLE ONLY brand.media_cases ALTER COLUMN id SET DEFAULT nextval('brand.media_cases_id_seq'::regclass);
ALTER TABLE ONLY brand.media_channels ALTER COLUMN id SET DEFAULT nextval('brand.media_channels_id_seq'::regclass);
ALTER TABLE ONLY brand.media_contracts ALTER COLUMN id SET DEFAULT nextval('brand.media_contracts_id_seq'::regclass);
ALTER TABLE ONLY brand.media_creators ALTER COLUMN id SET DEFAULT nextval('brand.media_creators_id_seq'::regclass);
ALTER TABLE ONLY brand.media_deliverables ALTER COLUMN id SET DEFAULT nextval('brand.media_deliverables_id_seq'::regclass);
ALTER TABLE ONLY brand.media_earnings ALTER COLUMN id SET DEFAULT nextval('brand.media_earnings_id_seq'::regclass);
ALTER TABLE ONLY brand.media_invites ALTER COLUMN id SET DEFAULT nextval('brand.media_invites_id_seq'::regclass);
ALTER TABLE ONLY brand.media_outbox ALTER COLUMN id SET DEFAULT nextval('brand.media_outbox_id_seq'::regclass);
ALTER TABLE ONLY brand.media_payout_batches ALTER COLUMN id SET DEFAULT nextval('brand.media_payout_batches_id_seq'::regclass);
ALTER TABLE ONLY brand.media_ticket_messages ALTER COLUMN id SET DEFAULT nextval('brand.media_ticket_messages_id_seq'::regclass);
ALTER TABLE ONLY brand.media_tickets ALTER COLUMN id SET DEFAULT nextval('brand.media_tickets_id_seq'::regclass);
ALTER TABLE ONLY brand.staff_members ALTER COLUMN id SET DEFAULT nextval('brand.staff_members_id_seq'::regclass);
ALTER TABLE ONLY brand.audit_events
    ADD CONSTRAINT audit_events_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.enquiries
    ADD CONSTRAINT enquiries_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_assets
    ADD CONSTRAINT media_assets_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_brands
    ADD CONSTRAINT media_brands_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_brands
    ADD CONSTRAINT media_brands_user_id_key UNIQUE (user_id);
ALTER TABLE ONLY brand.media_briefs
    ADD CONSTRAINT media_briefs_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_cases
    ADD CONSTRAINT media_cases_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_channels
    ADD CONSTRAINT media_channels_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_contracts
    ADD CONSTRAINT media_contracts_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_creators
    ADD CONSTRAINT media_creators_enquiry_id_key UNIQUE (enquiry_id);
ALTER TABLE ONLY brand.media_creators
    ADD CONSTRAINT media_creators_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_creators
    ADD CONSTRAINT media_creators_user_id_key UNIQUE (user_id);
ALTER TABLE ONLY brand.media_deliverables
    ADD CONSTRAINT media_deliverables_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_earnings
    ADD CONSTRAINT media_earnings_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_invites
    ADD CONSTRAINT media_invites_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_outbox
    ADD CONSTRAINT media_outbox_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_payout_batches
    ADD CONSTRAINT media_payout_batches_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_ticket_messages
    ADD CONSTRAINT media_ticket_messages_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.media_tickets
    ADD CONSTRAINT media_tickets_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.staff_members
    ADD CONSTRAINT staff_members_pkey PRIMARY KEY (id);
ALTER TABLE ONLY brand.staff_members
    ADD CONSTRAINT staff_members_user_id_key UNIQUE (user_id);
CREATE UNIQUE INDEX media_channels_platform_external_id ON brand.media_channels USING btree (platform, external_id);
CREATE UNIQUE INDEX media_earnings_source_reference_creator_id ON brand.media_earnings USING btree (source, reference, creator_id);
CREATE UNIQUE INDEX media_invites_brief_id_creator_id ON brand.media_invites USING btree (brief_id, creator_id);

-- The audit log and the earnings ledger are history: no edits, no deletes.
CREATE OR REPLACE FUNCTION brand.refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% rows cannot be changed or deleted', TG_TABLE_NAME; END $$;

CREATE TRIGGER audit_events_immutable BEFORE UPDATE OR DELETE ON brand.audit_events
  FOR EACH ROW EXECUTE FUNCTION brand.refuse_change();
CREATE TRIGGER media_earnings_no_delete BEFORE DELETE ON brand.media_earnings
  FOR EACH ROW EXECUTE FUNCTION brand.refuse_change();
-- Only the payout batch a row belongs to may change.
CREATE TRIGGER media_earnings_immutable BEFORE UPDATE OF creator_id, source, reference, currency, gross_minor, commission_bps, commission_minor, net_minor, created_by ON brand.media_earnings
  FOR EACH ROW EXECUTE FUNCTION brand.refuse_change();

COMMIT;
