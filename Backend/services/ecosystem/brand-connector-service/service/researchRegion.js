'use strict';
// Which country a visitor is in, worked out from their internet address with the free DB-IP "IP to Country Lite" file
// (CC BY 4.0: pages that use it link to db-ip.com). Only the two-letter country is ever kept, never the address.
// With no file, or an address it does not know, the country is null and nothing is restricted.
const fs = require('fs');
const net = require('net');
const zlib = require('zlib');
const { promisify } = require('util');

const gunzip = promisify(zlib.gunzip);
const RECHECK = 3_600_000;

const v4 = (ip) => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);
/** The first 64 bits of an IPv6 address; countries are never split more finely than that. */
const v6 = (ip) => {
    const [head, tail] = ip.split('%')[0].split('::');
    const words = (s) => (s ? s.split(':').flatMap((w) => (w.includes('.') ? [(v4(w) >>> 16).toString(16), (v4(w) & 0xffff).toString(16)] : [w])) : []);
    const a = words(head);
    const b = words(tail);
    const all = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
    return all.slice(0, 4).reduce((n, w) => (n << 16n) | BigInt(parseInt(w || '0', 16)), 0n);
};
const plain = (ip) => { const s = String(ip || '').trim(); const m = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i); return m ? m[1] : s; };

const PRIVATE = new net.BlockList();
for (const [a, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]]) PRIVATE.addSubnet(a, bits, 'ipv4');
for (const [a, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10]]) PRIVATE.addSubnet(a, bits, 'ipv6');
const isPublic = (ip) => { const kind = net.isIP(ip); return Boolean(kind) && !PRIVATE.check(ip, kind === 4 ? 'ipv4' : 'ipv6'); };

/**
 * The visitor's address: the nearest public one in the forwarding chain. Our front proxy replaces whatever a browser claims with the
 * address it really saw, and the hops behind it are all private, so reading from the right cannot be steered by the visitor. Pure.
 */
const clientIp = (forwardedFor, remoteAddress) => {
    const chain = [...String(forwardedFor || '').split(','), remoteAddress].map(plain).filter(Boolean);
    for (let i = chain.length - 1; i >= 0; i -= 1) if (isPublic(chain[i])) return chain[i];
    return null;
};

/** Builds a lookup from "start,end,CC" lines sorted by address, as DB-IP ships them. Kept in flat typed arrays: ~700,000 ranges. Pure. */
const build = (text) => {
    const raw = { 4: { start: [], end: [], cc: [] }, 6: { start: [], end: [], cc: [] } };
    const names = [];
    const index = new Map();
    for (let at = 0; at < text.length;) {
        let stop = text.indexOf('\n', at);
        if (stop === -1) stop = text.length;
        const [a, b, c] = text.slice(at, stop).replace(/["\r]/g, '').split(',');
        at = stop + 1;
        const kind = c ? net.isIP(a) : 0;
        if (!kind || net.isIP(b) !== kind) continue;
        if (!index.has(c)) { index.set(c, names.length); names.push(/^[A-Z]{2}$/.test(c) && c !== 'ZZ' ? c : null); }
        raw[kind].start.push(kind === 4 ? v4(a) : v6(a));
        raw[kind].end.push(kind === 4 ? v4(b) : v6(b));
        raw[kind].cc.push(index.get(c));
    }
    const pack = (t, Numbers) => ({ start: Numbers.from(t.start), end: Numbers.from(t.end), cc: Uint16Array.from(t.cc) });
    const four = pack(raw[4], Uint32Array);
    const six = pack(raw[6], BigUint64Array);
    const find = (t, n) => {
        let lo = 0; let hi = t.start.length - 1;
        while (lo <= hi) { const mid = (lo + hi) >> 1; if (t.start[mid] <= n) lo = mid + 1; else hi = mid - 1; }
        return hi >= 0 && n <= t.end[hi] ? names[t.cc[hi]] : null;
    };
    return {
        size: four.start.length + six.start.length,
        country: (ip) => { const s = plain(ip); const kind = net.isIP(s); return kind === 4 ? find(four, v4(s)) : kind === 6 ? find(six, v6(s)) : null; },
    };
};

let table = null;
let loadedAt = 0;
let stamp = 0;
let loading = null;
const refresh = async () => {
    const file = process.env.RESEARCH_GEOIP_FILE;
    if (!file) return;
    try {
        // One open handle, so the date checked and the bytes read belong to the same file even while the monthly update swaps it.
        const handle = await fs.promises.open(file, 'r');
        let raw; let mtimeMs;
        try {
            ({ mtimeMs } = await handle.stat());
            if (table && mtimeMs === stamp) return;
            raw = await handle.readFile();
        } finally { await handle.close(); }
        const next = build((file.endsWith('.gz') ? await gunzip(raw) : raw).toString('utf8'));
        if (!next.size) throw new Error('no address ranges in the file');
        table = next; stamp = mtimeMs;
    } catch (err) { console.warn(`[research] country file not usable: ${err.message}`); }
};
const ready = async (now = Date.now()) => {
    if (!loading && (!loadedAt || now - loadedAt > RECHECK)) { loadedAt = now; loading = refresh().finally(() => { loading = null; }); }
    if (!table && loading) await loading;
    return Boolean(table);
};

const countryOfRequest = async (req) => {
    if (!(await ready())) return null;
    const ip = clientIp(req.headers?.['x-forwarded-for'], req.socket?.remoteAddress);
    return ip ? table.country(ip) : null;
};

/** Currencies sold only to people in certain countries, as "INR:IN,BRL:BR|PT". Rupee prices are for India unless this says otherwise. Pure. */
const rules = (text = process.env.RESEARCH_LOCAL_CURRENCIES ?? 'INR:IN') => Object.fromEntries(
    String(text).split(',').map((r) => r.trim().toUpperCase().split(':')).filter(([c, list]) => /^[A-Z]{3}$/.test(c) && list)
        .map(([c, list]) => [c, list.split('|').map((s) => s.trim()).filter(Boolean)]));
/** Pure. An unknown country is never refused: better a few strays than locking out real local customers. */
const allowed = (currency, country, set = rules()) => !set[currency] || !country || set[currency].includes(country);
const closedTo = (country, set = rules()) => Object.keys(set).filter((c) => !allowed(c, country, set));

/** Notes which country a signed-in person was last seen in. Never allowed to break the request it rides on. */
const seen = new Map();
const remember = async (req, res, next) => {
    try {
        const userId = String(req.auth.userId);
        const country = req.auth.isImpersonation ? null : await countryOfRequest(req);
        const mark = `${country}:${new Date().toISOString().slice(0, 10)}`;
        if (country && seen.get(userId) !== mark) {
            const db = require('../models');
            const row = await db.MediaResearchUserRegion.findByPk(userId);
            if (row) await row.update({ country, last_seen_at: new Date() });
            else await db.MediaResearchUserRegion.create({ user_id: userId, country, first_seen_at: new Date(), last_seen_at: new Date() });
            if (seen.size > 50_000) seen.clear();
            seen.set(userId, mark);
        }
    } catch (err) { console.warn(`[research] could not note a country: ${err.message}`); }
    return next();
};
const forget = async (userId) => { seen.delete(String(userId)); await require('../models').MediaResearchUserRegion.destroy({ where: { user_id: String(userId) } }); };

module.exports = { clientIp, build, rules, allowed, closedTo, countryOfRequest, ready, remember, forget };
