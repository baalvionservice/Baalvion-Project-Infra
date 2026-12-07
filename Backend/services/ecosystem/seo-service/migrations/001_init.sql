CREATE TABLE members (
    user_id    text PRIMARY KEY,
    email      text NOT NULL,
    role       text NOT NULL CHECK (role IN ('admin', 'member', 'viewer')),
    active     boolean NOT NULL DEFAULT true,
    joined_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE invitations (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email       text NOT NULL,
    role        text NOT NULL CHECK (role IN ('admin', 'member', 'viewer')),
    token_hash  text NOT NULL UNIQUE,
    created_by  text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    expires_at  timestamptz NOT NULL,
    used_at     timestamptz
);

CREATE TABLE sites (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name              text NOT NULL,
    url               text NOT NULL UNIQUE,
    gsc_property      text,
    ga4_property_id   text,
    max_pages         integer NOT NULL DEFAULT 50 CHECK (max_pages BETWEEN 1 AND 500),
    audit_every_days  integer CHECK (audit_every_days BETWEEN 1 AND 90),
    created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audits (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id        uuid NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
    status         text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
    requested_by   text,
    pages_checked  integer,
    clean_pages    integer,
    complete       boolean,
    found          integer,
    resolved       integer,
    error          text,
    created_at     timestamptz NOT NULL DEFAULT now(),
    started_at     timestamptz,
    finished_at    timestamptz
);
-- One audit per site at a time.
CREATE UNIQUE INDEX audits_one_active ON audits (site_id) WHERE status IN ('queued', 'running');
CREATE INDEX audits_site ON audits (site_id, created_at DESC);

CREATE TABLE issues (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id        uuid NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
    check_id       text NOT NULL,
    url            text NOT NULL,
    subject        text NOT NULL DEFAULT '',
    severity       text NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    message        text NOT NULL,
    evidence       text NOT NULL DEFAULT '',
    status         text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fixed', 'ignored')),
    assignee_id    text REFERENCES members (user_id) ON DELETE SET NULL,
    first_seen_at  timestamptz NOT NULL DEFAULT now(),
    last_seen_at   timestamptz NOT NULL DEFAULT now(),
    last_audit_id  uuid REFERENCES audits (id) ON DELETE SET NULL,
    UNIQUE (site_id, check_id, url, subject)
);
CREATE INDEX issues_list ON issues (site_id, status, severity);

CREATE TABLE issue_events (
    id          bigserial PRIMARY KEY,
    issue_id    uuid NOT NULL REFERENCES issues (id) ON DELETE CASCADE,
    actor       text NOT NULL,
    kind        text NOT NULL CHECK (kind IN ('comment', 'status', 'assigned')),
    body        text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX issue_events_issue ON issue_events (issue_id, id);

CREATE TABLE search_daily (
    site_id      uuid NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
    day          date NOT NULL,
    clicks       integer NOT NULL,
    impressions  integer NOT NULL,
    position     real NOT NULL,
    PRIMARY KEY (site_id, day)
);

CREATE TABLE traffic_daily (
    site_id   uuid NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
    day       date NOT NULL,
    sessions  integer NOT NULL,
    users     integer NOT NULL,
    views     integer NOT NULL,
    PRIMARY KEY (site_id, day)
);

-- Latest answer from each Google report: top queries, top pages, channels, page speed.
CREATE TABLE snapshots (
    site_id     uuid NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
    kind        text NOT NULL,
    data        jsonb NOT NULL,
    fetched_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (site_id, kind)
);
