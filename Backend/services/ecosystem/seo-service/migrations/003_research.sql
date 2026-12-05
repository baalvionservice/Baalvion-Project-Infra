-- Keywords the team follows.
CREATE TABLE keywords (
    site_id        uuid NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
    keyword        text NOT NULL,
    search_volume  integer,
    cpc            real,
    competition    text,
    volume_at      timestamptz,
    added_at       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (site_id, keyword)
);

-- One reading per followed keyword per Search Console fetch day.
CREATE TABLE keyword_ranks (
    site_id      uuid NOT NULL,
    keyword      text NOT NULL,
    day          date NOT NULL DEFAULT current_date,
    position     real NOT NULL,
    clicks       integer NOT NULL,
    impressions  integer NOT NULL,
    PRIMARY KEY (site_id, keyword, day),
    FOREIGN KEY (site_id, keyword) REFERENCES keywords ON DELETE CASCADE
);

-- Calls to services that charge money, so a day's spending has a ceiling.
CREATE TABLE api_usage (
    day       date NOT NULL DEFAULT current_date,
    provider  text NOT NULL,
    calls     integer NOT NULL DEFAULT 0,
    PRIMARY KEY (day, provider)
);
