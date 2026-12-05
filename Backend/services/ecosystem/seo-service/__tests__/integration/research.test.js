'use strict';
const { pool, query, inWorkspace } = require('../../db');
const workspaces = require('../../service/workspaces');
const config = require('../../config/appConfig');
const { migrate } = require('../../migrate');
const sites = require('../../service/sites');
const audits = require('../../service/audits');
const research = require('../../service/research');
const search = require('../../service/search');
const autoSync = require('../../service/autoSync');

let site;
let company;
const inCompany = (name, fn) => test(name, () => inWorkspace(company, fn));
beforeAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await migrate({ log: () => {} });
    company = await workspaces.company();
    site = await inWorkspace(company, () => sites.create({ name: 'Example', url: 'www.example.com', gscProperty: 'sc-domain:example.com' }));
});
afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await pool.end();
});

const googleAnswer = {
    searchConsole: async () => ({ daily: [{ key: '2026-12-01', clicks: 3, impressions: 30, position: 5 }], queries: [{ key: 'Legal History', clicks: 3, impressions: 30, ctr: 0.1, position: 5.5 }], pages: [] }),
};

inCompany('followed keywords get a position from Search Console', async () => {
    await research.addKeywords(site.id, ['  Legal   History ', 'legal history', 'courts']);
    await search.syncSearch(site.id, googleAnswer);
    const list = await research.keywords(site.id);
    expect(list.map((k) => k.keyword)).toEqual(['courts', 'legal history']);
    expect(list[1].ranks).toHaveLength(1);
    expect(list[1].ranks[0].position).toBe(5.5);
    expect(list[0].ranks).toBeNull();
    await research.removeKeyword(site.id, 'courts');
    expect(await research.keywords(site.id)).toHaveLength(1);
});

inCompany('paid lookups are saved and stop at the daily limit', async () => {
    await expect(research.refreshBacklinks(site.id)).rejects.toThrow('not connected');
    expect((await research.connections()).usedToday.dataforseo).toBeUndefined();
    const provider = {
        backlinks: async (domain) => ({ domain }), referringDomains: async () => [],
        volumes: async (list) => list.map((keyword) => ({ keyword, searchVolume: 10, cpc: null, competition: null })),
        competitors: async () => [],
    };
    config.dataforseo.dailyLimit = 3;
    await research.refreshBacklinks(site.id, provider);
    expect((await research.read(site.id)).backlinks.data.domain).toBe('example.com');
    expect((await research.refreshVolumes(site.id, provider))[0].searchVolume).toBe(10);
    await expect(research.refreshCompetitors(site.id, provider)).rejects.toThrow('limit of 3');
});

inCompany('AI advice uses the open issues and is kept', async () => {
    await audits.request(site.id, '1');
    await audits.runNext({ engine: async () => ({ complete: true, checkedUrls: ['https://www.example.com/'], pages: [{ url: 'https://www.example.com/', title: 'Home' }], findings: [{ checkId: 'missing-h1', severity: 'medium', url: 'https://www.example.com/', subject: '', message: 'No H1.', evidence: '' }] }) });
    let sent;
    const api = { beta: { messages: { create: async (request) => { sent = JSON.parse(request.messages[0].content); return { stop_reason: 'end_turn', model: 'm', content: [{ type: 'text', text: '{"summary":"s","steps":[],"examples":[],"verify":"v"}' }] }; } } } };
    await research.advice(site.id, 'missing-h1', { api });
    expect(sent.pages).toEqual([{ url: 'https://www.example.com/', title: 'Home', evidence: '' }]);
    expect((await research.read(site.id))['advice:missing-h1'].data.summary).toBe('s');
    await expect(research.advice(site.id, 'missing-title', { api })).rejects.toThrow('not found');
});

inCompany('daily Google sync runs once per site per day', async () => {
    const calls = [];
    const options = { connected: () => true, sync: { syncSearch: async (id) => { calls.push(id); throw new Error('refused'); } } };
    expect(await autoSync.runOne(options)).toBe(true);
    expect(await autoSync.runOne(options)).toBe(false);
    expect(calls).toEqual([site.id]);
});

test('beta mode lets only admins in', async () => {
    const { identify } = require('../../middleware/auth');
    await inWorkspace(company, () => query("INSERT INTO members (user_id, email, role) VALUES ('7', 'm@example.com', 'member')"));
    const run = async () => { const req = { auth: { userId: '7', roles: [] }, headers: {} }; await identify(req, {}, () => {}); return req.me.role; };
    expect(await run()).toBe('member');
    config.adminOnly = true;
    expect(await run()).toBeNull();
    config.adminOnly = false;
});
