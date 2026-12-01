'use strict';
const crypto = require('node:crypto');
const fal = require('../providers/fal');
const { privateAddress } = require('../utils/safeUrl');
const { sniff, imageSize } = require('../utils/media');
const { MODELS } = require('../registry/seed');
const engine = require('../registry/engine');

describe('fal webhook signature', () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
    const body = Buffer.from(JSON.stringify({ request_id: 'r1', status: 'OK' }));
    const sign = (ts, payload = body, requestId = 'r1') => {
        const msg = ['r1', 'u1', String(ts), crypto.createHash('sha256').update(payload).digest('hex')].join('\n');
        return {
            'x-fal-webhook-request-id': requestId,
            'x-fal-webhook-user-id': 'u1',
            'x-fal-webhook-timestamp': String(ts),
            'x-fal-webhook-signature': crypto.sign(null, Buffer.from(msg), privateKey).toString('hex'),
        };
    };
    const now = Date.now();
    const ts = Math.floor(now / 1000);

    test('accepts a correctly signed delivery', async () => {
        expect(await fal.verifyWebhook(sign(ts), body, { keys: [publicKey], now })).toEqual({ ok: true, requestId: 'r1' });
    });
    test('rejects a tampered body', async () => {
        expect((await fal.verifyWebhook(sign(ts), Buffer.from('{"status":"ERROR"}'), { keys: [publicKey], now })).ok).toBe(false);
    });
    test('rejects a stale timestamp', async () => {
        expect(await fal.verifyWebhook(sign(ts - 301), body, { keys: [publicKey], now })).toEqual({ ok: false, reason: 'stale' });
    });
    test('rejects a key it does not trust', async () => {
        const other = crypto.generateKeyPairSync('ed25519').publicKey;
        expect((await fal.verifyWebhook(sign(ts), body, { keys: [other], now })).ok).toBe(false);
    });
    test('rejects missing headers', async () => {
        expect((await fal.verifyWebhook({}, body, { keys: [publicKey], now })).reason).toBe('missing_headers');
    });
});

describe('private address detection', () => {
    test.each(['127.0.0.1', '10.2.3.4', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', '::ffff:10.0.0.1'])('%s is private', (ip) => {
        expect(privateAddress(ip)).toBe(true);
    });
    test.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'])('%s is public', (ip) => {
        expect(privateAddress(ip)).toBe(false);
    });
});

describe('media sniffing', () => {
    test('jpeg dimensions come from the SOF marker', () => {
        const sof = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20, 0x03, 0, 0, 0, 0, 0, 0, 0]);
        expect(sniff(sof).type).toBe('image/jpeg');
        expect(imageSize(sof, 'image/jpeg')).toEqual({ width: 800, height: 600 });
    });
    test('text dressed up as an image is not an image', () => {
        expect(sniff(Buffer.from('GIF89a<script>alert(1)</script>'))).toBeNull();
    });
});

describe('registry invariants', () => {
    const media = { image: { url: 'https://x/i.png', width: 1000, height: 1000 }, mask: { url: 'https://x/m.png' }, audio: { url: 'https://x/a.mp3' } };
    const sample = (m) => Object.fromEntries(m.params.filter((p) => p.type !== 'media')
        .map((p) => [p.name, p.default ?? (p.type === 'text' ? (p.required ? 'x' : undefined) : p.type === 'int' ? undefined : undefined)])
        .filter(([, v]) => v !== undefined));

    test('ids are unique and every model builds a request and prices it', () => {
        const ids = MODELS.map((m) => m.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const m of MODELS) {
            const model = { ...m, constraints: m.constraints || {} };
            const input = engine.buildInput(model, sample(m), media);
            expect(JSON.stringify(input)).not.toContain('"$');
            expect(m.outputMap.kind).toBeDefined();
            const cost = engine.cost(model, sample(m), media);
            if (m.pricing) expect(cost).toBeGreaterThan(0);
            else expect(cost).toBeNull();
        }
    });
    test('every required media input reaches the provider request', () => {
        for (const m of MODELS) {
            const input = JSON.stringify(engine.buildInput({ ...m, constraints: m.constraints || {} }, sample(m), media));
            for (const p of m.params.filter((x) => x.type === 'media')) expect(input).toContain(media[p.name].url);
        }
    });
    test('standard sizes stay under one billed megapixel', () => {
        const { standard, mp64 } = engine.SIZE_TABLES;
        for (const [w, h] of Object.values(standard.standard)) expect(engine.billedMegapixels(w, h)).toBe(1);
        for (const [w, h] of Object.values(standard.hd)) expect(engine.billedMegapixels(w, h)).toBe(2);
        for (const [w, h] of [...Object.values(standard.standard), ...Object.values(standard.hd)]) { expect(w % 16).toBe(0); expect(h % 16).toBe(0); }
        // Runware accepts multiples of 64 up to 1440.
        for (const [w, h] of Object.values(mp64.standard)) { expect(w % 64).toBe(0); expect(h % 64).toBe(0); expect(Math.max(w, h)).toBeLessThanOrEqual(1440); }
    });
    test('multipliers and per-option prices apply', () => {
        const by = (id) => ({ ...MODELS.find((m) => m.id === id), constraints: {} });
        expect(engine.cost(by('hunyuan3d-v2'), { textured_mesh: true })).toBe(480000);
        expect(engine.cost(by('real-esrgan-runware'), { upscale_factor: '4' })).toBe(1300);
        expect(engine.cost(by('kling-3-t2v'), { duration: '10' })).toBe(1400000);
    });
});

describe('production file storage', () => {
    const { spawnSync } = require('node:child_process');
    const file = require.resolve('../config/appConfig');
    const start = (storage) => spawnSync(process.execPath, ['-e', `require(${JSON.stringify(file)})`], {
        cwd: require('node:os').tmpdir(),
        env: { PATH: process.env.PATH, NODE_PATH: require('node:path').join(__dirname, '..', 'node_modules'), NODE_ENV: 'production', SECRETS_KEY: 'a'.repeat(64), JWT_PUBLIC_KEY: 'test', ...storage },
        encoding: 'utf8',
    });

    test('accepts object storage', () => {
        expect(start({ STORAGE_DRIVER: 's3' }).status).toBe(0);
    });
    test('refuses a local disk that was not asked for', () => {
        const run = start({ STORAGE_DRIVER: 'local', STORAGE_LOCAL_DIR: '/data/storage' });
        expect(run.status).not.toBe(0);
        expect(run.stderr).toContain('STORAGE_DRIVER must be s3');
    });
    test('refuses a folder that would be lost with the container', () => {
        expect(start({ STORAGE_DRIVER: 'local', STORAGE_LOCAL_IN_PRODUCTION: 'true', STORAGE_LOCAL_DIR: './.storage' }).status).not.toBe(0);
    });
    test('accepts a kept disk when asked for by name', () => {
        expect(start({ STORAGE_DRIVER: 'local', STORAGE_LOCAL_IN_PRODUCTION: 'true', STORAGE_LOCAL_DIR: '/data/storage' }).status).toBe(0);
    });
});
