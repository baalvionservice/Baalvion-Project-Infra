'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'test';
const db = require('../models');
const creators = require('../controller/mediaCreatorController');
const { findPage } = require('../utils/page');
const { isCountry, isTimeZone, canonicalLanguage } = require('../service/regions');

const run = (fn, req) => new Promise((resolve) => {
    const headers = {};
    const res = { set(k, v) { headers[k] = v; }, status() { return this; }, json(body) { resolve({ body, headers }); } };
    Promise.resolve(fn(req, res, (error) => resolve({ error }))).catch((error) => resolve({ error }));
});
const row = (data) => ({ ...data, toJSON() { return { ...data }; }, update(changes) { Object.assign(this, changes); data.updated = changes; } });
const base = { display_name: 'Test', email: 't@example.com', channel_url: 'https://example.com' };

test('only real countries, time zones and languages are accepted', () => {
    assert.ok(isCountry('in') && isCountry('BR') && !isCountry('ZZ') && !isCountry('X'));
    assert.ok(isTimeZone('Asia/Kolkata') && isTimeZone('Asia/Calcutta') && isTimeZone('UTC'));
    assert.ok(!isTimeZone('Mars/Base') && !isTimeZone("x'; drop") && !isTimeZone(''));
    assert.strictEqual(canonicalLanguage('pt-br'), 'pt-BR');
    assert.strictEqual(canonicalLanguage('no such language!'), null);
});

test('a creator saves country, time zone, language and payout currency', async () => {
    let saved;
    db.MediaCreator.findOne = async () => null;
    db.MediaCreator.findAll = async () => [];
    db.MediaCreator.create = async (data) => { saved = data; return row(data); };
    const body = { ...base, country: 'br', timezone: 'America/Sao_Paulo', language: 'pt-br', payout_currency: 'usd' };
    const { error } = await run(creators.saveMine, { auth: { userId: '5' }, body });
    assert.ifError(error);
    assert.deepStrictEqual([saved.country, saved.timezone, saved.language, saved.payout_currency], ['BR', 'America/Sao_Paulo', 'pt-BR', 'USD']);
});

test('made-up country, zone, language or currency is refused', async () => {
    for (const bad of [{ country: 'ZZ' }, { timezone: 'Mars/Base' }, { language: '!!' }, { payout_currency: 'XYZ' }]) {
        const { error } = await run(creators.saveMine, { auth: { userId: '5' }, body: { ...base, ...bad } });
        assert.strictEqual(error && error.statusCode, 400, JSON.stringify(bad));
    }
});

test('saving from an older page does not wipe settings it did not send', async () => {
    const existing = row({ ...base, status: 'active', timezone: 'Asia/Kolkata', language: 'hi', user_id: '5' });
    db.MediaCreator.findOne = async () => existing;
    await run(creators.saveMine, { auth: { userId: '5' }, body: { ...base } });
    assert.strictEqual(existing.timezone, 'Asia/Kolkata');
    assert.strictEqual(existing.language, 'hi');
});

test('staff filters become exact conditions, and manager=me means the signed-in staff member', async () => {
    let where;
    db.MediaCreator.findAll = async (opts) => { where = opts.where; return []; };
    await run(creators.list, { auth: { userId: '77' }, query: { country: 'in', relationship: 'managed', manager: 'me', niche: 'Finance' } });
    assert.strictEqual(where.country, 'IN');
    assert.strictEqual(where.relationship, 'managed');
    assert.strictEqual(where.manager_user_id, '77');
    assert.strictEqual(where.niche, 'Finance');
    await run(creators.list, { auth: { userId: '77' }, query: { country: 'nowhere', relationship: 'boss', manager: 'none' } });
    assert.ok(!('country' in where) && !('relationship' in where));
    assert.strictEqual(where.manager_user_id, null);
});

test('a capped count says when there are more matches than it counted', async () => {
    const model = { rawAttributes: {}, findAll: async (opts) => (opts.attributes ? Array.from({ length: Math.min(opts.limit, 12) }, (_, i) => ({ id: i })) : []) };
    const headers = {};
    await findPage({ query: {} }, { set(k, v) { headers[k] = v; } }, model, { countCap: 10 });
    assert.strictEqual(headers['X-Total-Count'], '10');
    assert.strictEqual(headers['X-Total-Capped'], 'true');
    const exact = {};
    await findPage({ query: {} }, { set(k, v) { exact[k] = v; } }, { ...model, findAll: async (o) => (o.attributes ? [{ id: 1 }, { id: 2 }] : []) }, { countCap: 10 });
    assert.strictEqual(exact['X-Total-Count'], '2');
    assert.ok(!('X-Total-Capped' in exact));
});

test('the summary only groups by known columns', async () => {
    const { error } = await run(creators.summary, { auth: { userId: '1' }, query: { by: 'email; drop table' } });
    assert.strictEqual(error.statusCode, 400);
    db.MediaCreator.findAll = async () => [{ key: 'IN', count: '1200' }, { key: 'US', count: '40' }];
    const { body } = await run(creators.summary, { auth: { userId: '1' }, query: { by: 'country' } });
    assert.deepStrictEqual(body.data, [{ key: 'IN', count: 1200 }, { key: 'US', count: 40 }]);
});

test('amounts follow each currency\'s decimal places', () => {
    const { toMinor, fitsCurrency } = require('../service/money');
    assert.strictEqual(toMinor('1234.5', 'USD'), 123450);
    assert.strictEqual(toMinor('1234', 'JPY'), 1234);
    assert.strictEqual(toMinor('1234.5', 'JPY'), null);
    assert.strictEqual(toMinor('1234.', 'JPY'), null);
    assert.strictEqual(toMinor('25000000', 'VND'), 25000000);
    assert.strictEqual(toMinor('1.234', 'EUR'), null);
    assert.strictEqual(toMinor('0.29'), 29);
    assert.strictEqual(toMinor('99999999999999.99', 'USD'), null, 'too large to stay exact');
    assert.ok(fitsCurrency(1500, 'JPY') && !fitsCurrency(1500.5, 'JPY') && fitsCurrency(19.99, 'USD') && !fitsCurrency(19.999, 'USD'));
});

// We store ISO 4217 minor units. Browsers show a few currencies without decimals even though ISO
// gives them two, so screens must take decimals from GET /media/currencies, never from the browser.
// This test notices if that list of differences changes.
test('only the known currencies differ from how browsers show decimals', () => {
    const { DIGITS } = require('../service/currencies');
    const differ = Object.entries(DIGITS).filter(([code, digits]) =>
        new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits !== digits).map(([code]) => code);
    assert.deepStrictEqual(differ.sort(), ['COP', 'HUF', 'IDR', 'PKR']);
});

test('the admin panel and creator studio use the same currency list as the server', () => {
    const fs = require('fs');
    const path = require('path');
    const { DIGITS } = require('../service/currencies');
    const root = path.join(__dirname, '../../../../../Frontend');
    for (const file of ['media-admin.baalvion.com/src/lib/currencies.ts', 'media.baalvion.com/src/components/media/currencies.ts']) {
        const text = fs.readFileSync(path.join(root, file), 'utf8');
        const block = text.match(/CURRENCY_DIGITS[^{]*\{([^}]*)\}/)[1];
        const copy = Object.fromEntries([...block.matchAll(/([A-Z]{3}):\s*(\d)/g)].map((m) => [m[1], Number(m[2])]));
        assert.deepStrictEqual(copy, DIGITS, file);
    }
});

test('team filters: a team number, my teams, and the queue no team owns', async () => {
    const teams = require('../service/regionTeams');
    const original = teams.teamCondition;
    const asked = [];
    // creatorWhere reads the team filter through service/regionTeams; record what it is asked for.
    require.cache[require.resolve('../service/regionTeams')].exports.teamCondition = async (team) => { asked.push(team); return team ? { country: 'X' } : null; };
    delete require.cache[require.resolve('../controller/mediaCreatorController')];
    const fresh = require('../controller/mediaCreatorController');
    for (const team of ['12', 'mine', 'none', 'bogus', '']) await fresh.creatorWhere({ query: { team }, auth: { userId: '1' } });
    assert.deepStrictEqual(asked, ['12', 'mine', 'none', undefined, undefined]);
    require.cache[require.resolve('../service/regionTeams')].exports.teamCondition = original;
});

test('announcements reach the right countries, and an empty team reaches nobody', async () => {
    const { audienceCountries, audienceWhere } = require('../controller/mediaTeamController')._test;
    db.MediaTeam.findByPk = async () => ({ countries: ['BR', 'MX'] });
    assert.deepStrictEqual(await audienceCountries({ team_id: 1, countries: [] }), ['BR', 'MX']);
    assert.deepStrictEqual(await audienceCountries({ team_id: 1, countries: ['BR', 'IN'] }), ['BR']);
    assert.deepStrictEqual(await audienceCountries({ team_id: 1, countries: ['IN'] }), ['--']);
    db.MediaTeam.findByPk = async () => ({ countries: [] });
    assert.deepStrictEqual(await audienceCountries({ team_id: 1, countries: [] }), ['--']);
    assert.deepStrictEqual(await audienceCountries({ team_id: null, countries: [] }), [], 'no team and no countries: everyone');
    assert.ok(!('country' in audienceWhere({ statuses: ['active'] }, [])));
});

test('the writer of an announcement cannot send it', async () => {
    const teamsCtl = require('../controller/mediaTeamController');
    const draft = { id: 5, status: 'draft', created_by: '7' };
    db.MediaAnnouncement.findByPk = async () => draft;
    db.sequelize.transaction = async (fn) => fn({ LOCK: { UPDATE: 'UPDATE' } });
    const { error } = await run(teamsCtl.sendAnnouncement, { method: 'POST', params: { id: '5' }, auth: { userId: '7' } });
    assert.strictEqual(error.statusCode, 403);
});

test('whoever last changed a draft cannot approve sending it either', async () => {
    const teamsCtl = require('../controller/mediaTeamController');
    db.MediaAnnouncement.findByPk = async () => ({ id: 6, status: 'draft', created_by: '7', edited_by: '8' });
    db.sequelize.transaction = async (fn) => fn({ LOCK: { UPDATE: 'UPDATE' } });
    const { error } = await run(teamsCtl.sendAnnouncement, { method: 'POST', params: { id: '6' }, auth: { userId: '8' } });
    assert.strictEqual(error.statusCode, 403);
});

test('a team that a draft announcement is aimed at cannot be deleted', async () => {
    const teamsCtl = require('../controller/mediaTeamController');
    let destroyed = false;
    db.sequelize.query = async () => [[]];
    db.sequelize.transaction = async (fn) => fn({ LOCK: { UPDATE: 'UPDATE' } });
    db.MediaTeam.findByPk = async () => ({ id: 3, name: 'Latin America', countries: ['BR'], destroy: async () => { destroyed = true; } });
    db.MediaAnnouncement.count = async () => 1;
    const { error } = await run(teamsCtl.deleteTeam, { method: 'DELETE', params: { id: '3' }, auth: { userId: '1' }, staff: { role: 'super_admin', permissions: [] } });
    assert.strictEqual(error.statusCode, 409);
    assert.strictEqual(destroyed, false);
});

test('an announcement subject must be a single line', async () => {
    const teamsCtl = require('../controller/mediaTeamController');
    const { error } = await run(teamsCtl.createAnnouncement, { method: 'POST', auth: { userId: '1' }, body: { subject: 'Hello\r\nBcc: someone@example.com', body: 'A message long enough.' } });
    assert.strictEqual(error.statusCode, 400);
});

test('definedOnly drops left-out fields without touching the input or the prototype', () => {
    const definedOnly = require('../utils/defined');
    const input = JSON.parse('{"a":1,"b":null,"__proto__":{"polluted":true}}');
    input.c = undefined;
    const out = definedOnly(input);
    assert.deepEqual(Object.keys(out).sort(), ['__proto__', 'a', 'b'].sort());
    assert.equal(out.c, undefined);
    assert.equal({}.polluted, undefined);
    assert.ok('c' in input);
});
