-- Two more providers, for 3D and for speech. Nothing may serve customers until someone records
-- written permission, and nothing is tested until internal testing is switched on.
INSERT INTO ai.providers (id, name, adapter, priority, enabled, max_inflight, timeout_ms, docs_url, pricing_url, auth_method, terms_summary) VALUES
    ('meshy', 'Meshy', 'meshy', 110, true, 5, 30000, 'https://docs.meshy.ai', 'https://docs.meshy.ai/en/api/pricing', 'API key (Authorization: Bearer)', 'Terms not yet reviewed.'),
    ('deepgram', 'Deepgram', 'deepgram', 120, true, 5, 180000, 'https://developers.deepgram.com', 'https://deepgram.com/pricing', 'API key (Authorization: Token)', 'Terms not yet reviewed.');
