-- Claude, for writing tasks. As for every provider, nothing may serve customers until someone
-- records written permission, and nothing is tested until internal testing is switched on.
INSERT INTO ai.providers (id, name, adapter, priority, enabled, max_inflight, timeout_ms, docs_url, pricing_url, auth_method, terms_summary) VALUES
    ('anthropic', 'Anthropic (Claude)', 'anthropic', 100, true, 5, 180000, 'https://platform.claude.com/docs', 'https://claude.com/pricing#api', 'API key (x-api-key)', 'Terms not yet reviewed.');
