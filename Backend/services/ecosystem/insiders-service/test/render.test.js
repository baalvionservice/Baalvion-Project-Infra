'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

// The pages under test need no records, so the models are replaced before the controller loads.
const empty = { count: async () => 0, findAll: async () => [], findOne: async () => null };
const modelsPath = require.resolve('../models');
require.cache[modelsPath] = { id: modelsPath, filename: modelsPath, loaded: true, exports: { Investor: empty, Company: empty, Article: empty, sequelize: { literal: (s) => s } } };
const { render, renderPath } = require('../controller/renderController');

const call = async (asked) => {
    const out = { status: 200, headers: {} };
    const res = {
        set: (k, v) => { out.headers[k] = v; return res; },
        status: (s) => { out.status = s; return res; },
        send: (b) => { out.body = b; return res; },
    };
    await render({ query: { path: asked } }, res, (e) => { throw e; });
    return out;
};

test('crawlers get the real robots.txt and llms.txt, not a page', async () => {
    for (const file of ['robots.txt', 'llms.txt']) {
        const out = await call(`/${file}`);
        assert.strictEqual(out.headers['Content-Type'], 'text/plain; charset=utf-8');
        const published = fs.readFileSync(path.join(__dirname, '../../../../../Frontend/marketunderworld.com/public', file), 'utf8');
        assert.strictEqual(out.body.replace(/\r/g, ''), published.replace(/\r/g, ''));
    }
});

test('a page carries a share image, organization and breadcrumb data', async () => {
    const html = await renderPath('/find-investors');
    assert.match(html, /og:image" content="[^"]+\/assets\/og-image-v1\.png/);
    assert.match(html, /"@type":"Organization"/);
    assert.match(html, /"@type":"BreadcrumbList"/);
    assert.strictEqual(html.match(/<h1>/g).length, 1);
    assert.match(html, /canonical" href="[^"]+\/find-investors"/);
});

test('the home page has no breadcrumb trail', async () => {
    assert.doesNotMatch(await renderPath('/'), /BreadcrumbList/);
});

test('unknown paths are 404 and app screens are not indexed', async () => {
    const missing = await call('/no-such-page');
    assert.strictEqual(missing.status, 404);
    assert.match(missing.body, /noindex/);
    const app = await call('/dashboard');
    assert.strictEqual(app.status, 200);
    assert.match(app.body, /noindex/);
});
