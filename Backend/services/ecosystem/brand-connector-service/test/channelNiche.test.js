'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { detectNiche, revenueEstimate, estimatesOn } = require('../service/channelNiche');

const video = (title, extra = {}) => ({ title, tags: [], seconds: 600, views: 1000, published: new Date().toISOString(), ...extra });

test('niche comes from titles, tags and YouTube topics', () => {
    const n = detectNiche([video('Android app coding'), video('New cloud API'), video('Hello')], ['https://en.wikipedia.org/wiki/Technology']);
    assert.strictEqual(n.name, 'Technology');
    assert.strictEqual(n.matched, 2);
    assert.deepStrictEqual(n.youtube_topics, ['Technology']);
});

test('no subject standing out gives no tag', () => {
    assert.strictEqual(detectNiche([video('Hello'), video('My day')], []).name, null);
});

test('revenue is a range, cheaper for India, and absent with no recent views', () => {
    const recent = [video('a', { views: 100_000 })];
    const tech = revenueEstimate({ group: 'tech' }, 'US', recent, { month_views: 100_000 });
    assert.deepStrictEqual([tech.month_low, tech.month_high], [300, 1000]);
    assert.strictEqual(revenueEstimate({ group: 'tech' }, 'IN', recent, { month_views: 100_000 }).priced_as, 'india');
    assert.strictEqual(revenueEstimate({ group: 'tech' }, 'US', [], { month_views: 0 }), null);
});

test('estimates are off unless switched on', () => {
    assert.strictEqual(estimatesOn({}), false);
    assert.strictEqual(estimatesOn({ RESEARCH_CHANNEL_ESTIMATES: 'true' }), true);
});
