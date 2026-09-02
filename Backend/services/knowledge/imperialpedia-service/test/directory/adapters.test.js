'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { CsvSourceAdapter } = require('../../service/directory/adapters/csvSourceAdapter');
const { NdjsonSourceAdapter } = require('../../service/directory/adapters/ndjsonSourceAdapter');
const { createAdapter, mapRow } = require('../../service/directory/adapters');

const tmp = (name, content) => {
    const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dirimport-')), name);
    fs.writeFileSync(p, content, 'utf8');
    return p;
};

async function collect(adapter) {
    const out = [];
    for await (const record of adapter.records()) out.push(record);
    return out;
}

test('CSV adapter maps provider columns onto the internal record shape', async () => {
    const file = tmp('a.csv',
        'business_name,country,state,city,address,postal_code,phone,website,latitude,longitude,category\n' +
        'Acme Ltd,United States,Texas,Austin,1 Congress Ave,78701,+1 512 555 0100,https://acme.example.com,30.2672,-97.7431,Restaurants\n');

    const [record] = await collect(new CsvSourceAdapter({ filePath: file }));
    assert.equal(record.rowNumber, 1);
    assert.equal(record.normalized.name, 'Acme Ltd');
    assert.equal(record.normalized.countryName, 'United States');
    assert.equal(record.normalized.regionName, 'Texas');
    assert.equal(record.normalized.cityName, 'Austin');
    assert.equal(record.normalized.addressLine1, '1 Congress Ave');
    assert.equal(record.normalized.postalCode, '78701');
    assert.equal(record.normalized.latitude, 30.2672);
    assert.deepEqual(record.normalized.categories, ['Restaurants']);
});

test('header names are normalised so casing and spacing do not matter', async () => {
    const file = tmp('b.csv', '"Business Name","City Name"\nAcme,Austin\n');
    const [record] = await collect(new CsvSourceAdapter({ filePath: file }));
    assert.equal(record.normalized.name, 'Acme');
    assert.equal(record.normalized.cityName, 'Austin');
});

test('a custom column mapping overrides the defaults', async () => {
    const file = tmp('c.csv', 'shop_title,town\nBeta Shop,Dublin\n');
    const [record] = await collect(new CsvSourceAdapter({
        filePath: file,
        columnMapping: { name: 'shop_title', cityName: 'town' },
    }));
    assert.equal(record.normalized.name, 'Beta Shop');
    assert.equal(record.normalized.cityName, 'Dublin');
});

test('multi-value category cells are split', async () => {
    const file = tmp('d.csv', 'name,category\nAcme,"Restaurants; Cafes"\n');
    const [record] = await collect(new CsvSourceAdapter({ filePath: file }));
    assert.deepEqual(record.normalized.categories, ['Restaurants', 'Cafes']);
});

test('empty cells become null, not empty strings', async () => {
    // '' must not overwrite real data on a re-import, so absence and emptiness are the same.
    const file = tmp('e.csv', 'name,phone,website\nAcme,,\n');
    const [record] = await collect(new CsvSourceAdapter({ filePath: file }));
    assert.equal(record.normalized.phone, null);
    assert.equal(record.normalized.website, null);
});

test('CSV adapter streams a large file without buffering it', async () => {
    const rows = 50000;
    const lines = ['name,city,external_id'];
    for (let i = 1; i <= rows; i += 1) lines.push(`Business ${i},Austin,ext-${i}`);
    const file = tmp('big.csv', lines.join('\n') + '\n');

    const before = process.memoryUsage().heapUsed;
    let count = 0;
    let last = null;
    for await (const record of new CsvSourceAdapter({ filePath: file }).records()) {
        count += 1;
        last = record;
    }
    const growthMb = (process.memoryUsage().heapUsed - before) / 1024 / 1024;

    assert.equal(count, rows);
    assert.equal(last.normalized.name, `Business ${rows}`);
    assert.equal(last.normalized.sourceReference, `ext-${rows}`);
    // Streaming, so heap growth must not scale with file size. Generous bound — the point is
    // that it is nothing like the ~3MB the file itself occupies per-row-materialised.
    assert.ok(growthMb < 60, `heap grew ${growthMb.toFixed(1)}MB — adapter may be buffering`);
});

test('NDJSON adapter produces the same record shape as CSV', async () => {
    const file = tmp('a.ndjson',
        JSON.stringify({ name: 'Acme Ltd', country: 'United States', city: 'Austin', external_id: 'x1' }) + '\n' +
        JSON.stringify({ business_name: 'Beta', country: 'Ireland', city: 'Dublin' }) + '\n');

    const records = await collect(new NdjsonSourceAdapter({ filePath: file }));
    assert.equal(records.length, 2);
    assert.equal(records[0].normalized.name, 'Acme Ltd');
    assert.equal(records[0].normalized.sourceReference, 'x1');
    assert.equal(records[1].normalized.name, 'Beta');
    assert.equal(records[1].normalized.cityName, 'Dublin');
});

test('a malformed NDJSON line is a failed record, not a failed import', async () => {
    const file = tmp('bad.ndjson',
        JSON.stringify({ name: 'Good' }) + '\n' +
        '{ not valid json\n' +
        JSON.stringify({ name: 'Also good' }) + '\n');

    const records = await collect(new NdjsonSourceAdapter({ filePath: file }));
    assert.equal(records.length, 3, 'the bad line must still be surfaced as a record');
    assert.ok(records[1].raw.__parse_error, 'the bad line carries a parse-error marker');
    assert.equal(records[2].normalized.name, 'Also good', 'processing continues past the bad line');
});

test('blank lines are skipped rather than producing empty records', async () => {
    const file = tmp('blank.csv', 'name,city\nAcme,Austin\n\n\nBeta,Dublin\n');
    const records = await collect(new CsvSourceAdapter({ filePath: file }));
    assert.equal(records.length, 2);
});

test('the adapter registry resolves formats and rejects unknown ones', () => {
    assert.ok(createAdapter('csv', { filePath: '/tmp/x.csv' }) instanceof CsvSourceAdapter);
    assert.ok(createAdapter('ndjson', { filePath: '/tmp/x.ndjson' }) instanceof NdjsonSourceAdapter);
    // 'json' is the legacy alias used by Prompt 1 batches.
    assert.ok(createAdapter('json', { filePath: '/tmp/x.ndjson' }) instanceof NdjsonSourceAdapter);
    assert.throws(() => createAdapter('xml', { filePath: '/tmp/x' }), /Unknown source format/);
});

test('mapRow tolerates a row missing every optional column', () => {
    const normalized = mapRow({ name: 'Only A Name' });
    assert.equal(normalized.name, 'Only A Name');
    assert.equal(normalized.cityName, null);
    assert.deepEqual(normalized.categories, []);
});
