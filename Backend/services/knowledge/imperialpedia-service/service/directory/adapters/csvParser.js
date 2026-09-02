'use strict';

// Incremental RFC 4180 CSV parser.
//
// Written as a character state machine fed by stream chunks rather than a line splitter,
// because a CSV field may legally contain the delimiter, quotes and newlines. Splitting on
// "\n" corrupts any address field containing a line break — a very common shape in business
// data — and the corruption is silent.
//
// Nothing here buffers more than one row, so a multi-gigabyte file costs constant memory.

const DEFAULT_DELIMITER = ',';
const DEFAULT_QUOTE = '"';

class CsvRowAssembler {
    constructor({ delimiter = DEFAULT_DELIMITER, quote = DEFAULT_QUOTE } = {}) {
        if (delimiter.length !== 1) throw new Error('CSV delimiter must be a single character');
        this.delimiter = delimiter;
        this.quote = quote;
        this.field = '';
        this.row = [];
        this.inQuotes = false;
        // Set after a quote is seen inside a quoted field: the NEXT character decides whether
        // it was an escaped quote ("") or the end of the field.
        this.pendingQuote = false;
        this.fieldWasQuoted = false;
        this.sawAnyChar = false;
    }

    /** Feeds one chunk, returning any complete rows it produced. */
    push(chunk) {
        const rows = [];
        for (const ch of chunk) {
            this.consume(ch, rows);
        }
        return rows;
    }

    consume(ch, rows) {
        // Strip a UTF-8 BOM, but only at the very start of the file — a U+FEFF anywhere else
        // is real data.
        if (!this.sawAnyChar) {
            this.sawAnyChar = true;
            if (ch === '﻿') return;
        }

        if (this.pendingQuote) {
            this.pendingQuote = false;
            if (ch === this.quote) {
                // "" inside a quoted field is a literal quote.
                this.field += this.quote;
                return;
            }
            // The quote closed the field; fall through and handle `ch` unquoted.
            this.inQuotes = false;
        }

        if (this.inQuotes) {
            if (ch === this.quote) this.pendingQuote = true;
            else this.field += ch;
            return;
        }

        if (ch === this.quote && this.field === '') {
            this.inQuotes = true;
            this.fieldWasQuoted = true;
            return;
        }
        if (ch === this.delimiter) {
            this.endField();
            return;
        }
        if (ch === '\n') {
            this.endField();
            rows.push(this.row);
            this.row = [];
            return;
        }
        // A bare \r is only ever the first half of \r\n in practice; dropping it here keeps
        // Windows-authored files from carrying a trailing \r into every last field.
        if (ch === '\r') return;

        this.field += ch;
    }

    endField() {
        this.row.push(this.field);
        this.field = '';
        this.fieldWasQuoted = false;
    }

    /** Flushes the final row when the file does not end with a newline. */
    end() {
        if (this.inQuotes || this.pendingQuote) {
            // Unterminated quote — surface it rather than silently truncating the file.
            if (this.pendingQuote) this.inQuotes = false;
            else throw new Error('CSV ended inside an unterminated quoted field');
        }
        if (this.field !== '' || this.row.length > 0) {
            this.endField();
            const row = this.row;
            this.row = [];
            return [row];
        }
        return [];
    }
}

/** Async generator of raw string arrays, one per CSV row. */
async function* parseCsvStream(readable, options = {}) {
    const assembler = new CsvRowAssembler(options);
    for await (const chunk of readable) {
        for (const row of assembler.push(typeof chunk === 'string' ? chunk : chunk.toString('utf8'))) {
            yield row;
        }
    }
    for (const row of assembler.end()) yield row;
}

/** Convenience for tests and small inputs — never used on a real dataset. */
function parseCsvString(text, options = {}) {
    const assembler = new CsvRowAssembler(options);
    const rows = assembler.push(text);
    return rows.concat(assembler.end());
}

module.exports = { CsvRowAssembler, parseCsvStream, parseCsvString, DEFAULT_DELIMITER, DEFAULT_QUOTE };
