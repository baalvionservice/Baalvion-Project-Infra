'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const cr = require('../../service/directory/conflictResolutionService');

// Pure projection logic — no database. The point of these tests is determinism: the canonical
// value must not depend on which provider happened to import last.

const src = (id, providerKey, priority, fieldValues, extra = {}) => ({
    id,
    provider_id: `p-${providerKey}`,
    provider: { provider_key: providerKey, priority },
    field_values: fieldValues,
    last_seen_at: extra.lastSeenAt || '2026-01-01T00:00:00Z',
    status: extra.status || 'active',
});

test('the higher-priority provider wins a contested field', () => {
    const sources = [
        src('s2', 'provider_b', 80, { phone: 'B-PHONE', name: 'B Name' }),
        src('s1', 'provider_a', 100, { phone: 'A-PHONE', name: 'A Name' }),
    ];
    const { values, primaryProviderKey } = cr.resolveCanonical(sources);
    assert.equal(values.phone, 'A-PHONE');
    assert.equal(values.name, 'A Name');
    assert.equal(primaryProviderKey, 'provider_a');
});

test('the result is independent of source order — no last-writer-wins', () => {
    const a = src('s1', 'provider_a', 100, { phone: 'A' });
    const b = src('s2', 'provider_b', 80, { phone: 'B' });
    assert.equal(cr.resolveCanonical([a, b]).values.phone, 'A');
    assert.equal(cr.resolveCanonical([b, a]).values.phone, 'A');
});

test('a lower-priority provider fills a field the winner does not supply', () => {
    // Priority decides conflicts, not participation: B still contributes what A lacks.
    const sources = [
        src('s1', 'provider_a', 100, { name: 'A Name', phone: null }),
        src('s2', 'provider_b', 80, { name: 'B Name', phone: 'B-PHONE', website: 'https://b.example.com' }),
    ];
    const { values, provenance } = cr.resolveCanonical(sources);
    assert.equal(values.name, 'A Name');
    assert.equal(values.phone, 'B-PHONE');
    assert.equal(values.website, 'https://b.example.com');
    assert.equal(provenance.name.providerKey, 'provider_a');
    assert.equal(provenance.phone.providerKey, 'provider_b');
});

test('freshness breaks a tie between equal-priority providers', () => {
    const older = src('s1', 'provider_a', 50, { phone: 'OLD' }, { lastSeenAt: '2026-01-01T00:00:00Z' });
    const newer = src('s2', 'provider_b', 50, { phone: 'NEW' }, { lastSeenAt: '2026-06-01T00:00:00Z' });
    assert.equal(cr.resolveCanonical([older, newer]).values.phone, 'NEW');
});

test('a fully tied contest still resolves deterministically', () => {
    const one = src('aaa', 'provider_a', 50, { phone: '1' });
    const two = src('bbb', 'provider_b', 50, { phone: '2' });
    const first = cr.resolveCanonical([one, two]).values.phone;
    const second = cr.resolveCanonical([two, one]).values.phone;
    assert.equal(first, second, 'a tie must not flip-flop between runs');
});

test('a withdrawn source stops influencing the canonical row', () => {
    const sources = [
        src('s1', 'provider_a', 100, { phone: 'A' }, { status: 'withdrawn' }),
        src('s2', 'provider_b', 80, { phone: 'B' }),
    ];
    const { values, primaryProviderKey } = cr.resolveCanonical(sources);
    assert.equal(values.phone, 'B');
    assert.equal(primaryProviderKey, 'provider_b');
});

test('a missing_in_latest source still contributes — absence is not withdrawal', () => {
    const sources = [src('s1', 'provider_a', 100, { phone: 'A' }, { status: 'missing_in_latest' })];
    assert.equal(cr.resolveCanonical(sources).values.phone, 'A');
});

test('empty and whitespace values never win a field', () => {
    const sources = [
        src('s1', 'provider_a', 100, { phone: '', website: '   ' }),
        src('s2', 'provider_b', 80, { phone: 'B-PHONE', website: 'https://b.example.com' }),
    ];
    const { values } = cr.resolveCanonical(sources);
    assert.equal(values.phone, 'B-PHONE');
    assert.equal(values.website, 'https://b.example.com');
});

test('a field nobody supplies is omitted, not nulled', () => {
    const { values } = cr.resolveCanonical([src('s1', 'provider_a', 100, { name: 'Only Name' })]);
    assert.equal(values.name, 'Only Name');
    assert.ok(!('phone' in values), 'must not overwrite a value that arrived by another route');
});

test('content hashing detects change and ignores key order', () => {
    const a = cr.contentHash({ name: 'X', phone: '1' });
    const b = cr.contentHash({ phone: '1', name: 'X' });
    const c = cr.contentHash({ name: 'X', phone: '2' });
    assert.equal(a, b, 'key order must not change the hash');
    assert.notEqual(a, c);
    // Absent, null and empty are the same statement: "I have nothing to say about this".
    assert.equal(cr.contentHash({ name: 'X' }), cr.contentHash({ name: 'X', phone: null }));
    assert.equal(cr.contentHash({ name: 'X' }), cr.contentHash({ name: 'X', phone: '' }));
});

test('a source whose provider failed to load sorts last rather than throwing', () => {
    const orphan = { id: 's0', provider_id: 'p-x', field_values: { phone: 'ORPHAN' }, last_seen_at: '2026-09-01T00:00:00Z', status: 'active' };
    const good = src('s1', 'provider_a', 10, { phone: 'GOOD' });
    assert.equal(cr.resolveCanonical([orphan, good]).values.phone, 'GOOD');
});
