'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { parseEntry } = require('../service/prepaidMeter');

const ORG = '11111111-2222-3333-4444-555555555555';
const entry = (o) => Object.entries({ kind: 'proxy.traffic', org: ORG, bytesIn: '10', bytesOut: '5', ...o }).flat();

test('a gateway report is read with both directions', () => {
    const r = parseEntry('1-0', entry({ apiKey: 'not-a-uuid', provider: 'p' }));
    assert.deepStrictEqual(r, { eventId: '1-0', orgId: ORG, apiKeyId: null, provider: 'p', bytesIn: 10, bytesOut: 5 });
});

test('reports that can never be charged are rejected, not retried forever', () => {
    for (const bad of [{ org: 'x' }, { bytesIn: '-1' }, { bytesOut: '1.5' }, { bytesIn: 'abc' }, { kind: 'api.request' }]) {
        assert.strictEqual(parseEntry('1-0', entry(bad)), null, JSON.stringify(bad));
    }
    assert.strictEqual(parseEntry('1-0', null), null);
});
