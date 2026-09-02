'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { validateRecord, FAILURE, makeIdempotencyKey, ArraySource } = require('../../service/directory/importService');
const schemas = require('../../validators/directorySchemas');

test('a record without a name is rejected', () => {
    const f = validateRecord({ name: '', countryName: 'Ireland' });
    assert.equal(f.code, FAILURE.MISSING_NAME);
    assert.equal(validateRecord({ countryName: 'Ireland' }).code, FAILURE.MISSING_NAME);
});

test('a record with no geographic context at all is rejected', () => {
    const f = validateRecord({ name: 'Acme' });
    assert.equal(f.code, FAILURE.VALIDATION);
    assert.match(f.message, /geographic context/);
});

test('a city alone is enough geographic context to attempt resolution', () => {
    assert.equal(validateRecord({ name: 'Acme', cityName: 'Austin' }), null);
});

test('out-of-range coordinates are rejected', () => {
    assert.equal(validateRecord({ name: 'A', cityName: 'X', latitude: 200, longitude: 0 }).code, FAILURE.VALIDATION);
    assert.equal(validateRecord({ name: 'A', cityName: 'X', latitude: 0, longitude: -999 }).code, FAILURE.VALIDATION);
    assert.equal(validateRecord({ name: 'A', cityName: 'X', latitude: 30.2, longitude: -97.7 }), null);
});

test('a parse-error marker is classified as a parse failure', () => {
    assert.equal(validateRecord({ __parse_error: 'bad json' }).code, FAILURE.PARSE);
    assert.equal(validateRecord(null).code, FAILURE.PARSE);
});

test('idempotency keys are deterministic and provider-scoped', () => {
    assert.equal(makeIdempotencyKey('csv', 'acme:austin.csv'), makeIdempotencyKey('csv', 'acme:austin.csv'));
    assert.notEqual(makeIdempotencyKey('csv', 'acme:austin.csv'), makeIdempotencyKey('csv', 'other:austin.csv'));
});

test('ArraySource satisfies the same contract as the file adapters', async () => {
    const src = new ArraySource([{ business_name: 'A', city: 'Austin' }, { name: 'B', town: 'Dublin' }]);
    const out = [];
    for await (const r of src.records()) out.push(r);
    assert.equal(out.length, 2);
    assert.equal(out[0].normalized.name, 'A');
    assert.equal(out[1].normalized.cityName, 'Dublin');
    assert.deepEqual(out.map((r) => r.rowNumber), [1, 2]);
});

test('ArraySource surfaces the external id used for row-level idempotency', async () => {
    const src = new ArraySource([{ name: 'A', external_id: 'ext-1' }, { name: 'B' }]);
    const out = [];
    for await (const r of src.records()) out.push(r);
    assert.equal(out[0].sourceReference, 'ext-1');
    assert.equal(out[0].normalized.sourceReference, 'ext-1');
    assert.equal(out[1].sourceReference, null, 'a row with no external id must not invent one');
});

// --- submit-payload validation ---------------------------------------------------------

test('a valid submission passes', () => {
    const r = schemas.createImportSchema.safeParse({ provider: 'acme', format: 'csv', path: 'austin.csv' });
    assert.equal(r.success, true);
});

test('city scope requires a country scope', () => {
    // Guards against an operator pasting a city id and silently getting a global import.
    const r = schemas.createImportSchema.safeParse({
        provider: 'acme', format: 'csv', path: 'a.csv',
        scopeCityId: '11111111-1111-1111-1111-111111111111',
    });
    assert.equal(r.success, false);
});

test('unknown formats and unknown mapping keys are rejected', () => {
    assert.equal(schemas.createImportSchema.safeParse({ provider: 'a', format: 'xml', path: 'a' }).success, false);
    assert.equal(schemas.createImportSchema.safeParse({
        provider: 'a', format: 'csv', path: 'a.csv', columnMapping: { notAField: 'x' },
    }).success, false, 'a mistyped internal field must 400, not silently do nothing');
    assert.equal(schemas.createImportSchema.safeParse({
        provider: 'a', format: 'csv', path: 'a.csv', columnMapping: { cityName: 'town' },
    }).success, true);
});

// --- source path safety ------------------------------------------------------------------

test('source paths cannot escape the import directory', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'imports-root-'));
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'outside-'));
    fs.writeFileSync(path.join(root, 'ok.csv'), 'name\nA\n');
    fs.writeFileSync(path.join(outside, 'secret.csv'), 'name\nSECRET\n');

    const prev = process.env.DIRECTORY_IMPORT_SOURCE_DIR;
    process.env.DIRECTORY_IMPORT_SOURCE_DIR = root;
    // Required because the module caches nothing but reads env per call — reload to be sure.
    delete require.cache[require.resolve('../../service/directory/importSourceService')];
    const { resolveSourcePath } = require('../../service/directory/importSourceService');

    try {
        assert.ok(resolveSourcePath('ok.csv').endsWith('ok.csv'));
        assert.throws(() => resolveSourcePath('../outside/secret.csv'), /escapes the import directory|not found/);
        assert.throws(() => resolveSourcePath('/etc/passwd'), /escapes the import directory|not found/);
        assert.throws(() => resolveSourcePath(''), /required/);

        // A symlink inside the directory pointing outside must not defeat the check.
        const link = path.join(root, 'link.csv');
        fs.symlinkSync(path.join(outside, 'secret.csv'), link);
        assert.throws(() => resolveSourcePath('link.csv'), /escapes the import directory/);
    } finally {
        if (prev === undefined) delete process.env.DIRECTORY_IMPORT_SOURCE_DIR;
        else process.env.DIRECTORY_IMPORT_SOURCE_DIR = prev;
    }
});
