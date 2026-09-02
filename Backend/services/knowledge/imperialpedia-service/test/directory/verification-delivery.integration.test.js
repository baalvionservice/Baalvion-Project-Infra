'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { Op } = require('sequelize');

// Short cooldown so the resend tests do not sleep for a minute. Set before config is read.
process.env.DIRECTORY_VERIFICATION_RESEND_COOLDOWN = '0';
process.env.DIRECTORY_VERIFICATION_MAX_SENDS = '3';
process.env.DIRECTORY_VERIFICATION_PROVIDER = 'fake';

const auth = require('./helpers/testAuth');
const { db, isDatabaseAvailable } = require('./helpers/testDb');

const businessService = require('../../service/directory/businessService');
const claimService = require('../../service/directory/claimService');
const deliver = require('../../service/directory/delivery');
const fakeProvider = require('../../service/directory/delivery/fakeProvider');
const statsService = require('../../service/directory/statsService');
const config = require('../../config/directoryConfig');

// Claim verification delivery, end to end.
//
// The property the whole suite is built around: COMPLETING A CODE IS NOT AN APPROVAL. A
// correct code proves control of a contact channel and nothing else, and the claim must still
// be pending afterwards. Everything else here — rate limits, destination resolution, failure
// handling — exists so that proof cannot be manufactured or bypassed.
//
// The code itself is read only from the fake provider's in-process inbox. It never appears in
// an API response, and the suite asserts that too.

const PREFIX = 'acc-verify';
const USER_CLAIMANT = 'verify-claimant-1';
const USER_STRANGER = 'verify-stranger-2';
const USER_ADMIN = 'verify-admin-3';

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

/**
 * Creates a throwaway business plus a pending claim on it.
 *
 * A partial unique index permits only one live claim per business, so a test that needs its
 * own pending claim needs its own listing — sharing one would collide, which is the index
 * doing its job rather than a defect.
 */
let scratchCounter = 0;
async function scratchClaim(userId, verificationMethod = 'email_domain') {
    scratchCounter += 1;
    const suffix = `${PREFIX}-scratch-${scratchCounter}`;
    const business = await businessService.createBusiness(db, {
        name: `Scratch ${scratchCounter}`,
        country_id: fx.country.id, region_id: fx.region.id, city_id: fx.city.id,
        category_ids: [fx.category.id], address_line_1: '1 Scratch Way',
        website: `https://scratch-${scratchCounter}.example.com`,
        email: `owner@scratch-${scratchCounter}.example.com`,
        phone: '+1 555 000 5000',
        source_reference: suffix,
    }, { runDuplicateCheck: false });
    await businessService.setStatus(db, business, 'active');
    const claim = await db.DirectoryBusinessClaim.create({
        business_id: business.id, claimant_user_id: userId, status: 'pending', verification_method: verificationMethod,
    });
    return { business, claim };
}

async function destroyFixture() {
    const businesses = await db.DirectoryBusiness.findAll({
        where: { source_reference: { [Op.like]: `${PREFIX}-%` } }, attributes: ['id'], raw: true,
    });
    const ids = businesses.map((b) => b.id);
    if (ids.length) {
        const claims = await db.DirectoryBusinessClaim.findAll({ where: { business_id: ids }, attributes: ['id'], raw: true });
        if (claims.length) await db.DirectoryAuditLog.destroy({ where: { entity_id: claims.map((c) => c.id) } });
        await db.DirectoryAuditLog.destroy({ where: { entity_id: ids } });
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
    fakeProvider.clear();
    deliver.resetProvider();
}

test('setup', async (t) => {
    available = await isDatabaseAvailable();
    if (!available) return t.skip('no local Postgres');
    await destroyFixture();

    fx.country = await db.DirectoryCountry.create({
        name: 'Verify Country', slug: `${PREFIX}-country`, iso2: 'QV', iso3: 'QVV', is_active: true,
    });
    fx.region = await db.DirectoryRegion.create({
        country_id: fx.country.id, name: 'Verify Region', slug: `${PREFIX}-region`, is_active: true,
    });
    fx.city = await db.DirectoryCity.create({
        country_id: fx.country.id, region_id: fx.region.id, name: 'Verify City',
        slug: `${PREFIX}-city`, is_active: true,
    });
    fx.category = await db.DirectoryCategory.create({
        name: 'Verify Category', slug: `${PREFIX}-category`, description: 'Synthetic.',
        path: `${PREFIX}-category`, depth: 0, is_active: true,
    });

    const base = {
        country_id: fx.country.id, region_id: fx.region.id, city_id: fx.city.id,
        category_ids: [fx.category.id], description: 'A synthetic fixture business.',
        address_line_1: '1 Verify Way',
    };

    // Email and website share a domain, so email verification is available.
    fx.business = await businessService.createBusiness(db, {
        ...base, name: 'Verify Fixture', source_reference: `${PREFIX}-1`,
        website: 'https://verify-fixture.example.com',
        email: 'owner@verify-fixture.example.com',
        phone: '+1 555 000 4000',
    }, { runDuplicateCheck: false });
    await businessService.setStatus(db, fx.business, 'active');

    // Email is on a DIFFERENT domain from the website — email verification must be refused.
    fx.mismatched = await businessService.createBusiness(db, {
        ...base, name: 'Mismatched Domain', source_reference: `${PREFIX}-2`,
        website: 'https://real-company.example.com',
        email: 'someone@gmail.example.com',
    }, { runDuplicateCheck: false });
    await businessService.setStatus(db, fx.mismatched, 'active');

    await statsService.recomputeAll(db);
    server = http.createServer(buildApp());
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

// --- submission + send ---------------------------------------------------------------------

test('submitting a claim returns no code and issues no challenge', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('POST', '/directory/claims', {
        as: USER_CLAIMANT,
        body: { businessId: fx.business.id, verificationMethod: 'email_domain' },
    });
    assert.equal(res.status, 201);
    fx.claimId = res.body.claim.id;
    assert.equal(res.body.claim.status, 'pending');
    assert.equal(res.body.verification.required, true);

    // The decisive assertion: nothing resembling a code comes back from the production API.
    const serialized = JSON.stringify(res.body);
    assert.ok(!/_delivery|"token"|"code"/.test(serialized), 'no code or token may appear in the response');

    const claim = await db.DirectoryBusinessClaim.findByPk(fx.claimId);
    assert.equal(claim.verification_token_hash, null, 'submission mints no challenge');
});

test('sending a code delivers it and returns only a MASKED destination', async (t) => {
    if (!available) return t.skip('no database');
    fakeProvider.clear();
    const res = await call('POST', `/directory/claims/${fx.claimId}/verification/send`, { as: USER_CLAIMANT });
    assert.equal(res.status, 200);

    // Masked: enough for the right person to recognise, useless to anyone else.
    assert.equal(res.body.delivery.destination, 'o****@verify-fixture.example.com');
    assert.equal(res.body.delivery.channel, 'email');
    assert.ok(!JSON.stringify(res.body).includes('owner@verify-fixture.example.com'),
        'the unmasked address must not be disclosed to the claimant');
    assert.ok(!/"code"|"token"/.test(JSON.stringify(res.body)), 'the code is never returned');

    // The provider did receive a real send request.
    const message = fakeProvider.lastMessage();
    assert.equal(message.channel, 'email');
    assert.equal(message.destination, 'owner@verify-fixture.example.com');
    assert.equal(message.code.length, config.verification.codeLength);
});

test('the code is stored only as a hash', async (t) => {
    if (!available) return t.skip('no database');
    const claim = await db.DirectoryBusinessClaim.findByPk(fx.claimId);
    const code = fakeProvider.codeForClaim(fx.claimId);
    assert.equal(claim.verification_token_hash.length, 64, 'sha256 hex');
    assert.notEqual(claim.verification_token_hash, code);
    // A leak of the table must not let anyone complete a pending verification.
    assert.ok(!claim.verification_token_hash.includes(code));
    assert.equal(claim.verification_destination_masked, 'o****@verify-fixture.example.com');
});

test('the destination comes from the BUSINESS, never from the request', async (t) => {
    if (!available) return t.skip('no database');
    fakeProvider.clear();
    // A claimant nominating their own address would be verifying themselves against
    // themselves. The body is simply not consulted.
    const res = await call('POST', `/directory/claims/${fx.claimId}/verification/send`, {
        as: USER_CLAIMANT,
        body: { destination: 'attacker@evil.example.com', email: 'attacker@evil.example.com' },
    });
    assert.equal(res.status, 200);
    assert.equal(fakeProvider.lastMessage().destination, 'owner@verify-fixture.example.com');
});

test('email verification is refused when the address is not on the business domain', async (t) => {
    if (!available) return t.skip('no database');
    const submit = await call('POST', '/directory/claims', {
        as: USER_STRANGER, body: { businessId: fx.mismatched.id, verificationMethod: 'email_domain' },
    });
    assert.equal(submit.status, 201);
    // A generic mailbox that merely appears on a listing is not proof of control of the
    // business, so the flow routes to document review rather than accepting weaker evidence.
    const send = await call('POST', `/directory/claims/${submit.body.claim.id}/verification/send`, { as: USER_STRANGER });
    assert.equal(send.status, 409);
    assert.equal(send.error.code, 'DESTINATION_DOMAIN_MISMATCH');
    fx.mismatchedClaimId = submit.body.claim.id;
});

test('another user cannot trigger a send on someone else\'s claim', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('POST', `/directory/claims/${fx.claimId}/verification/send`, { as: USER_STRANGER });
    assert.equal(res.status, 403);
});

// --- verifying -------------------------------------------------------------------------------

test('a wrong code fails and is counted', async (t) => {
    if (!available) return t.skip('no database');
    const before = (await db.DirectoryBusinessClaim.findByPk(fx.claimId)).verification_attempts;
    const res = await call('POST', `/directory/claims/${fx.claimId}/verification/verify`, {
        as: USER_CLAIMANT, body: { code: '000000' },
    });
    assert.equal(res.status, 422);
    assert.equal(res.error.code, 'VERIFICATION_FAILED');
    const claim = await db.DirectoryBusinessClaim.findByPk(fx.claimId);
    // The counter must survive the failing request's transaction, or the cap is decorative.
    assert.equal(claim.verification_attempts, before + 1);
    assert.equal(claim.verification_completed_at, null);
});

test('the correct code completes verification — and the claim stays PENDING', async (t) => {
    if (!available) return t.skip('no database');
    const code = fakeProvider.codeForClaim(fx.claimId);
    const res = await call('POST', `/directory/claims/${fx.claimId}/verification/verify`, {
        as: USER_CLAIMANT, body: { code },
    });
    assert.equal(res.status, 200);
    assert.ok(res.body.claim.verification_completed_at);

    // The invariant the whole feature rests on.
    assert.equal(res.body.claim.status, 'pending');
    assert.match(res.body.message, /awaiting review/i);
    assert.ok(!/verified/i.test(res.body.message) || /contact verification/i.test(res.body.message),
        'the wording must not claim the BUSINESS is verified');

    const business = await db.DirectoryBusiness.findByPk(fx.business.id);
    assert.equal(business.verification_status, 'unverified', 'a code does not verify a business');
    assert.equal(business.claimed_by_claim_id, null);
});

test('a used code cannot be replayed', async (t) => {
    if (!available) return t.skip('no database');
    const code = fakeProvider.codeForClaim(fx.claimId);
    const res = await call('POST', `/directory/claims/${fx.claimId}/verification/verify`, {
        as: USER_CLAIMANT, body: { code },
    });
    // The challenge was destroyed on use — a one-time secret that survives its own use is a
    // reusable credential.
    assert.equal(res.status, 409);
    assert.equal(res.error.code, 'NO_ACTIVE_CHALLENGE');
});

test('an expired code is refused', async (t) => {
    if (!available) return t.skip('no database');
    const { claim } = await scratchClaim('verify-expired-user', 'phone_code');
    const challenge = claimService.createChallenge({ numeric: true });
    await claim.update({
        verification_token_hash: challenge.hash,
        verification_expires_at: new Date(Date.now() - 1000),
    });
    const res = await call('POST', `/directory/claims/${claim.id}/verification/verify`, {
        as: 'verify-expired-user', body: { code: challenge.token },
    });
    assert.equal(res.status, 410);
    assert.equal(res.error.code, 'VERIFICATION_EXPIRED');
});

test('too many wrong guesses burns the challenge', async (t) => {
    if (!available) return t.skip('no database');
    const { claim } = await scratchClaim('verify-bruteforce-user', 'phone_code');
    const challenge = claimService.createChallenge({ numeric: true });
    await claim.update({
        verification_token_hash: challenge.hash,
        verification_expires_at: new Date(Date.now() + 600000),
    });

    let lastStatus = null;
    for (let i = 0; i < config.verification.maxAttempts; i += 1) {
        const res = await call('POST', `/directory/claims/${claim.id}/verification/verify`, {
            as: 'verify-bruteforce-user', body: { code: '111111' },
        });
        lastStatus = res.status;
    }
    assert.equal(lastStatus, 429, 'the attempt cap engages');

    await claim.reload();
    assert.equal(claim.verification_token_hash, null, 'the challenge is consumed, not merely counted');

    // And the CORRECT code no longer works — the cap cannot be sidestepped by finally
    // guessing right, nor reset by requesting a resend.
    const withCorrect = await call('POST', `/directory/claims/${claim.id}/verification/verify`, {
        as: 'verify-bruteforce-user', body: { code: challenge.token },
    });
    assert.equal(withCorrect.status, 409);
});

// --- rate limiting ------------------------------------------------------------------------------

test('resends are capped within the window', async (t) => {
    if (!available) return t.skip('no database');
    const { claim } = await scratchClaim('verify-resend-user');

    let limited = null;
    for (let i = 0; i < config.verification.maxSendsPerClaim + 2; i += 1) {
        const res = await call('POST', `/directory/claims/${claim.id}/verification/send`, { as: 'verify-resend-user' });
        if (res.status === 429) { limited = res; break; }
    }
    assert.ok(limited, 'the send limit must engage');
    assert.equal(limited.error.code, 'VERIFICATION_SEND_LIMIT');

    const rateLimitAudit = await db.DirectoryAuditLog.findAll({
        where: { entity_id: claim.id, action: 'claim.verification_rate_limited' },
    });
    assert.ok(rateLimitAudit.length > 0, 'rate limiting is observable in the audit trail');
    await db.DirectoryAuditLog.destroy({ where: { entity_id: claim.id } });
});

test('a cooldown blocks an immediate resend', async (t) => {
    if (!available) return t.skip('no database');
    // Exercised directly: the suite runs with the cooldown at 0 so the other tests do not sleep.
    const claim = { verification_last_sent_at: new Date(), verification_sends: 1, verification_window_started_at: new Date() };
    const original = config.verification.resendCooldownSeconds;
    config.verification.resendCooldownSeconds = 60;
    try {
        assert.throws(() => claimService.assertCanSend(claim), /wait/i);
    } finally {
        config.verification.resendCooldownSeconds = original;
    }
});

test('a new send invalidates the previous code', async (t) => {
    if (!available) return t.skip('no database');
    fakeProvider.clear();
    const { claim } = await scratchClaim('verify-rotate-user');

    await call('POST', `/directory/claims/${claim.id}/verification/send`, { as: 'verify-rotate-user' });
    const firstCode = fakeProvider.codeForClaim(claim.id);
    await call('POST', `/directory/claims/${claim.id}/verification/send`, { as: 'verify-rotate-user' });
    const secondCode = fakeProvider.codeForClaim(claim.id);
    assert.notEqual(firstCode, secondCode);

    // Only the newest challenge is live; an old code must never linger.
    const stale = await call('POST', `/directory/claims/${claim.id}/verification/verify`, {
        as: 'verify-rotate-user', body: { code: firstCode },
    });
    assert.equal(stale.status, 422);

    const fresh = await call('POST', `/directory/claims/${claim.id}/verification/verify`, {
        as: 'verify-rotate-user', body: { code: secondCode },
    });
    assert.equal(fresh.status, 200);
    await db.DirectoryAuditLog.destroy({ where: { entity_id: claim.id } });
});

// --- delivery failure -----------------------------------------------------------------------------

test('a delivery failure leaves the claim untouched and retryable', async (t) => {
    if (!available) return t.skip('no database');
    const { claim } = await scratchClaim('verify-fail-user');

    deliver.setProvider({
        name: 'failing',
        async sendCode() {
            throw Object.assign(new Error('provider unreachable'), { status: 503, code: 'DELIVERY_NOT_CONFIGURED' });
        },
        async sendNotification() { throw new Error('nope'); },
    });

    try {
        const res = await call('POST', `/directory/claims/${claim.id}/verification/send`, { as: 'verify-fail-user' });
        assert.equal(res.status, 503);
        // The error message must not leak provider internals to the claimant.
        assert.ok(!/unreachable/i.test(JSON.stringify(res.error)));

        await claim.reload();
        // Nothing was half-applied: no live challenge advertising a code nobody received.
        assert.equal(claim.status, 'pending');
        assert.equal(claim.verification_token_hash, null);
        assert.equal(claim.verification_completed_at, null);
        assert.ok(claim.verification_last_error, 'the failure is observable');

        const failureAudit = await db.DirectoryAuditLog.findAll({
            where: { entity_id: claim.id, action: 'claim.verification_delivery_failed' },
        });
        assert.ok(failureAudit.length > 0);
    } finally {
        deliver.resetProvider();
    }

    // And it is retryable once the provider recovers.
    const retry = await call('POST', `/directory/claims/${claim.id}/verification/send`, { as: 'verify-fail-user' });
    assert.equal(retry.status, 200);
    await db.DirectoryAuditLog.destroy({ where: { entity_id: claim.id } });
});

test('SMS delivery fails honestly when no provider is configured', async (t) => {
    if (!available) return t.skip('no database');
    const sms = require('../../service/directory/delivery/smsProvider');
    // The alternative — logging the code and reporting success — would tell a claimant to
    // check a phone that will never ring.
    await assert.rejects(
        () => sms.sendCode({ destination: '+15550000000', code: '123456', ttlMinutes: 15 }),
        (err) => err.code === 'SMS_NOT_CONFIGURED' && err.status === 503,
    );
});

test('the fake provider refuses to run in production', async (t) => {
    if (!available) return t.skip('no database');
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
        // A misconfigured deployment silently "delivering" through a fake provider is the
        // worst possible failure: every claimant waits for a code that was never sent.
        await assert.rejects(
            () => fakeProvider.sendCode({ channel: 'email', destination: 'a@b.example', code: '1', claimId: 'x' }),
            (err) => err.code === 'FAKE_PROVIDER_IN_PRODUCTION',
        );
    } finally {
        process.env.NODE_ENV = original;
    }
});

// --- review, still separate ------------------------------------------------------------------------

test('admin approval is what verifies the business', async (t) => {
    if (!available) return t.skip('no database');
    const before = await db.DirectoryBusiness.findByPk(fx.business.id);
    assert.equal(before.verification_status, 'unverified');

    const res = await call('POST', `/admin/directory/claims/${fx.claimId}/approve`, {
        as: USER_ADMIN, roles: ['admin'], body: { note: 'Domain code confirmed.' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.claim.status, 'approved');

    const after = await db.DirectoryBusiness.findByPk(fx.business.id);
    assert.equal(after.verification_status, 'verified');
    assert.equal(after.claimed_by_claim_id, fx.claimId);
});

test('the full audit trail is present and carries no secrets', async (t) => {
    if (!available) return t.skip('no database');
    const rows = await db.DirectoryAuditLog.findAll({ where: { entity_id: fx.claimId } });
    const actions = rows.map((r) => r.action);
    for (const expected of [
        'claim.submitted',
        'claim.verification_requested',
        'claim.verification_sent',
        'claim.verification_failed',
        'claim.verification_completed',
        'claim.approved',
    ]) {
        assert.ok(actions.includes(expected), `missing audit action: ${expected}`);
    }

    const code = fakeProvider.codeForClaim(fx.claimId);
    for (const row of rows) {
        const serialized = JSON.stringify({ before: row.before, after: row.after, reason: row.reason });
        if (code) assert.ok(!serialized.includes(code), 'a verification code must never reach the audit log');
        assert.ok(!serialized.includes('owner@verify-fixture.example.com'),
            'the unmasked destination must never reach the audit log');
        assert.ok(!serialized.includes('verification_token_hash'));
    }
});

test('teardown', async (t) => {
    if (!available) return t.skip('no database');
    await destroyFixture();
    await statsService.recomputeAll(db);
    if (server) await new Promise((resolve) => server.close(resolve));
    await db.sequelize.close();
});
