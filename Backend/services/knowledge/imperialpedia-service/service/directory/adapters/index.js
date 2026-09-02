'use strict';

const { CsvSourceAdapter } = require('./csvSourceAdapter');
const { NdjsonSourceAdapter } = require('./ndjsonSourceAdapter');
const { ApiSourceAdapter } = require('./apiSourceAdapter');
const { SourceAdapter, mapRow, DEFAULT_COLUMN_MAPPING } = require('./sourceAdapter');

// Adapter registry. `format` in a batch's source_config selects one; adding an API-feed
// adapter later is one entry here and one class, with no pipeline changes.
const ADAPTERS = {
    csv: CsvSourceAdapter,
    ndjson: NdjsonSourceAdapter,
    json: NdjsonSourceAdapter, // legacy alias — Prompt 1 batches used source_type 'json'
    // Abstract: registering a concrete API provider means subclassing ApiSourceAdapter and
    // adding it here. The base class throws on fetchPage(), so a misconfigured 'api' provider
    // fails loudly at import time rather than silently importing nothing.
    api: ApiSourceAdapter,
};

function createAdapter(format, options) {
    const Adapter = ADAPTERS[format];
    if (!Adapter) {
        throw new Error(`Unknown source format "${format}". Registered: ${Object.keys(ADAPTERS).join(', ')}`);
    }
    return new Adapter(options);
}

module.exports = {
    ADAPTERS,
    createAdapter,
    CsvSourceAdapter,
    NdjsonSourceAdapter,
    SourceAdapter,
    ApiSourceAdapter,
    mapRow,
    DEFAULT_COLUMN_MAPPING,
};
