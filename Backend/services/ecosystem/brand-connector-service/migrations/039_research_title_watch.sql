-- Title watch: the titles of outperforming videos, so a change of title can be shown with the views before and after.
-- Run after 038. Public YouTube data is deleted within 30 days (the service purges older rows).
BEGIN;
CREATE TABLE brand.media_research_title_watch (
    video_id VARCHAR(20) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    old_title VARCHAR(200),
    channel VARCHAR(200) NOT NULL,
    region VARCHAR(2) NOT NULL,
    keyword VARCHAR(100) NOT NULL,
    views BIGINT NOT NULL,
    views_at_change BIGINT,
    changed_at TIMESTAMPTZ,
    first_seen TIMESTAMPTZ NOT NULL,
    checked_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
COMMIT;
