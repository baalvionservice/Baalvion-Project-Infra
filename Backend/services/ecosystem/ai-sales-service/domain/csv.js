'use strict';

class CsvError extends Error {}

const DELIMITERS = [',', ';', '\t'];

function detectDelimiter(text) {
    const header = text.split(/\r?\n/, 1)[0];
    const count = (d) => header.split(d).length - 1;
    return DELIMITERS.reduce((best, d) => (count(d) > count(best) ? d : best), ',');
}

/** RFC 4180 reader: quoted fields may contain delimiters, newlines and doubled quotes. */
function parseCsv(input) {
    const text = String(input).replace(/^\uFEFF/, '');
    const delimiter = detectDelimiter(text);
    const records = [];
    let record = [];
    let field = '';
    let quoted = false;

    const endField = () => { record.push(field); field = ''; };
    const endRecord = () => {
        endField();
        if (record.some((v) => v.trim() !== '')) records.push(record);
        record = [];
    };

    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (quoted) {
            if (ch !== '"') field += ch;
            else if (text[i + 1] === '"') { field += '"'; i += 1; }
            else quoted = false;
        } else if (ch === '"' && field === '') quoted = true;
        else if (ch === delimiter) endField();
        else if (ch === '\n') endRecord();
        else if (ch !== '\r') field += ch;
    }
    if (quoted) throw new CsvError('A quoted value is never closed. Re-export the file as CSV.');
    if (field !== '' || record.length) endRecord();

    if (!records.length) throw new CsvError('The file is empty.');
    const headers = records[0].map((h) => h.trim());
    return { headers, rows: records.slice(1) };
}

module.exports = { parseCsv, CsvError };
