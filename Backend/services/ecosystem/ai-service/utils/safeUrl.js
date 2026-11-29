'use strict';
const dns = require('node:dns/promises');
const net = require('node:net');

function privateAddress(ip) {
    if (net.isIPv4(ip)) {
        const [a, b] = ip.split('.').map(Number);
        return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
            || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
    }
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return privateAddress(v.slice(7));
    return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
}

// For customer-supplied callback URLs. Checked at registration and again before every
// delivery, since DNS can be repointed at an internal address after the first check.
async function assertPublicHttps(raw) {
    let u;
    try { u = new URL(raw); } catch { throw Object.assign(new Error('Not a valid URL.'), { userFacing: true }); }
    if (u.protocol !== 'https:') throw Object.assign(new Error('Webhook URLs must use https.'), { userFacing: true });
    if (u.username || u.password) throw Object.assign(new Error('Webhook URLs cannot contain credentials.'), { userFacing: true });
    const host = u.hostname.replace(/^\[|\]$/g, '');
    const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
    if (!addrs.length) throw Object.assign(new Error('That host does not resolve.'), { userFacing: true });
    if (addrs.some((a) => privateAddress(a.address))) throw Object.assign(new Error('Webhook URLs must point to a public address.'), { userFacing: true });
    return u;
}

module.exports = { assertPublicHttps, privateAddress };
