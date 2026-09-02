'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const resolver = require('../../service/directory/conflictResolutionService');

// Canonical field resolution across Provider A, Provider B and a claimed owner.
//
// Every value below differs between layers on purpose: if the resolver silently preferred the
// wrong one, an assertion on "the value" would still pass while the system was wrong. Asserting
// on BOTH the value and its recorded provenance is what makes that impossible.

const providerA = { provider_key: 'provider-a', priority: 90 };
const providerB = { provider_key: 'provider-b', priority: 50 };

const sourceA = {
    id: 's-a', provider_id: 'p-a', provider: providerA, status: 'active',
    last_seen_at: '2026-01-01T00:00:00Z',
    field_values: { name: 'Alpha A', phone: '+1 111 111 1111', website: 'https://a.example' },
};
const sourceB = {
    id: 's-b', provider_id: 'p-b', provider: providerB, status: 'active',
    // Newer than A, to prove freshness does NOT beat priority.
    last_seen_at: '2026-06-01T00:00:00Z',
    field_values: { name: 'Alpha B', phone: '+1 222 222 2222', email: 'b@example.com' },
};

test('provider priority decides, and freshness only breaks ties within a tier', () => {
    const { values, provenance } = resolver.resolveCanonical([sourceB, sourceA]);
    assert.equal(values.name, 'Alpha A', 'the higher-priority provider wins despite being older');
    assert.equal(provenance.name.providerKey, 'provider-a');

    // A field only Provider B supplies still comes from B — precedence picks per FIELD, not
    // one winning provider for the whole record.
    assert.equal(values.email, 'b@example.com');
    assert.equal(provenance.email.providerKey, 'provider-b');
});

test('resolution does not depend on the order sources arrive in', () => {
    const one = resolver.resolveCanonical([sourceA, sourceB]);
    const two = resolver.resolveCanonical([sourceB, sourceA]);
    assert.deepEqual(one.values, two.values);
    assert.deepEqual(one.provenance, two.provenance);
});

test('raising a provider\'s priority re-resolves without re-importing', () => {
    // Same source rows, only the admin-configured priority changed. This is the property that
    // makes priority a tuning knob rather than a re-import.
    const promotedB = { ...sourceB, provider: { ...providerB, priority: 100 } };
    const { values, provenance } = resolver.resolveCanonical([sourceA, promotedB]);
    assert.equal(values.name, 'Alpha B');
    assert.equal(provenance.name.providerKey, 'provider-b');
    assert.equal(values.phone, '+1 222 222 2222');
    // Provider A still supplies what B does not describe.
    assert.equal(values.website, 'https://a.example');
    assert.equal(provenance.website.providerKey, 'provider-a');
});

test('a verified owner outranks every provider', () => {
    const overrides = [{ id: 'o-1', claim_id: 'c-1', field: 'website', value: 'https://alpha-owner.example', is_active: true }];
    const { values, provenance } = resolver.resolveCanonical([sourceA, sourceB], { ownerOverrides: overrides });
    assert.equal(values.website, 'https://alpha-owner.example');
    assert.equal(provenance.website.layer, 'owner');
    assert.equal(provenance.website.claimId, 'c-1');
    // Untouched fields keep their provider origin.
    assert.equal(values.name, 'Alpha A');
    assert.equal(provenance.name.layer, 'provider');
});

test('deactivating an override restores the provider value exactly', () => {
    const active = [{ id: 'o-1', claim_id: 'c-1', field: 'website', value: 'https://alpha-owner.example', is_active: true }];
    const revoked = [{ ...active[0], is_active: false }];

    const claimed = resolver.resolveCanonical([sourceA, sourceB], { ownerOverrides: active });
    const restored = resolver.resolveCanonical([sourceA, sourceB], { ownerOverrides: revoked });
    const never = resolver.resolveCanonical([sourceA, sourceB]);

    assert.equal(claimed.values.website, 'https://alpha-owner.example');
    // Byte-for-byte the state as if the claim had never happened — because nothing was
    // overwritten, only outranked.
    assert.deepEqual(restored.values, never.values);
    assert.deepEqual(restored.provenance, never.provenance);
});

test('an empty owner override does not blank a field', () => {
    // "The owner cleared this" means "fall back to the providers", not "the field is now empty".
    const overrides = [{ id: 'o-1', field: 'website', value: '', is_active: true }];
    const { values, provenance } = resolver.resolveCanonical([sourceA], { ownerOverrides: overrides });
    assert.equal(values.website, 'https://a.example');
    assert.equal(provenance.website.layer, 'provider');
});

test('a withdrawn source stops contributing without being deleted', () => {
    const withdrawn = { ...sourceA, status: 'withdrawn' };
    const { values, provenance } = resolver.resolveCanonical([withdrawn, sourceB]);
    assert.equal(values.name, 'Alpha B');
    assert.equal(provenance.name.providerKey, 'provider-b');
    // The row itself is untouched — withdrawal is a projection input, not a delete.
    assert.equal(withdrawn.field_values.name, 'Alpha A');
});

test('every resolved field carries an explainable origin', () => {
    const overrides = [{ id: 'o-1', claim_id: 'c-1', field: 'phone', value: '+1 999 999 9999', is_active: true }];
    const { values, provenance } = resolver.resolveCanonical([sourceA, sourceB], { ownerOverrides: overrides });
    for (const field of Object.keys(values)) {
        assert.ok(provenance[field], `${field} has no recorded origin`);
        assert.ok(['owner', 'provider'].includes(provenance[field].layer));
        if (provenance[field].layer === 'provider') assert.ok(provenance[field].providerKey);
        else assert.ok(provenance[field].claimId);
    }
    assert.equal(provenance.phone.layer, 'owner');
    assert.equal(provenance.name.layer, 'provider');
});
