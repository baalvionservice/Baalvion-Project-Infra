-- 0038_newsletter_subscriptions.sql — opt-in weekly newsletter. A member is subscribed only
-- after turning it on from their own profile; the unsubscribe token lets one link switch it off.

CREATE TABLE IF NOT EXISTS legal.newsletter_subscriptions (
    user_id            TEXT PRIMARY KEY,
    email              VARCHAR(255) NOT NULL,
    first_name         VARCHAR(120),
    unsubscribe_token  VARCHAR(64) NOT NULL UNIQUE,
    subscribed         BOOLEAN NOT NULL DEFAULT TRUE,
    subscribed_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    unsubscribed_at    TIMESTAMPTZ,
    last_sent_at       TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_newsletter_due ON legal.newsletter_subscriptions (subscribed, last_sent_at);
