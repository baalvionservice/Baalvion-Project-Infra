'use strict';
// Malware scanning hook for uploads. Nothing is scanned unless SCANNER=clamav points at a clamd
// daemon we run ourselves; files then record "not_scanned" so nobody mistakes them for clean.
const fs = require('node:fs');
const net = require('node:net');

const settings = () => ({
    driver: process.env.SCANNER || 'none',
    host: process.env.CLAMAV_HOST || '127.0.0.1',
    port: Number(process.env.CLAMAV_PORT || 3310),
    // When true, a file that cannot be scanned is refused.
    required: /^(1|true|yes)$/i.test(process.env.SCANNER_REQUIRED || ''),
    timeoutMs: Number(process.env.SCANNER_TIMEOUT_MS || 60_000),
});

// clamd INSTREAM: length-prefixed chunks, a zero length to finish, one line back.
function instream(path, { host, port, timeoutMs }) {
    return new Promise((resolve, reject) => {
        const socket = net.connect({ host, port });
        let reply = '';
        socket.setTimeout(timeoutMs, () => socket.destroy(new Error('scanner timed out')));
        socket.on('error', reject);
        socket.on('data', (d) => { reply += d.toString(); });
        socket.on('close', () => resolve(reply.replace(/\0/g, '').trim()));
        socket.on('connect', () => {
            socket.write('zINSTREAM\0');
            const file = fs.createReadStream(path, { highWaterMark: 64 * 1024 });
            file.on('error', (err) => socket.destroy(err));
            file.on('data', (chunk) => {
                const size = Buffer.alloc(4);
                size.writeUInt32BE(chunk.length);
                socket.write(size);
                if (!socket.write(chunk)) {
                    file.pause();
                    socket.once('drain', () => file.resume());
                }
            });
            file.on('end', () => socket.write(Buffer.alloc(4)));
        });
    });
}

// -> { status: 'clean' | 'infected' | 'not_scanned' | 'error', detail }
async function scan(path) {
    const cfg = settings();
    if (cfg.driver !== 'clamav') return { status: 'not_scanned', detail: null };
    try {
        const reply = await instream(path, cfg);
        if (/\bOK$/.test(reply)) return { status: 'clean', detail: null };
        const found = /^stream: (.+) FOUND$/.exec(reply);
        if (found) return { status: 'infected', detail: found[1] };
        return { status: 'error', detail: reply.slice(0, 200) };
    } catch (err) {
        return { status: 'error', detail: err.message };
    }
}

module.exports = { scan, settings };
