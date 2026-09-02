'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const registry = require('../../service/directory/providerRegistryService');

// Licence handling is the part of the registry with real consequences, so it is asserted
// directly rather than only through the pipeline.

test('an unknown provider grants nothing', () => {
    const perms = registry.permissions(null);
    assert.equal(perms.canDisplay, false);
    assert.equal(perms.canPublicServe, false);
    assert.equal(perms.canIndex, false);
});

test('permissions are read verbatim, never inferred', () => {
    const perms = registry.permissions({
        can_display: true, can_public_serve: true, can_index: false,
        attribution_required: true, attribution_text: 'Data © Example',
    });
    assert.equal(perms.canDisplay, true);
    assert.equal(perms.canIndex, false, 'storable and displayable must not imply indexable');
    assert.equal(perms.attributionRequired, true);
    assert.equal(perms.attributionText, 'Data © Example');
});

test('indexing also requires the right to serve the page publicly', () => {
    // An indexable page nobody may serve is incoherent, so canIndex alone is not enough.
    const perms = registry.permissions({ can_display: true, can_public_serve: false, can_index: true });
    assert.equal(perms.canIndex, false);
});

test('adapter config layers provider defaults under batch overrides', () => {
    const provider = {
        adapter: 'csv',
        source_type: 'csv',
        field_mapping: { name: 'business_name', cityName: 'city' },
        adapter_options: { delimiter: ',', hasHeader: true },
    };
    const config = registry.adapterConfigFor(provider, { delimiter: ';', columnMapping: { phone: 'contact_number' } });

    assert.equal(config.format, 'csv');
    assert.equal(config.delimiter, ';', 'a batch override must win');
    // Provider mapping and batch mapping merge rather than replacing each other.
    assert.equal(config.columnMapping.name, 'business_name');
    assert.equal(config.columnMapping.phone, 'contact_number');
});

test('the module exposes a typed error for provider failures', () => {
    const err = new registry.ProviderError('nope', 409, 'PROVIDER_DISABLED');
    assert.equal(err.status, 409);
    assert.equal(err.code, 'PROVIDER_DISABLED');
});
