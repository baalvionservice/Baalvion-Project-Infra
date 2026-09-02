'use strict';

const fs = require('fs');
const readline = require('readline');
const { SourceAdapter } = require('./sourceAdapter');

// NDJSON adapter, kept behaviourally compatible with the original NdjsonFileSource from
// Prompt 1 (line-delimited, streamed, a malformed line is a failed RECORD not a failed
// import) but reshaped onto the common SourceAdapter contract so both formats flow through
// one pipeline.
class NdjsonSourceAdapter extends SourceAdapter {
    constructor({ filePath, columnMapping = {} } = {}) {
        super({ columnMapping });
        if (!filePath) throw new Error('NdjsonSourceAdapter requires a filePath');
        this.filePath = filePath;
    }

    async *rawRows() {
        const stream = fs.createReadStream(this.filePath, { encoding: 'utf8' });
        const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
        let rowNumber = 0;

        for await (const line of rl) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            rowNumber += 1;
            try {
                yield { rowNumber, raw: JSON.parse(trimmed) };
            } catch (err) {
                // Marker consumed by the validator, which records a failed row and moves on.
                yield { rowNumber, raw: { __parse_error: err.message, __raw_line: trimmed.slice(0, 500) } };
            }
        }
    }
}

module.exports = { NdjsonSourceAdapter };
