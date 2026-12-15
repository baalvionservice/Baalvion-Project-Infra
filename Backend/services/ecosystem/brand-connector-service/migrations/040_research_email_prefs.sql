-- Weekly summary email: strictly opt-in. Nobody is mailed unless weekly_summary is true, which only the person can switch on.
-- Run after 039. The sign-in email is stored at opt-in because the weekly job has no sign-in token.
BEGIN;
CREATE TABLE brand.media_research_email_prefs (
    user_id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(254),
    weekly_summary BOOLEAN NOT NULL DEFAULT FALSE,
    consented_at TIMESTAMPTZ,
    unsubscribe_token VARCHAR(64) NOT NULL UNIQUE,
    last_sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
COMMIT;
