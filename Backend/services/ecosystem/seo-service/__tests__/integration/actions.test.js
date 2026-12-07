'use strict';
const config = require('../../config/appConfig');
const { pool, inWorkspace } = require('../../db');
const { migrate } = require('../../migrate');
const actions = require('../../service/actions');
const audits = require('../../service/audits');
const sites = require('../../service/sites');
const workspaces = require('../../service/workspaces');

let a, b, site;
const URL_ = 'https://shop.example.com/';
beforeAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await migrate({ log: () => {} });
    config.signup.sites = 3;
    a = await workspaces.create('Alpha', { userId: '10', email: 'a@example.com' });
    b = await workspaces.create('Beta', { userId: '20', email: 'b@example.com' });
    site = await inWorkspace(a, () => sites.create({ name: 'Shop', url: 'shop.example.com' }));
    await pool.query('UPDATE sites SET verified_at = now()');
    await pool.query('UPDATE workspaces SET audits_daily = NULL');
});
afterAll(async () => {
    await pool.query('DROP SCHEMA IF EXISTS seo_test CASCADE');
    await pool.end();
});

const finding = (checkId, severity) => ({ checkId, severity, url: URL_, subject: '', message: 'm', evidence: '' });
async function audit(findings, linkIdeas = []) {
    await inWorkspace(a, () => audits.request(site.id, '10'));
    await audits.runNext({ engine: async () => ({ complete: true, checkedUrls: [URL_], findings, linkIdeas }) });
}
const inA = (fn) => inWorkspace(a, fn);

test('an approved fix is followed until an audit no longer finds it', async () => {
    await audit([finding('missing-title', 'high'), finding('missing-h1', 'medium')], [{ source: `${URL_}a`, target: `${URL_}b`, phrase: 'p', inlinks: 0 }]);
    const first = await inA(() => actions.plan(site.id));
    expect(first.proposals.map((p) => p.checkId)).toEqual(['missing-title', 'link-ideas', 'missing-h1']);
    expect(first.proposals[0]).toMatchObject({ effort: 'easy', arrivals: null });

    const approved = await inA(() => actions.approve(site.id, 'missing-title', '10'));
    expect(approved.baseline).toMatchObject({ score: 70, open: 1, clicks: null });
    await expect(inA(() => actions.approve(site.id, 'missing-title', '10'))).rejects.toThrow('already approved');
    await expect(inA(() => actions.approve(site.id, 'noindex', '10'))).rejects.toThrow('nothing open');
    expect((await inA(() => actions.plan(site.id))).proposals.map((p) => p.checkId)).not.toContain('missing-title');

    await inA(() => actions.move(approved.id, 'done'));
    await audit([finding('missing-title', 'high'), finding('missing-h1', 'medium')]);
    expect((await inA(() => actions.plan(site.id))).actions[0].status).toBe('done');
    await audit([finding('missing-h1', 'medium')]);
    const [done] = (await inA(() => actions.plan(site.id))).actions;
    expect(done).toMatchObject({ status: 'verified', result: { score: 95, open: 0 } });
    expect(done.impact).toMatchObject({ scoreBefore: 70, scoreAfter: 95, search: null });
});

test('link ideas are confirmed when their pages are no longer suggested, and a dismissed fix can come back', async () => {
    await audit([finding('missing-h1', 'medium')], [{ source: `${URL_}a`, target: `${URL_}b`, phrase: 'p', inlinks: 0 }]);
    const link = await inA(() => actions.approve(site.id, 'link-ideas', '10'));
    expect(link.baseline.open).toBe(1);
    await audit([finding('missing-h1', 'medium')], []);
    expect((await inA(() => actions.plan(site.id))).actions.find((x) => x.id === link.id).status).toBe('verified');

    const h1 = await inA(() => actions.approve(site.id, 'missing-h1', '10'));
    await inA(() => actions.move(h1.id, 'dismissed'));
    await expect(inA(() => actions.move(h1.id, 'done'))).rejects.toThrow('not in a state');
    await inA(() => actions.approve(site.id, 'missing-h1', '10'));
});

test('another workspace sees nothing of it', async () => {
    await expect(inWorkspace(b, () => actions.plan(site.id))).rejects.toThrow('not found');
    await expect(inWorkspace(b, () => actions.approve(site.id, 'missing-h1', '20'))).rejects.toThrow();
});

test('search results before and after are shown only once a full window has passed', async () => {
    await pool.query("UPDATE actions SET baseline = jsonb_set(jsonb_set(baseline, '{clicks}', '100'), '{impressions}', '1000') WHERE check_id = 'missing-title'");
    await pool.query("UPDATE actions SET verified_at = now() - interval '40 days' WHERE check_id = 'missing-title'");
    expect((await inA(() => actions.plan(site.id))).actions.find((x) => x.checkId === 'missing-title').impact.search).toBeNull();
    for (let d = 0; d < 28; d += 1) {
        await pool.query("INSERT INTO search_daily (site_id, day, clicks, impressions, position) VALUES ($1, (now() - interval '40 days')::date + $2::int, 5, 50, 3)", [site.id, d]);
    }
    const impact = (await inA(() => actions.plan(site.id))).actions.find((x) => x.checkId === 'missing-title').impact;
    expect(impact.search).toEqual({ clicksBefore: 100, clicksAfter: 140, impressionsBefore: 1000, impressionsAfter: 1400, days: 28 });
});
