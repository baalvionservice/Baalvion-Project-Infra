'use strict';
const http = require('node:http');
const config = require('../../config/appConfig');
const dataforseo = require('../../providers/dataforseo');
const bing = require('../../providers/bing');
const advisor = require('../../providers/advisor');

const reply = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
const done = (result) => reply({ status_code: 20000, tasks: [{ status_code: 20000, result }] });
afterEach(() => {
    Object.assign(config.dataforseo, { login: '', password: '' });
    config.bingKey = '';
    config.ai.apiKey = '';
});

describe('DataForSEO', () => {
    test('is off without credentials and makes no request', async () => {
        const fetcher = jest.fn();
        await expect(dataforseo.volumes(['law'], { fetcher })).rejects.toThrow('not connected');
        expect(fetcher).not.toHaveBeenCalled();
    });
    test('sends one task with basic auth and reads volumes', async () => {
        Object.assign(config.dataforseo, { login: 'me', password: 'pw' });
        const fetcher = jest.fn(async () => done([{ keyword: 'law', search_volume: 90, cpc: 1.5, competition: 'LOW' }]));
        expect(await dataforseo.volumes(['law'], { fetcher })).toEqual([{ keyword: 'law', searchVolume: 90, cpc: 1.5, competition: 'LOW' }]);
        const [url, options] = fetcher.mock.calls[0];
        expect(url).toBe('https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live');
        expect(options.headers.Authorization).toBe(`Basic ${Buffer.from('me:pw').toString('base64')}`);
        expect(JSON.parse(options.body)).toEqual([{ keywords: ['law'], location_code: 2356, language_code: 'en' }]);
    });
    test('reads backlinks, referring domains and competitors', async () => {
        Object.assign(config.dataforseo, { login: 'me', password: 'pw' });
        expect(await dataforseo.backlinks('a.com', { fetcher: async () => done([{ backlinks: 5, referring_domains: 2, rank: 10 }]) }))
            .toEqual({ backlinks: 5, referringDomains: 2, brokenBacklinks: 0, rank: 10 });
        expect(await dataforseo.referringDomains('a.com', { fetcher: async () => done([{ items: [{ domain: 'b.com', rank: 3, backlinks: 1, first_seen: '2026-01-02 03:04:05 +00:00' }] }]) }))
            .toEqual([{ domain: 'b.com', rank: 3, backlinks: 1, firstSeen: '2026-01-02' }]);
        const found = await dataforseo.competitors('a.com', { fetcher: async () => done([{ items: [{ domain: 'a.com' }, { domain: 'c.com', intersections: 7, avg_position: 12, full_domain_metrics: { organic: { count: 40, etv: 99.6 } } }] }]) });
        expect(found).toEqual([{ domain: 'c.com', sharedKeywords: 7, averagePosition: 12, keywords: 40, estimatedVisits: 100 }]);
    });
    test('reports a task the provider rejected', async () => {
        Object.assign(config.dataforseo, { login: 'me', password: 'pw' });
        const fetcher = async () => reply({ status_code: 20000, tasks: [{ status_code: 40200, status_message: 'Payment Required.' }] });
        await expect(dataforseo.backlinks('a.com', { fetcher })).rejects.toThrow('Payment Required');
    });
});

describe('Bing', () => {
    test('adds weekly rows together', async () => {
        config.bingKey = 'k';
        const rows = [{ Query: 'x', Clicks: 1, Impressions: 10, AvgImpressionPosition: 4 }, { Query: 'x', Clicks: 2, Impressions: 30, AvgImpressionPosition: 8 }];
        expect(await bing.queryStats('https://a.com/', { fetcher: async () => reply({ d: rows }) })).toEqual([{ key: 'x', clicks: 3, impressions: 40, position: 7 }]);
    });
    test('never repeats the key in an error', async () => {
        config.bingKey = 'secret-key';
        const fetcher = async (url) => { throw new Error(url); };
        await expect(bing.queryStats('https://a.com/', { fetcher })).rejects.toThrow(/^Bing did not answer/);
    });
});

describe('AI suggestions', () => {
    const answer = { summary: 's', steps: ['a'], examples: [], verify: 'v' };
    test('are off without a key', async () => {
        await expect(advisor.advise({})).rejects.toThrow('not connected');
    });
    // Goes through the real SDK to a local stand-in, to check what would be sent to Anthropic.
    test('send the expected request and read the answer', async () => {
        let seen;
        const server = http.createServer((req, res) => {
            let body = '';
            req.on('data', (c) => { body += c; });
            req.on('end', () => {
                seen = { url: req.url, headers: req.headers, body: JSON.parse(body) };
                res.setHeader('content-type', 'application/json');
                res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: advisor.MODEL, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(answer) }], usage: { input_tokens: 1, output_tokens: 1 } }));
            });
        });
        await new Promise((r) => server.listen(0, '127.0.0.1', r));
        const Anthropic = require('@anthropic-ai/sdk');
        const api = new (Anthropic.default || Anthropic)({ apiKey: 'test', authToken: null, baseURL: `http://127.0.0.1:${server.address().port}`, maxRetries: 0 });
        try {
            expect(await advisor.advise({ finding: 'missing-title' }, { api })).toEqual({ ...answer, model: advisor.MODEL });
        } finally {
            server.close();
        }
        expect(seen.url).toContain('/v1/messages');
        expect(seen.headers['anthropic-beta']).toContain('server-side-fallback-2026-07-01');
        expect(seen.body).toMatchObject({ model: 'claude-opus-5-5', fallbacks: 'default', output_config: { effort: 'medium', format: { type: 'json_schema' } } });
    });
    test('say so when Claude declines', async () => {
        const api = { beta: { messages: { create: async () => ({ stop_reason: 'refusal', content: [] }) } } };
        await expect(advisor.advise({}, { api })).rejects.toThrow('declined');
    });
});
