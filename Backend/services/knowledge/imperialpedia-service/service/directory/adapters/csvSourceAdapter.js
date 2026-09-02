'use strict';

const fs = require('fs');
const { SourceAdapter } = require('./sourceAdapter');
const { parseCsvStream } = require('./csvParser');

// CSV adapter. Streams from disk — never readFileSync — so file size is bounded by disk, not
// RAM. Header names are normalised (trimmed, lowercased, spaces/dashes -> underscore) so
// "Business Name", "business name" and "business_name" all resolve to the same key and the
// column mapping does not have to enumerate casing variants.
class CsvSourceAdapter extends SourceAdapter {
    constructor({ filePath, delimiter = ',', quote = '"', hasHeader = true, columnMapping = {}, encoding = 'utf8' } = {}) {
        super({ columnMapping });
        if (!filePath) throw new Error('CsvSourceAdapter requires a filePath');
        this.filePath = filePath;
        this.delimiter = delimiter;
        this.quote = quote;
        this.hasHeader = hasHeader;
        this.encoding = encoding;
    }

    static normalizeHeader(header) {
        return String(header || '')
            .replace(/^﻿/, '')
            .trim()
            .toLowerCase()
            .replace(/[\s-]+/g, '_')
            .replace(/[^a-z0-9_]/g, '');
    }

    async *rawRows() {
        // encoding set on the stream so StringDecoder handles multi-byte characters split
        // across chunk boundaries — reading Buffers and calling toString per chunk would
        // corrupt any UTF-8 character unlucky enough to straddle a 64KB boundary.
        const stream = fs.createReadStream(this.filePath, { encoding: this.encoding });

        let header = null;
        let rowNumber = 0;

        for await (const cells of parseCsvStream(stream, { delimiter: this.delimiter, quote: this.quote })) {
            // Skip blank lines rather than emitting an all-null record.
            if (cells.length === 1 && cells[0].trim() === '') continue;

            if (this.hasHeader && header === null) {
                header = cells.map(CsvSourceAdapter.normalizeHeader);
                continue;
            }

            rowNumber += 1;
            const raw = {};
            if (header) {
                header.forEach((key, i) => {
                    if (key) raw[key] = cells[i] !== undefined ? cells[i] : null;
                });
            } else {
                // Headerless files address columns positionally: column_1, column_2, ...
                cells.forEach((value, i) => { raw[`column_${i + 1}`] = value; });
            }
            yield { rowNumber, raw };
        }
    }
}

module.exports = { CsvSourceAdapter };
