'use strict';

// A cell a spreadsheet would execute ("=HYPERLINK(...)") is prefixed with an apostrophe.
const FORMULA = /^[=+\-@\t\r]/;

function cell(v) {
    if (v === null || v === undefined) return '';
    let s = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (FORMULA.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const toCsv = (columns, rows) => [columns.map((c) => cell(c.label)).join(','), ...rows.map((r) => columns.map((c) => cell(r[c.key])).join(','))].join('\r\n') + '\r\n';

module.exports = { toCsv, cell };
