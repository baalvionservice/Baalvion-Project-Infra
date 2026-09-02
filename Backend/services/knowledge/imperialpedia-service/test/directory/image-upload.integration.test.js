'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
const express = require('express');
const { Op } = require('sequelize');

// Storage root must be set BEFORE config is read, so uploads land in a throwaway directory
// rather than the configured production path.
const TMP_ROOT = path.join(os.tmpdir(), `directory-images-test-${process.pid}`);
process.env.DIRECTORY_STORAGE_LOCAL_ROOT = TMP_ROOT;
process.env.DIRECTORY_STORAGE_PROVIDER = 'local';

// MUST be first: installs a throwaway RSA key before any module reads config, so these
// requests go through the REAL auth middleware with genuinely signed tokens.
const auth = require('./helpers/testAuth');
const { db, isDatabaseAvailable } = require('./helpers/testDb');

const sharp = require('sharp');
const businessService = require('../../service/directory/businessService');
const claimService = require('../../service/directory/claimService');
const storage = require('../../service/directory/storage');
const profileService = require('../../service/directory/profileService');
const statsService = require('../../service/directory/statsService');
const uploadService = require('../../service/directory/imageUploadService');

// The complete owner-image lifecycle: upload -> validation -> quarantine -> moderation ->
// public, and every way that path must refuse to run.
//
// The assertion that matters most is not "the API said no" — it is that an unapproved file is
// absent from PUBLIC STORAGE. A status column claiming an image is pending means nothing if
// the bytes are already fetchable, so the storage layer is checked directly throughout.

const PREFIX = 'acc-img';
const USER_OWNER = 'img-owner-1';
const USER_STRANGER = 'img-stranger-2';
const USER_PENDING = 'img-pending-3';
const USER_ADMIN = 'img-admin-4';

let available = false;
let server = null;
let baseUrl = '';
const fx = {};

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/directory', require('../../routes/directoryRoutes'));
    app.use('/admin/directory', require('../../routes/directoryAdminRoutes'));
    app.use(require('../../middleware/errorMiddleware').notFoundHandler);
    app.use(require('../../middleware/errorMiddleware').errorHandler);
    return app;
}

async function call(method, path, { as = null, roles = [], body = null } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (as) Object.assign(headers, auth.authHeader(as, roles));
    const response = await fetch(`${baseUrl}${path}`, {
        method, headers, body: body ? JSON.stringify(body) : undefined,
    });
    const json = await response.json().catch(() => null);
    return { status: response.status, body: json && json.data, error: json && json.error };
}

/** Posts a file as multipart/form-data, exactly as a browser would. */
async function upload(businessId, file, { as = null, roles = [], fields = {} } = {}) {
    const boundary = `----test${Date.now()}${Math.random().toString(16).slice(2)}`;
    const chunks = [];
    for (const [name, value] of Object.entries(fields)) {
        chunks.push(Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
    }
    for (const f of [].concat(file)) {
        chunks.push(Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${f.filename}"\r\n`
            + `Content-Type: ${f.contentType}\r\n\r\n`));
        chunks.push(f.data);
        chunks.push(Buffer.from('\r\n'));
    }
    chunks.push(Buffer.from(`--${boundary}--\r\n`));

    const headers = { 'Content-Type': `multipart/form-data; boundary=${boundary}` };
    if (as) Object.assign(headers, auth.authHeader(as, roles));

    const response = await fetch(`${baseUrl}/directory/owned/${businessId}/images`, {
        method: 'POST', headers, body: Buffer.concat(chunks),
    });
    const json = await response.json().catch(() => null);
    return { status: response.status, body: json && json.data, error: json && json.error };
}

// --- synthetic image fixtures -----------------------------------------------------------
// Generated rather than committed: a repository of binary blobs is unreviewable, and sharp
// can produce a genuinely valid file of each format on demand.
const makeJpeg = (w = 800, h = 600) => sharp({
    create: { width: w, height: h, channels: 3, background: { r: 40, g: 90, b: 140 } },
}).jpeg().toBuffer();
const makePng = (w = 800, h = 600) => sharp({
    create: { width: w, height: h, channels: 4, background: { r: 200, g: 80, b: 40, alpha: 1 } },
}).png().toBuffer();
const makeWebp = (w = 800, h = 600) => sharp({
    create: { width: w, height: h, channels: 3, background: { r: 20, g: 160, b: 90 } },
}).webp().toBuffer();

async function publicObjectExists(image) {
    if (!image?.storage_key) return false;
    return storage.exists(image.storage_key, { visibility: 'public' });
}

async function destroyFixture() {
    const businesses = await db.DirectoryBusiness.findAll({
        where: { source_reference: { [Op.like]: `${PREFIX}-%` } }, attributes: ['id'], raw: true,
    });
    const ids = businesses.map((b) => b.id);
    if (ids.length) {
        const images = await db.DirectoryBusinessImage.findAll({ where: { business_id: ids }, attributes: ['id'], raw: true });
        if (images.length) await db.DirectoryAuditLog.destroy({ where: { entity_id: images.map((i) => i.id) } });
        const claims = await db.DirectoryBusinessClaim.findAll({ where: { business_id: ids }, attributes: ['id'], raw: true });
        if (claims.length) await db.DirectoryAuditLog.destroy({ where: { entity_id: claims.map((c) => c.id) } });
        await db.DirectoryAuditLog.destroy({ where: { entity_id: ids } });
        await db.DirectoryBusinessImage.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessFieldOverride.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessClaim.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessCategory.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessSlugHistory.destroy({ where: { business_id: ids } });
        await db.DirectoryBusiness.destroy({ where: { id: ids } });
    }
    await db.DirectoryCategory.destroy({ where: { slug: `${PREFIX}-category` } });
    const country = await db.DirectoryCountry.findOne({ where: { slug: `${PREFIX}-country` } });
    if (country) {
        await db.DirectoryCity.destroy({ where: { country_id: country.id } });
        await db.DirectoryRegion.destroy({ where: { country_id: country.id } });
        await db.DirectoryCountry.destroy({ where: { id: country.id } });
    }
    await fs.rm(TMP_ROOT, { recursive: true, force: true }).catch(() => {});
}

test('setup', async (t) => {
    available = await isDatabaseAvailable();
    if (!available) return t.skip('no local Postgres');
    await destroyFixture();

    fx.country = await db.DirectoryCountry.create({
        name: 'Image Country', slug: `${PREFIX}-country`, iso2: 'QI', iso3: 'QII', is_active: true,
    });
    fx.region = await db.DirectoryRegion.create({
        country_id: fx.country.id, name: 'Image Region', slug: `${PREFIX}-region`, is_active: true,
    });
    fx.city = await db.DirectoryCity.create({
        country_id: fx.country.id, region_id: fx.region.id, name: 'Image City',
        slug: `${PREFIX}-city`, is_active: true,
    });
    fx.category = await db.DirectoryCategory.create({
        name: 'Image Category', slug: `${PREFIX}-category`, description: 'Synthetic.',
        path: `${PREFIX}-category`, depth: 0, is_active: true,
    });

    const base = {
        country_id: fx.country.id, region_id: fx.region.id, city_id: fx.city.id,
        category_ids: [fx.category.id], description: 'A synthetic fixture business.',
        address_line_1: '1 Image Way', phone: '+1 555 000 3000',
        website: 'https://image-fixture.example.com', email: 'owner@image-fixture.example.com',
    };

    fx.business = await businessService.createBusiness(db, {
        ...base, name: 'Image Fixture Business', source_reference: `${PREFIX}-1`,
    }, { runDuplicateCheck: false });
    await businessService.setStatus(db, fx.business, 'active');

    // An APPROVED claim for the owner — the only state that permits uploading.
    fx.claim = await db.DirectoryBusinessClaim.create({
        business_id: fx.business.id, claimant_user_id: USER_OWNER, status: 'approved',
        verification_method: 'manual_review', reviewer_id: USER_ADMIN, reviewed_at: new Date(),
    });
    await fx.business.update({ claimed_by_claim_id: fx.claim.id, verification_status: 'verified' });

    // A second business whose claim is only PENDING — asserts that submitting a claim does
    // not confer the ability to attach media.
    fx.pendingBusiness = await businessService.createBusiness(db, {
        ...base, name: 'Pending Claim Business', source_reference: `${PREFIX}-2`,
    }, { runDuplicateCheck: false });
    await businessService.setStatus(db, fx.pendingBusiness, 'active');
    await db.DirectoryBusinessClaim.create({
        business_id: fx.pendingBusiness.id, claimant_user_id: USER_PENDING, status: 'pending',
        verification_method: 'manual_review',
    });

    await statsService.recomputeAll(db);
    server = http.createServer(buildApp());
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

// --- authorization -----------------------------------------------------------------------

test('an unauthenticated upload is rejected', async (t) => {
    if (!available) return t.skip('no database');
    const res = await upload(fx.business.id, { filename: 'a.jpg', contentType: 'image/jpeg', data: await makeJpeg() });
    assert.equal(res.status, 401);
    assert.equal(await db.DirectoryBusinessImage.count({ where: { business_id: fx.business.id } }), 0);
});

test('a stranger cannot upload to a business they do not own', async (t) => {
    if (!available) return t.skip('no database');
    const res = await upload(fx.business.id, { filename: 'a.jpg', contentType: 'image/jpeg', data: await makeJpeg() },
        { as: USER_STRANGER });
    assert.equal(res.status, 403);
    assert.equal(res.error.code, 'NOT_CLAIM_OWNER');
});

test('a PENDING claimant cannot upload — submitting a claim is not owning one', async (t) => {
    if (!available) return t.skip('no database');
    // The distinction the whole gate rests on: they asserted ownership, they have not
    // established it, and until review they must not be able to attach media to the listing.
    const res = await upload(fx.pendingBusiness.id, { filename: 'a.jpg', contentType: 'image/jpeg', data: await makeJpeg() },
        { as: USER_PENDING });
    assert.equal(res.status, 403);
    assert.equal(await db.DirectoryBusinessImage.count({ where: { business_id: fx.pendingBusiness.id } }), 0);
});

// --- content validation --------------------------------------------------------------------

test('valid JPEG, PNG and WebP are accepted', async (t) => {
    if (!available) return t.skip('no database');
    for (const [name, make, mime] of [
        ['a.jpg', makeJpeg, 'image/jpeg'],
        ['b.png', makePng, 'image/png'],
        ['c.webp', makeWebp, 'image/webp'],
    ]) {
        const res = await upload(fx.business.id, { filename: name, contentType: mime, data: await make() },
            { as: USER_OWNER });
        assert.equal(res.status, 201, `${name}: ${JSON.stringify(res.error)}`);
        assert.equal(res.body.accepted.length, 1);
        // Accepted is not published.
        assert.equal(res.body.accepted[0].status, 'pending');
        assert.equal(res.body.accepted[0].url, null);
    }
    fx.images = await db.DirectoryBusinessImage.findAll({
        where: { business_id: fx.business.id }, order: [['created_at', 'ASC']],
    });
    assert.equal(fx.images.length, 3);
});

test('an accepted upload is in QUARANTINE and not in public storage', async (t) => {
    if (!available) return t.skip('no database');
    const image = fx.images[0];
    assert.equal(image.status, 'pending');
    assert.ok(image.quarantine_key, 'the original is stored');
    // The decisive check: the bytes are not reachable from the public subtree. A status column
    // is not a security boundary; the absence of the object is.
    assert.equal(await publicObjectExists(image), false,
        'an unapproved image must not exist in public storage');
    assert.equal(await storage.exists(image.quarantine_key, { visibility: 'quarantine' }), true);
});

test('a pending image never reaches the public profile', async (t) => {
    if (!available) return t.skip('no database');
    const loaded = await profileService.loadForProfile(db, fx.business.id);
    const dto = profileService.serializeProfile(loaded, {});
    assert.equal(dto.images.length, 0, 'no pending image may appear on a public profile');

    const res = await call('GET',
        `/directory/${fx.country.slug}/${fx.region.slug}/${fx.city.slug}/${fx.category.slug}/${fx.business.slug}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.business.images.length, 0);
});

test('a file whose bytes contradict its name and type is rejected', async (t) => {
    if (!available) return t.skip('no database');
    const before = await db.DirectoryBusinessImage.count({ where: { business_id: fx.business.id } });
    const disguises = [
        ['evil.jpg', 'image/jpeg', Buffer.from('<html><body><script>alert(1)</script></body></html>')],
        ['evil.png', 'image/png', Buffer.from('#!/usr/bin/env node\nrequire("child_process").exec("id")')],
        ['evil.jpg', 'image/jpeg', Buffer.from('%PDF-1.7\n%fake pdf content here padding padding')],
        ['evil.webp', 'image/webp', Buffer.from('PK\x03\x04 zip archive bytes padding padding padding')],
    ];
    for (const [filename, contentType, data] of disguises) {
        const res = await upload(fx.business.id, { filename, contentType, data }, { as: USER_OWNER });
        assert.equal(res.status, 422, `${filename} must be rejected`);
        assert.equal(res.body.accepted.length, 0);
        assert.equal(res.body.rejected[0].code, 'UNSUPPORTED_IMAGE_TYPE',
            `${filename}: the declared type is irrelevant — the bytes decide`);
    }
    assert.equal(await db.DirectoryBusinessImage.count({ where: { business_id: fx.business.id } }), before,
        'no row is created for a rejected file');
});

test('SVG is refused as a business image', async (t) => {
    if (!available) return t.skip('no database');
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    for (const [filename, contentType] of [['logo.svg', 'image/svg+xml'], ['logo.jpg', 'image/jpeg']]) {
        const res = await upload(fx.business.id, { filename, contentType, data: svg }, { as: USER_OWNER });
        assert.equal(res.status, 422);
        // An SVG is an executable document, not a photograph — refused whatever it is called.
        assert.match(res.body.rejected[0].message, /SVG/i);
    }
});

test('a JPEG header with a corrupt body fails the decode step', async (t) => {
    if (!available) return t.skip('no database');
    // Passes the magic-byte check and is still not an image. This is why a signature match
    // alone is not sufficient and the file is actually decoded.
    const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2048, 0x41)]);
    const res = await upload(fx.business.id, { filename: 'broken.jpg', contentType: 'image/jpeg', data: fake },
        { as: USER_OWNER });
    assert.equal(res.status, 422);
    assert.match(res.body.rejected[0].code, /DECODE|PROCESSING/);
});

test('oversized and undersized images are rejected', async (t) => {
    if (!available) return t.skip('no database');
    const config = require('../../config/directoryConfig');

    const huge = Buffer.alloc(config.uploads.maxBytes + 1024, 0x00);
    Buffer.from([0xff, 0xd8, 0xff, 0xe0]).copy(huge);
    const tooBig = await upload(fx.business.id, { filename: 'huge.jpg', contentType: 'image/jpeg', data: huge },
        { as: USER_OWNER });
    assert.equal(tooBig.status, 422);
    assert.equal(tooBig.body.rejected[0].code, 'FILE_TOO_LARGE');

    // A tracking-pixel-sized image is not a business photograph.
    const tiny = await upload(fx.business.id, { filename: 'tiny.jpg', contentType: 'image/jpeg', data: await makeJpeg(10, 10) },
        { as: USER_OWNER });
    assert.equal(tiny.status, 422);
    assert.equal(tiny.body.rejected[0].code, 'IMAGE_TOO_SMALL');
});

test('uploaded images are re-encoded, dropping EXIF and GPS', async (t) => {
    if (!available) return t.skip('no database');
    // A phone photo carries GPS coordinates. Publishing the original would leak a location the
    // owner never intended to share, so the published file is re-encoded from decoded pixels.
    const withExif = await sharp({ create: { width: 900, height: 700, channels: 3, background: { r: 1, g: 2, b: 3 } } })
        .withExif({ IFD0: { Copyright: 'test', Software: 'fixture' } })
        .jpeg().toBuffer();
    const processed = await uploadService.validateAndNormalize(withExif, { filename: 'exif.jpg' });
    const publicMeta = await sharp(processed.publicImage.buffer).metadata();
    assert.equal(publicMeta.exif, undefined, 'EXIF must not survive into the published derivative');
    assert.ok(processed.thumbnail.bytes > 0);
});

// --- moderation ----------------------------------------------------------------------------

test('only a moderator can act on the queue', async (t) => {
    if (!available) return t.skip('no database');
    const image = fx.images[0];
    for (const [method, path] of [
        ['GET', '/admin/directory/images/pending'],
        ['POST', `/admin/directory/images/${image.id}/approve`],
        ['POST', `/admin/directory/images/${image.id}/reject`],
    ]) {
        // The owner is authenticated and owns the listing — and still may not moderate it.
        const res = await call(method, path, { as: USER_OWNER, body: method === 'POST' ? { reason: 'x' } : null });
        assert.equal(res.status, 403, `${method} ${path}`);
    }
});

test('approval publishes the image and it appears on the profile', async (t) => {
    if (!available) return t.skip('no database');
    const image = fx.images[0];

    const res = await call('POST', `/admin/directory/images/${image.id}/approve`, {
        as: USER_ADMIN, roles: ['admin'], body: { makePrimary: true },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.image.status, 'active');

    await image.reload();
    assert.equal(image.status, 'active');
    assert.equal(image.moderated_by, USER_ADMIN);
    assert.ok(image.moderated_at);
    // Now — and only now — the bytes exist in public storage.
    assert.equal(await publicObjectExists(image), true);
    // And the original is still in quarantine as the provenance record.
    assert.equal(await storage.exists(image.quarantine_key, { visibility: 'quarantine' }), true);

    const profile = await call('GET',
        `/directory/${fx.country.slug}/${fx.region.slug}/${fx.city.slug}/${fx.category.slug}/${fx.business.slug}`);
    assert.equal(profile.body.business.images.length, 1);
    assert.equal(profile.body.business.images[0].isPrimary, true);
    assert.ok(profile.body.business.images[0].url);
});

test('approval invalidates only the affected business surfaces', async (t) => {
    if (!available) return t.skip('no database');
    const image = fx.images[1];
    const res = await call('POST', `/admin/directory/images/${image.id}/approve`, {
        as: USER_ADMIN, roles: ['admin'], body: {},
    });
    assert.equal(res.status, 200);
    const paths = res.body.invalidatedPaths;
    assert.ok(paths.some((p) => p.endsWith(fx.business.slug)), 'the profile is purged');
    // Bounded: one image approval does not flush the directory.
    assert.ok(paths.length <= 8, `too many paths invalidated: ${paths.length}`);
    assert.ok(!paths.some((p) => p.endsWith('/sitemap.xml')),
        'an image change does not alter indexability, so the sitemap cache stands');
});

test('a rejected image never becomes public', async (t) => {
    if (!available) return t.skip('no database');
    const image = fx.images[2];
    const noReason = await call('POST', `/admin/directory/images/${image.id}/reject`, {
        as: USER_ADMIN, roles: ['admin'], body: {},
    });
    assert.equal(noReason.status, 400, 'a rejection must explain itself');

    const res = await call('POST', `/admin/directory/images/${image.id}/reject`, {
        as: USER_ADMIN, roles: ['admin'], body: { reason: 'Not a photograph of the business.' },
    });
    assert.equal(res.status, 200);
    await image.reload();
    assert.equal(image.status, 'rejected');
    assert.equal(await publicObjectExists(image), false);

    const profile = await call('GET',
        `/directory/${fx.country.slug}/${fx.region.slug}/${fx.city.slug}/${fx.category.slug}/${fx.business.slug}`);
    assert.ok(!profile.body.business.images.some((i) => i.id === image.id));
});

test('a pending or rejected image cannot be made primary', async (t) => {
    if (!available) return t.skip('no database');
    const rejected = fx.images[2];
    const res = await call('POST', `/admin/directory/images/${rejected.id}/primary`, {
        as: USER_ADMIN, roles: ['admin'], body: {},
    });
    assert.equal(res.status, 409);
    // A profile pointing at a rejected image would publish exactly what moderation prevented.
    assert.equal(res.error.code, 'NOT_ACTIVE');
});

test('exactly one image is primary at a time', async (t) => {
    if (!available) return t.skip('no database');
    const [first, second] = fx.images;
    const res = await call('POST', `/admin/directory/images/${second.id}/primary`, {
        as: USER_ADMIN, roles: ['admin'], body: {},
    });
    assert.equal(res.status, 200);

    const primaries = await db.DirectoryBusinessImage.count({
        where: { business_id: fx.business.id, is_primary: true, status: 'active' },
    });
    assert.equal(primaries, 1, 'a partial unique index also enforces this at the database level');
    await first.reload(); await second.reload();
    assert.equal(second.is_primary, true);
    assert.equal(first.is_primary, false);
});

test('removing the primary image promotes the next approved one', async (t) => {
    if (!available) return t.skip('no database');
    const primary = await db.DirectoryBusinessImage.findOne({
        where: { business_id: fx.business.id, is_primary: true },
    });
    const res = await call('POST', `/admin/directory/images/${primary.id}/remove`, {
        as: USER_ADMIN, roles: ['admin'], body: { reason: 'owner request' },
    });
    assert.equal(res.status, 200);

    await primary.reload();
    assert.equal(primary.status, 'removed');
    assert.equal(primary.is_primary, false);
    // The public object is gone, so the URL stops resolving — "removed" is not just a flag.
    assert.equal(await publicObjectExists(primary), false);

    const successor = await db.DirectoryBusinessImage.findOne({
        where: { business_id: fx.business.id, is_primary: true, status: 'active' },
    });
    assert.ok(successor, 'a remaining approved image takes over as primary');
    assert.notEqual(successor.id, primary.id);
});

// --- replacement, limits, provenance ----------------------------------------------------------

test('a new upload does not disturb the images already published', async (t) => {
    if (!available) return t.skip('no database');
    const activeBefore = await db.DirectoryBusinessImage.findAll({
        where: { business_id: fx.business.id, status: 'active' }, attributes: ['id'], raw: true,
    });
    const res = await upload(fx.business.id, { filename: 'new.jpg', contentType: 'image/jpeg', data: await makeJpeg(1024, 768) },
        { as: USER_OWNER, fields: { alt_text: 'The shopfront in daylight' } });
    assert.equal(res.status, 201);
    assert.equal(res.body.accepted[0].status, 'pending');

    const activeAfter = await db.DirectoryBusinessImage.findAll({
        where: { business_id: fx.business.id, status: 'active' }, attributes: ['id'], raw: true,
    });
    // The live gallery is untouched while the replacement waits for review.
    assert.deepEqual(activeAfter.map((i) => i.id).sort(), activeBefore.map((i) => i.id).sort());
});

test('the same file cannot be uploaded twice', async (t) => {
    if (!available) return t.skip('no database');
    const bytes = await makeJpeg(640, 480);
    const first = await upload(fx.business.id, { filename: 'dup.jpg', contentType: 'image/jpeg', data: bytes }, { as: USER_OWNER });
    assert.equal(first.status, 201);
    const second = await upload(fx.business.id, { filename: 'dup-again.jpg', contentType: 'image/jpeg', data: bytes }, { as: USER_OWNER });
    assert.equal(second.status, 422);
    assert.equal(second.body.rejected[0].code, 'DUPLICATE_IMAGE');
});

test('the per-request file limit is enforced', async (t) => {
    if (!available) return t.skip('no database');
    const config = require('../../config/directoryConfig');
    const files = [];
    for (let i = 0; i <= config.uploads.maxImagesPerRequest; i += 1) {
        files.push({ filename: `m${i}.jpg`, contentType: 'image/jpeg', data: await makeJpeg(400 + i, 300) });
    }
    const res = await upload(fx.business.id, files, { as: USER_OWNER });
    assert.equal(res.status, 413);
    assert.equal(res.error.code, 'TOO_MANY_FILES');
});

test('the per-business image limit is enforced', async (t) => {
    if (!available) return t.skip('no database');
    const config = require('../../config/directoryConfig');
    // Fill to the cap with rows directly, then prove the next upload is refused.
    const current = await db.DirectoryBusinessImage.count({
        where: { business_id: fx.business.id, status: ['pending', 'active'] },
    });
    for (let i = current; i < config.uploads.maxImagesPerBusiness; i += 1) {
        await db.DirectoryBusinessImage.create({
            business_id: fx.business.id, url: 'https://api.baalvion.com/x.jpg',
            status: 'pending', source_layer: 'owner', position: i,
            content_hash: `filler-${i}-${Date.now()}`,
        });
    }
    const res = await upload(fx.business.id, { filename: 'over.jpg', contentType: 'image/jpeg', data: await makeJpeg(500, 400) },
        { as: USER_OWNER });
    assert.equal(res.status, 422);
    assert.equal(res.body.rejected[0].code, 'IMAGE_LIMIT_REACHED');
});

test('every upload and moderation decision is audited', async (t) => {
    if (!available) return t.skip('no database');
    const actions = (await db.DirectoryAuditLog.findAll({
        where: { action: { [Op.like]: 'business.image%' } }, limit: 500,
    })).map((a) => a.action);

    for (const expected of [
        'business.image_upload_quarantined',
        'business.image_upload_rejected',
        'business.image_moderation_approved',
        'business.image_moderation_rejected',
        'business.image_removed',
        'business.image_primary_changed',
    ]) {
        assert.ok(actions.includes(expected), `missing audit action: ${expected}`);
    }

    // No image bytes anywhere in the log.
    const rows = await db.DirectoryAuditLog.findAll({ where: { entity_type: 'business_image' }, limit: 200 });
    for (const row of rows) {
        const serialized = JSON.stringify({ before: row.before, after: row.after });
        assert.ok(serialized.length < 2000, 'audit rows record metadata, never file content');
        assert.ok(!serialized.includes('\\u0000'));
    }
});

test('storage keys and uploader identity are never exposed publicly', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('GET',
        `/directory/${fx.country.slug}/${fx.region.slug}/${fx.city.slug}/${fx.category.slug}/${fx.business.slug}`);
    const serialized = JSON.stringify(res.body);
    assert.ok(!serialized.includes('quarantine'), 'no quarantine key in a public payload');
    assert.ok(!serialized.includes('storage_key'));
    assert.ok(!serialized.includes(USER_OWNER), 'the uploader is not disclosed publicly');
});

test('teardown', async (t) => {
    if (!available) return t.skip('no database');
    await destroyFixture();
    await statsService.recomputeAll(db);
    if (server) await new Promise((resolve) => server.close(resolve));
    await db.sequelize.close();
});
