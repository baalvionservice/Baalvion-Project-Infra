'use strict';
/**
 * Reads and checks the product rule data files in data/product-rules. A file that breaks any check is
 * refused as a whole, so a half-checked rule never reaches an order.
 */
const fs = require('fs');
const path = require('path');

const KINDS = ['document', 'licence', 'inspection', 'restriction', 'duty', 'note'];
const DIRECTIONS = ['export', 'import'];
const STATUSES = ['draft', 'verified', 'retired'];
const DOC_TYPES = require('../../lib/documentValidation').DOC_TYPES;

function checkRule(r, where) {
    const bad = (m) => { throw new Error(`${where}: ${m}`); };
    if (!/^[0-9]{4,10}$/.test(String(r.hsPrefix || ''))) bad('hsPrefix must be 4 to 10 digits');
    if (!/^[A-Z]{2}$/.test(String(r.country || ''))) bad('country must be a two-letter code in capitals');
    if (!DIRECTIONS.includes(r.direction)) bad(`direction must be one of ${DIRECTIONS.join(', ')}`);
    if (!KINDS.includes(r.kind)) bad(`kind must be one of ${KINDS.join(', ')}`);
    if (!r.title || r.title.trim().length < 3 || r.title.length > 160) bad('title must be 3 to 160 characters');
    if (!r.detail || r.detail.trim().length < 3 || r.detail.length > 1200) bad('detail must be 3 to 1200 characters');
    if (r.documentType != null && !(DOC_TYPES || []).includes(r.documentType)) bad(`documentType "${r.documentType}" is not a document type on the platform`);
    if (r.kind !== 'document' && r.documentType) bad('only a document rule can name a documentType');
    if (!r.sourceName || r.sourceName.trim().length < 3) bad('sourceName is required: name the government body or page');
    if (!/^https:\/\/[^\s]+$/.test(String(r.sourceUrl || ''))) bad('sourceUrl must be an https link to the official page');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.checkedOn || '')) || Number.isNaN(Date.parse(r.checkedOn))) bad('checkedOn must be the date you checked the source, like 2026-12-17');
    if (!STATUSES.includes(r.status || 'draft')) bad(`status must be one of ${STATUSES.join(', ')}`);
}

function loadFiles(dir) {
    const out = [];
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
        let data;
        try { data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { throw new Error(`${f}: not valid JSON (${e.message})`); }
        if (!Array.isArray(data.rules)) throw new Error(`${f}: expected an object with a "rules" list`);
        const seen = new Set();
        data.rules.forEach((r, i) => {
            checkRule(r, `${f} rule ${i + 1}`);
            const key = [r.hsPrefix, r.country, r.direction, r.kind, r.title].join('|');
            if (seen.has(key)) throw new Error(`${f} rule ${i + 1}: duplicate of an earlier rule`);
            seen.add(key);
            out.push({ ...r, status: r.status || 'draft', file: f });
        });
    }
    return out;
}

module.exports = { loadFiles, checkRule, KINDS, DIRECTIONS, STATUSES };
