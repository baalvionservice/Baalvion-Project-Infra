'use strict';
const db = require('../models');
const { AppError } = require('../utils/errors');

// The kinds of seller on the site. Each has its own application, so each has its own switch.
const TYPES = {
    channels: { label: 'YouTube channels and social accounts' },
    products: { label: 'Physical products' },
    tickets: { label: 'Event tickets' },
    classes: { label: 'Classes and live sessions' },
};
const CACHE_MS = 10 * 1000;
let cache = null;

async function load() {
    if (cache && cache.until > Date.now()) return cache.rows;
    const rows = await db.SellerTypeSetting.findAll();
    const byType = new Map(rows.map((r) => [r.type, r]));
    const out = Object.entries(TYPES).map(([type, { label }]) => {
        const r = byType.get(type);
        return { type, label, enabled: r ? !!r.enabled : true, note: (r && r.note) || '', updatedAt: r ? r.updatedAt : null, updatedBy: r ? r.updated_by : null };
    });
    cache = { rows: out, until: Date.now() + CACHE_MS };
    return out;
}

const list = () => load();

// What the public pages need: open or closed, and the reason only while closed.
async function publicStatus() {
    const rows = await load();
    return Object.fromEntries(rows.map((r) => [r.type, { open: r.enabled, note: r.enabled ? '' : r.note }]));
}

// Throws while the type is closed to new sellers. A settings failure never blocks anyone.
async function assertOpen(type) {
    let row;
    try { row = (await load()).find((r) => r.type === type); } catch (err) { console.error(JSON.stringify({ evt: 'seller_types.read_failed', message: err.message })); return; }
    if (row && !row.enabled) {
        throw new AppError('SELLER_TYPE_CLOSED', row.note || `${row.label} are not taking new sellers right now.`, 403);
    }
}

async function set(type, { enabled, note }, userId) {
    if (!TYPES[type]) throw new AppError('NOT_FOUND', 'Unknown seller type', 404);
    const patch = { enabled: !!enabled, note: note ? String(note).trim().slice(0, 300) : null, updated_by: String(userId) };
    const [row, created] = await db.SellerTypeSetting.findOrCreate({ where: { type }, defaults: { type, ...patch } });
    if (!created) await row.update(patch);
    cache = null;
    return (await load()).find((r) => r.type === type);
}

const clearCache = () => { cache = null; };

module.exports = { TYPES, list, publicStatus, assertOpen, set, clearCache };
