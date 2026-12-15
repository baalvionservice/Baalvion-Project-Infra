-- Visit streak: one row per person per day they opened the research site signed in. Only the last 90 days are kept (the service purges older rows).
-- Run after 040.
BEGIN;
CREATE TABLE brand.media_research_visits (
    user_id VARCHAR(64) NOT NULL,
    day DATE NOT NULL,
    PRIMARY KEY (user_id, day)
);
COMMIT;
