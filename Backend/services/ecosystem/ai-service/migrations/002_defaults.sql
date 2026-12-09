-- Starting configuration. Every value here is editable from the admin console; the plan
-- prices are the owner's brief, the credit allotments and pack prices are proposals that
-- still need the owner's sign-off (see DEVELOPMENT_STATUS.md).

INSERT INTO ai.settings (key, value) VALUES
    -- One credit buys this much provider cost, in USD millionths. 5000 = $0.005.
    ('credit_cost_basis_usd_micros', '5000'),
    ('promotional_credit_valid_days', '30'),
    ('generation_enabled', 'true'),
    ('signup_open', 'true');

INSERT INTO ai.plans (code, name, price_minor, currency, billing_interval, monthly_credits, features, sort_order) VALUES
    ('free',     'Free',     0,      'INR', 'none',  30,   '["30 credits every month", "Every available model", "Generation history", "Developer API access"]', 0),
    ('creator',  'Creator',  49900,  'INR', 'month', 600,  '["600 credits every month", "Every available model", "Projects and history", "Developer API access"]', 1),
    ('pro',      'Pro',      149900, 'INR', 'month', 2000, '["2,000 credits every month", "Everything in Creator"]', 2),
    ('business', 'Business', 499900, 'INR', 'month', 7000, '["7,000 credits every month", "Everything in Pro"]', 3);

INSERT INTO ai.plans (code, name, price_minor, currency, billing_interval, monthly_credits, features, is_public, sort_order) VALUES
    ('enterprise', 'Enterprise', 0, 'INR', 'none', 0, '["Volume pricing", "Contracted terms", "Talk to us"]', true, 4);

INSERT INTO ai.credit_packs (code, name, credits, price_minor, currency, valid_days, sort_order) VALUES
    ('pack_500',  '500 credits',  500,  29900,  'INR', 365, 0),
    ('pack_2000', '2,000 credits', 2000, 99900,  'INR', 365, 1),
    ('pack_6000', '6,000 credits', 6000, 269900, 'INR', 365, 2);

INSERT INTO ai.provider_settings (provider, enabled, max_inflight) VALUES ('fal', true, 20);
