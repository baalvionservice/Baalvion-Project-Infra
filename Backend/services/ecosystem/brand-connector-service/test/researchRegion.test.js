'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { clientIp, build, rules, allowed, closedTo } = require('../service/researchRegion');

const table = build(['0.0.0.0,0.255.255.255,ZZ', '1.0.0.0,1.0.0.255,AU', '8.8.8.0,8.8.8.255,US', '49.32.0.0,49.63.255.255,IN', '2001:4860::,2001:4860:ffff:ffff:ffff:ffff:ffff:ffff,US', '2401:4900::,2401:4900:ffff:ffff:ffff:ffff:ffff:ffff,IN', ''].join('\r\n'));

test('finds the country for IPv4, mapped IPv4 and IPv6', () => {
    assert.equal(table.country('8.8.8.8'), 'US');
    assert.equal(table.country('49.36.1.2'), 'IN');
    assert.equal(table.country('::ffff:49.36.1.2'), 'IN');
    assert.equal(table.country('2401:4900:1c2a::1'), 'IN');
    assert.equal(table.country('2001:4860:4860::8888'), 'US');
});
test('unknown, reserved, gaps and rubbish give no country', () => {
    for (const ip of ['9.9.9.9', '0.1.2.3', '1.0.1.0', '255.255.255.255', '2a00::1', 'not-an-ip', '', null]) assert.equal(table.country(ip), null, String(ip));
});
test('takes the nearest public address, so a claimed one further left cannot steer it', () => {
    assert.equal(clientIp('49.36.1.2', '172.18.0.4'), '49.36.1.2');
    assert.equal(clientIp('49.36.1.2, 172.18.0.2', '::ffff:172.18.0.4'), '49.36.1.2');
    assert.equal(clientIp('49.36.1.2, 8.8.8.8, 10.0.0.1', '127.0.0.1'), '8.8.8.8');
    assert.equal(clientIp('2401:4900::5', 'fd00::2'), '2401:4900::5');
    assert.equal(clientIp(undefined, '127.0.0.1'), null);
});
test('rupees are for India; unknown countries are not refused', () => {
    const set = rules('INR:IN,BRL:BR|PT,junk');
    assert.deepEqual(set, { INR: ['IN'], BRL: ['BR', 'PT'] });
    assert.equal(allowed('INR', 'IN', set), true);
    assert.equal(allowed('INR', 'US', set), false);
    assert.equal(allowed('INR', null, set), true);
    assert.equal(allowed('USD', 'IN', set), true);
    assert.deepEqual(closedTo('PT', set), ['INR']);
    assert.deepEqual(rules(''), {});
});
