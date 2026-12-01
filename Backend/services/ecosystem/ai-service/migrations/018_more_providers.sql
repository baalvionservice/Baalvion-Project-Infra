-- Six more providers, each with an adapter. As for the others, nothing may serve customers until
-- someone records written permission, and nothing is tested until internal testing is switched on.
-- The long timeouts are for providers that return the finished file in the same request.
INSERT INTO ai.providers (id, name, adapter, priority, enabled, max_inflight, timeout_ms, docs_url, pricing_url, auth_method, terms_summary) VALUES
    ('openai', 'OpenAI', 'openai', 40, true, 5, 180000, 'https://developers.openai.com/api/docs', 'https://developers.openai.com/api/docs/pricing', 'API key (Authorization: Bearer)', 'Terms not yet reviewed.'),
    ('google', 'Google AI', 'google', 50, true, 5, 180000, 'https://ai.google.dev/gemini-api/docs', 'https://ai.google.dev/gemini-api/docs/pricing', 'API key (x-goog-api-key)', 'Terms not yet reviewed.'),
    ('runway', 'Runway', 'runway', 60, true, 5, 30000, 'https://docs.dev.runwayml.com', 'https://docs.dev.runwayml.com/guides/pricing', 'API key (Authorization: Bearer)', 'Terms not yet reviewed.'),
    ('stability', 'Stability AI', 'stability', 70, true, 5, 180000, 'https://docs.stability.ai', 'https://docs.stability.ai/pricing', 'API key (Authorization: Bearer)', 'Terms not yet reviewed.'),
    ('bfl', 'Black Forest Labs', 'bfl', 80, true, 5, 30000, 'https://docs.bfl.ai', 'https://docs.bfl.ml/quick_start/pricing.md', 'API key (x-key)', 'Terms not yet reviewed.'),
    ('elevenlabs', 'ElevenLabs', 'elevenlabs', 90, true, 3, 180000, 'https://elevenlabs.io/docs', 'https://elevenlabs.io/pricing/api', 'API key (xi-api-key)', 'Terms not yet reviewed.');
