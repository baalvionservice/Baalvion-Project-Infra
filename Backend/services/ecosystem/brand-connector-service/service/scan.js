'use strict';
// Virus scanning before an upload is stored. The ClamAV protocol code follows
// trade-service/lib/virusScan.js (another bounded context, so it is not imported).
const net = require('net');

// The standard anti-virus test file, assembled at runtime so this source never trips a scanner.
const EICAR = ['X5O!P%@AP[4\\PZX54(P^)7CC)7}', '$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'].join('');

const clamd = (buffer, host, port, timeoutMs = 20_000) => new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let response = '';
    const timer = setTimeout(() => { socket.destroy(); reject(new Error('scanner timed out')); }, timeoutMs);
    const length = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n, 0); return b; };
    socket.on('connect', () => {
        socket.write('zINSTREAM\0');
        for (let i = 0; i < buffer.length; i += 65536) {
            const chunk = buffer.subarray(i, i + 65536);
            socket.write(length(chunk.length));
            socket.write(chunk);
        }
        socket.write(length(0));
    });
    socket.on('data', (d) => { response += d.toString('utf8'); });
    socket.on('error', (err) => { clearTimeout(timer); reject(err); });
    socket.on('end', () => {
        clearTimeout(timer);
        if (/\sFOUND\b/.test(response)) return resolve('infected');
        if (/:\s*OK\b/.test(response)) return resolve('clean');
        return reject(new Error(`unexpected scanner reply: ${response.slice(0, 80)}`));
    });
});

/**
 * 'clean', 'infected', 'not_scanned' (no scanner and none required) or 'unavailable'.
 * Production requires a scanner unless MEDIA_SCAN_REQUIRED=false.
 */
const scan = async (buffer, env = process.env) => {
    if (buffer.includes(EICAR)) return 'infected';
    if (!env.CLAMAV_HOST) {
        const required = env.MEDIA_SCAN_REQUIRED ? env.MEDIA_SCAN_REQUIRED !== 'false' : env.NODE_ENV === 'production';
        return required ? 'unavailable' : 'not_scanned';
    }
    try {
        return await clamd(buffer, env.CLAMAV_HOST, Number(env.CLAMAV_PORT || 3310));
    } catch (err) {
        console.error('[BrandConnector] virus scan failed:', err.message);
        return 'unavailable';
    }
};

module.exports = { scan, EICAR };
