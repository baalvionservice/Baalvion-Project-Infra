'use strict';
const dnsCallback = require('node:dns');
const dns = require('node:dns/promises');
const https = require('node:https');
const net = require('node:net');

// Everything that is not an ordinary public address. BlockList also applies the IPv4 rules to
// IPv4-mapped IPv6 ("::ffff:7f00:1"), which is how URL parsing writes "[::ffff:127.0.0.1]".
const reserved = new net.BlockList();
for (const [address, prefix] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
    ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
    ['224.0.0.0', 3],
]) reserved.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [
    ['::', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 32], ['2001:db8::', 32], ['2002::', 16],
    ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
]) reserved.addSubnet(address, prefix, 'ipv6');

function privateAddress(ip) {
    const family = net.isIP(ip);
    if (!family) return true;
    return reserved.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

const refuse = (message) => Object.assign(new Error(message), { userFacing: true });
const NOT_PUBLIC = 'Webhook URLs must point to a public address.';

// For customer-supplied callback URLs. Checked at registration and again before every delivery.
async function assertPublicHttps(raw) {
    let u;
    try { u = new URL(raw); } catch { throw refuse('Not a valid URL.'); }
    if (u.protocol !== 'https:') throw refuse('Webhook URLs must use https.');
    if (u.username || u.password) throw refuse('Webhook URLs cannot contain credentials.');
    const host = u.hostname.replace(/^\[|\]$/g, '');
    const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
    if (!addrs.length) throw refuse('That host does not resolve.');
    if (addrs.some((a) => privateAddress(a.address))) throw refuse(NOT_PUBLIC);
    return u;
}

// The resolver the connection itself uses. A host can answer with a public address when checked
// and an internal one a moment later; checking here leaves no moment in between.
function publicLookup(hostname, options, callback) {
    dnsCallback.lookup(hostname, { ...options, all: true }, (err, addrs) => {
        if (err) return callback(err);
        if (!addrs.length || addrs.some((a) => privateAddress(a.address))) return callback(refuse(NOT_PUBLIC));
        return options.all ? callback(null, addrs) : callback(null, addrs[0].address, addrs[0].family);
    });
}

// POST to a customer's URL. Redirects are not followed and the response body is discarded.
async function postPublic(raw, { headers = {}, body, timeoutMs = 10_000 }) {
    const url = await assertPublicHttps(raw);
    return new Promise((resolve, reject) => {
        const req = https.request(url, {
            method: 'POST',
            // A fresh connection every time, so none opened without the check is reused.
            agent: false,
            lookup: publicLookup,
            signal: AbortSignal.timeout(timeoutMs),
            headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
        }, (res) => {
            res.resume();
            resolve({ status: res.statusCode });
        });
        req.on('error', reject);
        req.end(body);
    });
}

module.exports = { assertPublicHttps, privateAddress, publicLookup, postPublic };
