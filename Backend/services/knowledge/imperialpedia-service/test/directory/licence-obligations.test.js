const test = require('node:test');
const assert = require('node:assert/strict');

const conflictResolution = require('../../service/directory/conflictResolutionService');

/**
 * The share-alike rule.
 *
 * These assert the LICENCE consequence, not a code path: a source whose licence obliges
 * share-alike must never contribute a value to the merged canonical row, because that merge is
 * what produces a Derivative Database. Getting this wrong is silent and expensive — nothing
 * fails, the data simply looks fine while the obligation attaches to every row it touched.
 */

const permissive = {
    id: 'src-permissive',
    status: 'active',
    field_values: { name: 'Permissive Name', phone: '+1 111 1111', website: 'https://permissive.example' },
    provider: { id: 'p1', priority: 10, requires_share_alike: false, can_merge_into_canonical: true },
};

const shareAlike = {
    id: 'src-sharealike',
    status: 'active',
    // Deliberately HIGHER priority, so precedence alone would pick it. The licence must
    // override precedence, not merely lose to it.
    field_values: { name: 'ShareAlike Name', phone: '+1 999 9999', email: 'sa@example.com' },
    provider: { id: 'p2', priority: 99, requires_share_alike: true, can_merge_into_canonical: false },
};

test('a share-alike source contributes nothing to the canonical row, even at higher priority', () => {
    const { values } = conflictResolution.resolveCanonical([shareAlike, permissive]);

    assert.equal(values.name, 'Permissive Name');
    assert.equal(values.phone, '+1 111 1111');
    // email came ONLY from the share-alike source. It must be absent rather than borrowed:
    // taking the one field nobody else supplied is exactly how the obligation attaches.
    assert.equal(values.email, undefined);
});

test('a share-alike source cannot supply a field simply because it is the only source', () => {
    const { values } = conflictResolution.resolveCanonical([shareAlike]);
    assert.equal(values.name, undefined);
    assert.equal(values.phone, undefined);
});

test('can_merge_into_canonical:false is honoured on its own, without the share-alike flag', () => {
    const restricted = {
        ...shareAlike,
        provider: { id: 'p3', priority: 99, requires_share_alike: false, can_merge_into_canonical: false },
    };
    const { values } = conflictResolution.resolveCanonical([restricted, permissive]);
    assert.equal(values.name, 'Permissive Name');
    assert.equal(values.email, undefined);
});

test('a provider predating these columns is unaffected', () => {
    // Undefined flags, exactly as an existing row deserialises before the migration is read.
    const legacy = {
        id: 'src-legacy',
        status: 'active',
        field_values: { name: 'Legacy Name' },
        provider: { id: 'p4', priority: 5 },
    };
    const { values } = conflictResolution.resolveCanonical([legacy]);
    assert.equal(values.name, 'Legacy Name');
});

test('a source with no provider attached still resolves', () => {
    const orphan = { id: 'src-orphan', status: 'active', field_values: { name: 'Orphan' }, providerPriority: 1 };
    const { values } = conflictResolution.resolveCanonical([orphan]);
    assert.equal(values.name, 'Orphan');
});
