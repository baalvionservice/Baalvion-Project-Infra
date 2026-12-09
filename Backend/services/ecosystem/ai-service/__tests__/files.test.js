'use strict';
const crypto = require('node:crypto');
const net = require('node:net');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.JWT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' });
process.env.FAL_KEY = 'test-fal-key';
process.env.RATE_LIMIT_IP_PER_MIN = '100000';
process.env.RATE_LIMIT_UPLOAD_PER_MIN = '1000';
process.env.MAX_UPLOAD_BYTES = String(64 * 1024);
process.env.MAX_AUDIO_UPLOAD_BYTES = String(64 * 1024);
process.env.MAX_VIDEO_UPLOAD_BYTES = String(128 * 1024);

const request = require('supertest');
const { db, resetSchema, openForCustomers } = require('./helpers');
const app = require('../index');
const files = require('../service/files');
const settings = require('../service/settings');
const privacy = require('../service/privacy');
const moderation = require('../service/moderation');
const { stripMetadata } = require('../utils/stripMetadata');

function token(sub) {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const head = enc({ alg: 'RS256', typ: 'JWT' });
    const body = enc({ sub, iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 900, jti: crypto.randomUUID(), sid: 's', org_id: 'o', email_verified: true, roles: [], permissions: [] });
    return `Bearer ${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
}

const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    data.copy(out, 8);
    return out;
};
function png({ text = null, salt = 0 } = {}) {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(512, 0); ihdr.writeUInt32BE(512, 4); ihdr[8] = 8; ihdr[9] = 6;
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr),
        ...(text ? [chunk('tEXt', Buffer.from(text))] : []), chunk('IDAT', Buffer.from([salt, 1, 2, 3])), chunk('IEND', Buffer.alloc(0)),
    ]);
}

const segment = (marker, data) => {
    const out = Buffer.alloc(4 + data.length);
    out[0] = 0xff; out[1] = marker;
    out.writeUInt16BE(data.length + 2, 2);
    data.copy(out, 4);
    return out;
};
// A JPEG whose EXIF says "rotate 90" and carries a recognisable location string.
function jpeg() {
    const tiff = Buffer.alloc(26);
    tiff.write('II', 0, 'latin1'); tiff.writeUInt16LE(42, 2); tiff.writeUInt32LE(8, 4); tiff.writeUInt16LE(1, 8);
    tiff.writeUInt16LE(0x0112, 10); tiff.writeUInt16LE(3, 12); tiff.writeUInt32LE(1, 14); tiff.writeUInt16LE(6, 18);
    const exif = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, Buffer.from('GPS-28.6139N-77.2090E')]);
    const sof = Buffer.from([8, 0x02, 0x00, 0x02, 0x00, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
    return Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xe1, exif), segment(0xc0, sof), segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([0x11, 0x22, 0xff, 0xd9])]);
}
const mp4 = () => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(200, 1)]);

beforeAll(async () => {
    await resetSchema();
    await openForCustomers();
});
afterAll(() => db.pool.end());

const put = (t, body, extra = {}) => {
    const r = request(app).post('/v1/uploads').set('Authorization', t).set('Content-Type', 'application/octet-stream');
    for (const [k, v] of Object.entries(extra)) r.set(k, v);
    return r.send(body);
};
const fetchFile = (url) => request(app).get(new URL(url).pathname).buffer(true).parse((res, done) => {
    const parts = [];
    res.on('data', (d) => parts.push(d));
    res.on('end', () => done(null, Buffer.concat(parts)));
});

describe('photo metadata', () => {
    test('JPEG loses its location but keeps its orientation', () => {
        const { buffer, stripped } = stripMetadata(jpeg(), 'image/jpeg');
        expect(stripped).toBe(true);
        expect(buffer.includes('GPS-28')).toBe(false);
        expect(buffer.includes('Exif')).toBe(true);
        expect(buffer.subarray(-4)).toEqual(Buffer.from([0x11, 0x22, 0xff, 0xd9]));
    });
    test('PNG text chunks are removed and the image data kept', () => {
        const { buffer } = stripMetadata(png({ text: 'Location\0home' }), 'image/png');
        expect(buffer.includes('home')).toBe(false);
        expect(buffer).toEqual(png());
    });
    test('a file we cannot parse is left alone and not called clean', () => {
        const bad = Buffer.from([0xff, 0xd8, 0x00, 0x01]);
        expect(stripMetadata(bad, 'image/jpeg')).toEqual({ buffer: bad, stripped: false });
    });
    test('the stored upload is the scrubbed one', async () => {
        const t = token('photographer');
        const res = await put(t, jpeg(), { 'X-Filename': 'holiday.jpg' }).expect(201);
        expect(res.body.data).toMatchObject({ kind: 'image', metadataStripped: true, scanStatus: 'not_scanned', width: 512, height: 512 });
        const file = await fetchFile(res.body.data.url).expect(200);
        expect(file.body.includes('GPS-28')).toBe(false);
        expect(file.body.length).toBe(res.body.data.bytes);
    });
});

describe('uploads', () => {
    test('video is accepted, can be read in ranges, and other types are refused', async () => {
        const t = token('filmer');
        const res = await put(t, mp4(), { 'X-Filename': 'clip.mp4' }).expect(201);
        expect(res.body.data).toMatchObject({ kind: 'video', contentType: 'video/mp4' });
        const part = await fetchFile(res.body.data.url).set('Range', 'bytes=0-9').expect(206);
        expect(part.body.length).toBe(10);
        await put(t, Buffer.from('<html><script>alert(1)</script></html>')).expect(400);
        await put(t, Buffer.alloc(0)).expect(400);
    });

    test('a JSON content type does not get the file parsed as JSON', async () => {
        const res = await request(app).post('/v1/uploads').set('Authorization', token('jsoner')).set('Content-Type', 'application/json').serialize((b) => b).send(png()).expect(201);
        expect(res.body.data.kind).toBe('image');
    });

    test('size limits depend on the kind of file', async () => {
        const t = token('big');
        const big = Buffer.concat([mp4(), Buffer.alloc(80 * 1024)]);
        await put(t, big).expect(201);
        await put(t, Buffer.concat([png(), Buffer.alloc(80 * 1024)])).expect(413);
        await put(t, Buffer.concat([mp4(), Buffer.alloc(200 * 1024)])).expect(413);
    });

    test('files belong to one person', async () => {
        const mine = (await put(token('owner-a'), png()).expect(201)).body.data;
        const other = token('owner-b');
        await request(app).delete(`/v1/uploads/${mine.id}`).set('Authorization', other).expect(404);
        expect((await request(app).get('/v1/uploads').set('Authorization', other).expect(200)).body.data).toEqual([]);
        await request(app).post('/v1/generations').set('Authorization', other)
            .send({ modelId: 'flux-dev-i2i', params: { prompt: 'x', image: { type: 'upload', id: mine.id } } }).expect(400);
    });
});

describe('developer file API', () => {
    let key;
    let other;
    beforeAll(async () => {
        const make = async (sub) => (await request(app).post('/v1/developer/keys').set('Authorization', token(sub)).send({ name: 'k' }).expect(201)).body.data.key;
        key = await make('dev-1');
        other = await make('dev-2');
    });
    const as = (k, r) => r.set('Authorization', `Bearer ${k}`);

    test('upload, list, fetch and delete; expiry defaults to seven days', async () => {
        const up = await as(key, request(app).post('/api/v1/uploads')).set('Content-Type', 'image/png').set('X-Filename', 'a.png').send(png({ salt: 7 })).expect(201);
        const days = (new Date(up.body.data.expiresAt) - Date.now()) / 86_400_000;
        expect(days).toBeGreaterThan(6.9);
        expect(days).toBeLessThanOrEqual(7);
        expect(up.body.data.source).toBe('api');
        const list = await as(key, request(app).get('/api/v1/uploads')).expect(200);
        expect(list.body.data.map((f) => f.id)).toContain(up.body.data.id);
        await as(other, request(app).get(`/api/v1/uploads/${up.body.data.id}`)).expect(404);
        await as(other, request(app).delete(`/api/v1/uploads/${up.body.data.id}`)).expect(404);
        await as(key, request(app).get(`/api/v1/uploads/${up.body.data.id}`)).expect(200);
        await as(key, request(app).delete(`/api/v1/uploads/${up.body.data.id}`)).expect(200);
        await as(key, request(app).get(`/api/v1/uploads/${up.body.data.id}`)).expect(404);
        await privacy.drainDeletions();
        await fetchFile(up.body.data.url).expect(404);
    });

    test('an uploaded file can feed a generation, and not after it expires', async () => {
        const up = await as(key, request(app).post('/api/v1/uploads')).set('X-Expires-In', '600').send(png({ salt: 8 })).expect(201);
        const send = () => as(key, request(app).post('/api/v1/generations')).send({ model: 'flux-dev-i2i', prompt: 'paint it', parameters: { image: { type: 'upload', id: up.body.data.id } } });
        // Out of credits is fine: it proves the file resolved.
        expect([202, 402]).toContain((await send()).status);
        await db.query("UPDATE uploads SET expires_at = now() - interval '1 second' WHERE id = $1", [up.body.data.id]);
        expect((await send()).status).toBe(400);
        expect(await files.expireDue()).toBeGreaterThan(0);
        expect((await db.query('SELECT deleted_at FROM uploads WHERE id = $1', [up.body.data.id])).rows[0].deleted_at).not.toBeNull();
    });

    test('an expiry outside the allowed range is refused', async () => {
        await as(key, request(app).post('/api/v1/uploads')).set('X-Expires-In', '5').send(png()).expect(400);
        await as(key, request(app).post('/api/v1/uploads')).set('X-Expires-In', 'tomorrow').send(png()).expect(400);
    });
});

describe('malware scanning', () => {
    let server;
    let reply = 'stream: OK';
    let received = 0;
    beforeAll((done) => {
        // Speaks just enough of clamd's INSTREAM to answer once the zero-length chunk arrives.
        // The command, then length-prefixed chunks until a zero length.
        const finished = (buf) => {
            let at = 'zINSTREAM\0'.length;
            while (at + 4 <= buf.length) {
                const length = buf.readUInt32BE(at);
                if (length === 0) return true;
                at += 4 + length;
            }
            return false;
        };
        server = net.createServer((socket) => {
            let buf = Buffer.alloc(0);
            let answered = false;
            socket.on('data', (d) => {
                buf = Buffer.concat([buf, d]);
                if (!answered && finished(buf)) {
                    answered = true;
                    received = buf.length;
                    socket.end(`${reply}\0`);
                }
            });
        }).listen(0, '127.0.0.1', done);
        server.on('listening', () => { process.env.CLAMAV_PORT = String(server.address().port); });
    });
    afterAll((done) => {
        delete process.env.SCANNER;
        delete process.env.SCANNER_REQUIRED;
        server.close(done);
    });

    test('a clean verdict is recorded and an infected file refused', async () => {
        process.env.SCANNER = 'clamav';
        const t = token('scanned');
        const ok = await put(t, png({ salt: 1 })).expect(201);
        expect(ok.body.data.scanStatus).toBe('clean');
        expect(received).toBeGreaterThan(png().length);
        reply = 'stream: Eicar-Test-Signature FOUND';
        const bad = await put(t, png({ salt: 2 })).expect(400);
        expect(bad.body.error.code).toBe('MALWARE_DETECTED');
    });

    test('when scanning is required and the scanner is down, nothing is accepted', async () => {
        process.env.SCANNER = 'clamav';
        process.env.CLAMAV_PORT = '1';
        const t = token('unscanned');
        const lenient = await put(t, png({ salt: 3 })).expect(201);
        expect(lenient.body.data.scanStatus).toBe('error');
        process.env.SCANNER_REQUIRED = 'true';
        const refused = await put(t, png({ salt: 4 })).expect(503);
        expect(refused.body.error.code).toBe('SCAN_UNAVAILABLE');
    });

    test('when scanning is required, an unreadable verdict, a scanner switched off and an infected file are all refused', async () => {
        process.env.SCANNER_REQUIRED = 'true';
        process.env.CLAMAV_PORT = String(server.address().port);
        const t = token('strict');
        process.env.SCANNER = 'clamav';
        reply = 'stream: size limit exceeded. ERROR';
        expect((await put(t, png({ salt: 11 })).expect(503)).body.error.code).toBe('SCAN_UNAVAILABLE');
        reply = 'stream: Eicar-Test-Signature FOUND';
        expect((await put(t, png({ salt: 12 })).expect(400)).body.error.code).toBe('MALWARE_DETECTED');
        process.env.SCANNER = 'none';
        expect((await put(t, png({ salt: 13 })).expect(503)).body.error.code).toBe('SCAN_UNAVAILABLE');
        reply = 'stream: OK';
        process.env.SCANNER = 'clamav';
        expect((await put(t, png({ salt: 14 })).expect(201)).body.data.scanStatus).toBe('clean');
    });
});

describe('content rules', () => {
    test('a blocked term stops a prompt but not a word that merely contains it', async () => {
        await db.tx((c) => settings.set(c, 'moderation_blocked_terms', ['ass', 'forbidden thing'], null));
        settings.invalidate();
        await expect(moderation.screenText('a Forbidden Thing, please')).rejects.toMatchObject({ code: 'CONTENT_NOT_ALLOWED' });
        await expect(moderation.screenText('a classic assembly')).resolves.toBeUndefined();
        const res = await request(app).post('/v1/generations').set('Authorization', token('rude')).send({ modelId: 'flux-schnell', params: { prompt: 'the forbidden thing' } }).expect(400);
        expect(res.body.error.code).toBe('CONTENT_NOT_ALLOWED');
        await db.tx((c) => settings.set(c, 'moderation_blocked_terms', [], null));
        settings.invalidate();
    });

    test('a report leads to removal, and the same file cannot come back', async () => {
        const t = token('reported');
        const bytes = png({ salt: 9 });
        const up = (await put(t, bytes).expect(201)).body.data;
        await request(app).post('/v1/reports').set('Authorization', token('stranger')).send({ targetType: 'upload', targetId: up.id, reason: 'bad file' }).expect(404);
        await request(app).post('/v1/reports').set('Authorization', t).send({ targetType: 'upload', targetId: up.id, reason: 'bad file' }).expect(201);
        const [report] = await moderation.openReports();
        const { rows: [staff] } = await db.query("INSERT INTO users (platform_subject) VALUES ('mod') RETURNING id");
        await moderation.takeDown(staff.id, report.target_type, report.target_id, 'unlawful');
        await privacy.drainDeletions();
        await fetchFile(up.url).expect(404);
        expect(await moderation.openReports()).toEqual([]);
        const again = await put(t, bytes).expect(400);
        expect(again.body.error.code).toBe('CONTENT_NOT_ALLOWED');
    });
});
