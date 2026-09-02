'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const { Op } = require('sequelize');

// MUST come first: it installs a throwaway RSA public key before any module reads config,
// so these requests go through the REAL auth middleware with genuinely signed tokens rather
// than a stubbed req.auth. An authorization test that skips the authenticator proves nothing.
const auth = require('./helpers/testAuth');
const { db, isDatabaseAvailable } = require('./helpers/testDb');

const claimService = require('../../service/directory/claimService');
const ownerEditService = require('../../service/directory/ownerEditService');
const businessService = require('../../service/directory/businessService');
const conflictResolution = require('../../service/directory/conflictResolutionService');
const statsService = require('../../service/directory/statsService');
const sitemapService = require('../../service/directory/sitemapService');

// Ownership claims end to end: submission, verification, review, ownership edits, revocation —
// and the authorization boundary around all of it.
//
// The dataset is synthetic and destroyed by teardown. Provider values are deliberately
// DIFFERENT between providers and from the owner's, so "which layer won" is observable rather
// than inferred.

const PREFIX = 'acc-claim';
const USER_CLAIMANT = 'user-claimant-1';
const USER_STRANGER = 'user-stranger-2';
const USER_ADMIN = 'user-admin-3';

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
    return { status: response.status, body: json && json.data, error: json && json.error, raw: json };
}

async function destroyFixture() {
    const businesses = await db.DirectoryBusiness.findAll({
        where: { source_reference: { [Op.like]: `${PREFIX}-%` } }, attributes: ['id'], raw: true,
    });
    const ids = businesses.map((b) => b.id);
    if (ids.length) {
        await db.DirectoryAuditLog.destroy({ where: { entity_id: ids } });
        const claims = await db.DirectoryBusinessClaim.findAll({ where: { business_id: ids }, attributes: ['id'], raw: true });
        if (claims.length) await db.DirectoryAuditLog.destroy({ where: { entity_id: claims.map((c) => c.id) } });
        await db.DirectoryBusinessFieldOverride.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessClaim.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessHours.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessImage.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessService.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessAttribute.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessContact.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessSource.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessCategory.destroy({ where: { business_id: ids } });
        await db.DirectoryBusinessSlugHistory.destroy({ where: { business_id: ids } });
        await db.DirectoryDuplicateCandidate.destroy({ where: { business_id: ids } });
        await db.DirectoryBusiness.destroy({ where: { id: ids } });
    }
    await db.DirectoryAttributeDefinition.destroy({ where: { key: [`${PREFIX}_delivery`, `${PREFIX}_price_band`] } });
    await db.DirectoryCategory.destroy({ where: { slug: `${PREFIX}-category` } });
    const country = await db.DirectoryCountry.findOne({ where: { slug: `${PREFIX}-country` } });
    if (country) {
        await db.DirectoryCity.destroy({ where: { country_id: country.id } });
        await db.DirectoryRegion.destroy({ where: { country_id: country.id } });
        await db.DirectoryCountry.destroy({ where: { id: country.id } });
    }
    for (const key of [`${PREFIX}-provider-a`, `${PREFIX}-provider-b`]) {
        const row = await db.DirectoryProvider.findOne({ where: { provider_key: key } });
        if (row) {
            await db.DirectoryBusinessSource.destroy({ where: { provider_id: row.id } });
            await db.DirectoryProvider.destroy({ where: { id: row.id } });
        }
    }
    sitemapService.invalidate();
}

test('setup', async (t) => {
    available = await isDatabaseAvailable();
    if (!available) return t.skip('no local Postgres');
    await destroyFixture();

    // Provider A outranks Provider B. Both fully licensed, so licence never confounds a
    // precedence assertion.
    fx.providerA = await db.DirectoryProvider.create({
        provider_key: `${PREFIX}-provider-a`, name: 'Claim Provider A', source_type: 'csv',
        enabled: true, priority: 90, can_import: true, can_store: true,
        can_display: true, can_public_serve: true, can_index: true,
        license_name: 'Synthetic test fixture (not a real licence)', license_verified_at: new Date(),
    });
    fx.providerB = await db.DirectoryProvider.create({
        provider_key: `${PREFIX}-provider-b`, name: 'Claim Provider B', source_type: 'csv',
        enabled: true, priority: 50, can_import: true, can_store: true,
        can_display: true, can_public_serve: true, can_index: true,
        license_name: 'Synthetic test fixture (not a real licence)', license_verified_at: new Date(),
    });

    fx.country = await db.DirectoryCountry.create({
        name: 'Claim Country', slug: `${PREFIX}-country`, iso2: 'QC', iso3: 'QCC', is_active: true,
    });
    fx.region = await db.DirectoryRegion.create({
        country_id: fx.country.id, name: 'Claim Region', slug: `${PREFIX}-region`, is_active: true,
    });
    fx.city = await db.DirectoryCity.create({
        country_id: fx.country.id, region_id: fx.region.id, name: 'Claim City',
        slug: `${PREFIX}-city`, timezone: 'America/Chicago', is_active: true,
    });
    fx.category = await db.DirectoryCategory.create({
        name: 'Claim Category', slug: `${PREFIX}-category`, description: 'Synthetic category.',
        path: `${PREFIX}-category`, depth: 0, is_active: true,
    });

    const base = {
        country_id: fx.country.id, region_id: fx.region.id, city_id: fx.city.id,
        category_ids: [fx.category.id],
        description: 'A synthetic fixture business used to exercise the claim workflow.',
        address_line_1: '1 Claim Street', postal_code: '00001',
    };

    // The business under test, described by BOTH providers with different values.
    fx.business = await businessService.createBusiness(db, {
        ...base, name: 'Alpha A', phone: '+1 555 000 1111',
        website: 'https://from-provider-a.example.com',
        source_provider: fx.providerA.provider_key, source_reference: `${PREFIX}-1`,
    }, { runDuplicateCheck: false });
    await businessService.setStatus(db, fx.business, 'active');

    await db.DirectoryBusinessSource.create({
        business_id: fx.business.id, provider_id: fx.providerA.id, external_id: `${PREFIX}-ext-a`,
        status: 'active', last_seen_at: new Date(),
        field_values: { name: 'Alpha A', phone: '+1 555 000 1111', website: 'https://from-provider-a.example.com' },
    });
    await db.DirectoryBusinessSource.create({
        business_id: fx.business.id, provider_id: fx.providerB.id, external_id: `${PREFIX}-ext-b`,
        status: 'active', last_seen_at: new Date(),
        field_values: { name: 'Alpha B', phone: '+1 555 000 2222', website: 'https://from-provider-b.example.com' },
    });
    await conflictResolution.reprojectBusiness(db, fx.business.id);

    // A second, unrelated business — used to prove that acting on one listing does not touch
    // another, and that a stranger cannot reach across to it.
    fx.otherBusiness = await businessService.createBusiness(db, {
        ...base, name: 'Unrelated Business', phone: '+1 555 000 9999',
        source_provider: fx.providerA.provider_key, source_reference: `${PREFIX}-2`,
    }, { runDuplicateCheck: false });
    await businessService.setStatus(db, fx.otherBusiness, 'active');

    await statsService.recomputeAll(db);
    server = http.createServer(buildApp());
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

// --- submission -----------------------------------------------------------------------------

test('an unauthenticated claim is rejected', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('POST', '/directory/claims', {
        body: { businessId: fx.business.id, verificationMethod: 'email_domain' },
    });
    assert.equal(res.status, 401);
    assert.equal(await db.DirectoryBusinessClaim.count({ where: { business_id: fx.business.id } }), 0);
});

test('knowing the listing details is not enough to claim it', async (t) => {
    if (!available) return t.skip('no database');
    // Every field below is published on the public page. None of it may confer ownership:
    // the claim lands as PENDING and unverified, not approved.
    const res = await call('POST', '/directory/claims', {
        as: USER_CLAIMANT,
        body: {
            businessId: fx.business.id,
            verificationMethod: 'email_domain',
            verificationReference: 'o****r@from-provider-a.example.com',
            note: 'I own this business',
        },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.claim.status, 'pending');
    assert.equal(res.body.claim.verification_completed_at, null);
    fx.claimId = res.body.claim.id;

    const business = await db.DirectoryBusiness.findByPk(fx.business.id);
    assert.equal(business.verification_status, 'unverified', 'submitting a claim verifies nothing');
    assert.equal(business.claimed_by_claim_id, null);
});

test('submitting a claim issues no code by itself', async (t) => {
    if (!available) return t.skip('no database');
    const claim = await db.DirectoryBusinessClaim.findByPk(fx.claimId);
    // Submission and delivery are separate steps: a delivery outage must not be able to fail
    // a submission, and a resend must have exactly one code path. Sending is exercised in
    // verification-delivery.integration.test.js, which also asserts the hash-only storage.
    assert.equal(claim.verification_token_hash, null);
    assert.equal(claim.verification_completed_at, null);
    assert.equal(claim.status, 'pending');
});

test('a duplicate claim from the same user is refused', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('POST', '/directory/claims', {
        as: USER_CLAIMANT, body: { businessId: fx.business.id, verificationMethod: 'email_domain' },
    });
    assert.equal(res.status, 409);
    assert.equal(res.error.code, 'CLAIM_ALREADY_OPEN');
});

test('a second user cannot open a competing claim', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('POST', '/directory/claims', {
        as: USER_STRANGER, body: { businessId: fx.business.id, verificationMethod: 'phone_code' },
    });
    assert.equal(res.status, 409);
    assert.equal(res.error.code, 'CLAIM_IN_PROGRESS');
    assert.equal(await db.DirectoryBusinessClaim.count({
        where: { business_id: fx.business.id, status: ['pending', 'approved'] },
    }), 1);
});

// --- verification -----------------------------------------------------------------------------

test('a wrong verification code fails and does not advance the claim', async (t) => {
    if (!available) return t.skip('no database');
    // Give the claim a live challenge to attack. Injected directly rather than sent, so this
    // test stays about the VERIFY path and does not depend on a delivery destination.
    const challenge = claimService.createChallenge({ numeric: true });
    await db.DirectoryBusinessClaim.update(
        { verification_token_hash: challenge.hash, verification_expires_at: challenge.expiresAt, verification_attempts: 0 },
        { where: { id: fx.claimId } });

    const res = await call('POST', `/directory/claims/${fx.claimId}/verify`, {
        as: USER_CLAIMANT, body: { token: '000000000000' },
    });
    assert.equal(res.status, 422);
    const claim = await db.DirectoryBusinessClaim.findByPk(fx.claimId);
    assert.equal(claim.verification_completed_at, null);
    assert.equal(claim.verification_attempts, 1, 'the failed attempt is counted');
});

test('another user cannot complete someone else\'s verification', async (t) => {
    if (!available) return t.skip('no database');
    // Even holding a valid token for the challenge, the claim is not theirs.
    const challenge = claimService.createChallenge({ numeric: true });
    await db.DirectoryBusinessClaim.update(
        { verification_token_hash: challenge.hash, verification_expires_at: challenge.expiresAt, verification_attempts: 0 },
        { where: { id: fx.claimId } });

    const res = await call('POST', `/directory/claims/${fx.claimId}/verify`, {
        as: USER_STRANGER, body: { token: challenge.token },
    });
    assert.equal(res.status, 403);
    fx.challenge = challenge;
});

test('the real claimant completes verification — which still does not approve it', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('POST', `/directory/claims/${fx.claimId}/verify`, {
        as: USER_CLAIMANT, body: { token: fx.challenge.token },
    });
    assert.equal(res.status, 200);
    assert.ok(res.body.claim.verification_completed_at);
    // The decisive assertion: a correct code is a precondition for review, not a substitute
    // for one. An inbox alone must never hand over a listing.
    assert.equal(res.body.claim.status, 'pending');

    const claim = await db.DirectoryBusinessClaim.findByPk(fx.claimId);
    assert.equal(claim.verification_token_hash, null, 'a used challenge must not be replayable');
});

// --- review -------------------------------------------------------------------------------------

test('a non-admin cannot review claims', async (t) => {
    if (!available) return t.skip('no database');
    for (const [method, path] of [
        ['GET', '/admin/directory/claims'],
        ['POST', `/admin/directory/claims/${fx.claimId}/approve`],
        ['POST', `/admin/directory/claims/${fx.claimId}/reject`],
    ]) {
        // The claimant is authenticated but is not a reviewer — authentication is not authorisation.
        const res = await call(method, path, {
            as: USER_CLAIMANT,
            body: method === 'POST' ? { reason: 'let me in' } : null,
        });
        assert.equal(res.status, 403, `${method} ${path}`);
    }
    assert.equal((await db.DirectoryBusinessClaim.findByPk(fx.claimId)).status, 'pending');
});

test('a reviewer sees the claim, the listing and its per-field provenance', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('GET', `/admin/directory/claims/${fx.claimId}`, { as: USER_ADMIN, roles: ['admin'] });
    assert.equal(res.status, 200);
    assert.equal(res.body.claim.claimant_user_id, USER_CLAIMANT);
    // "Where did each field come from" — Provider A wins on priority.
    const byField = Object.fromEntries(res.body.provenance.map((p) => [p.field, p]));
    assert.equal(byField.name.layer, 'provider');
    assert.equal(byField.name.providerKey, fx.providerA.provider_key);
    assert.equal(res.body.sources.length, 2, 'both providers remain visible to a reviewer');
});

test('approval records the reviewer, the time and the method', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('POST', `/admin/directory/claims/${fx.claimId}/approve`, {
        as: USER_ADMIN, roles: ['admin'], body: { note: 'Domain verified.' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.claim.status, 'approved');
    assert.equal(res.body.claim.reviewer_id, USER_ADMIN);
    assert.ok(res.body.claim.reviewed_at);

    const business = await db.DirectoryBusiness.findByPk(fx.business.id);
    // Verified only now — after a real review, never from provider data alone.
    assert.equal(business.verification_status, 'verified');
    assert.equal(business.claimed_by_claim_id, fx.claimId);

    // Not just `claimed = true`: an audit trail exists for both the claim and the listing.
    const claimAudit = await db.DirectoryAuditLog.findAll({ where: { entity_id: fx.claimId } });
    assert.ok(claimAudit.some((a) => a.action === 'claim.approved'));
    const businessAudit = await db.DirectoryAuditLog.findAll({ where: { entity_id: fx.business.id } });
    assert.ok(businessAudit.some((a) => a.action === 'business.verification_changed'));
});

// --- owner edits ------------------------------------------------------------------------------

test('a stranger cannot edit a business they do not own', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('PATCH', `/directory/owned/${fx.business.id}`, {
        as: USER_STRANGER, body: { description: 'Hijacked.' },
    });
    assert.equal(res.status, 403);
    assert.equal(res.error.code, 'NOT_CLAIM_OWNER');
});

test('an owner cannot reach across to another business', async (t) => {
    if (!available) return t.skip('no database');
    // The classic IDOR: a valid owner substituting a different business id in the URL.
    const res = await call('PATCH', `/directory/owned/${fx.otherBusiness.id}`, {
        as: USER_CLAIMANT, body: { description: 'Not mine.' },
    });
    assert.equal(res.status, 403);
    const other = await db.DirectoryBusiness.findByPk(fx.otherBusiness.id);
    assert.equal(other.name, 'Unrelated Business');
});

test('an owner cannot mass-assign protected fields', async (t) => {
    if (!available) return t.skip('no database');
    for (const payload of [
        { status: 'draft' },
        { verification_status: 'verified' },
        { duplicate_of_id: fx.otherBusiness.id },
        { primary_provider_id: fx.providerB.id },
        { slug: 'hijacked-slug' },
        { city_id: fx.city.id },
        { description: 'Fine.', status: 'closed' },
    ]) {
        const res = await call('PATCH', `/directory/owned/${fx.business.id}`, { as: USER_CLAIMANT, body: payload });
        assert.equal(res.status, 400, `payload ${JSON.stringify(payload)} must be refused`);
    }
    const business = await db.DirectoryBusiness.findByPk(fx.business.id);
    assert.equal(business.status, 'active');
    assert.equal(business.slug, fx.business.slug);
});

test('an approved owner may edit permitted fields, and the owner value wins', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('PATCH', `/directory/owned/${fx.business.id}`, {
        as: USER_CLAIMANT,
        body: { website: 'https://alpha-owner.example', description: 'Corrected by the owner.' },
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.changedFields.sort(), ['description', 'website']);

    const business = await db.DirectoryBusiness.findByPk(fx.business.id);
    assert.equal(business.website, 'https://alpha-owner.example');
    // The owner layer beat both providers, and the provenance says so.
    assert.equal(business.field_provenance.website.layer, 'owner');
    // A field the owner did not touch still comes from the highest-priority provider.
    assert.equal(business.name, 'Alpha A');
    assert.equal(business.field_provenance.name.providerKey, fx.providerA.provider_key);
});

test('the owner edit did NOT touch the provider source rows', async (t) => {
    if (!available) return t.skip('no database');
    const sources = await db.DirectoryBusinessSource.findAll({ where: { business_id: fx.business.id } });
    const byProvider = Object.fromEntries(sources.map((s) => [s.provider_id, s.field_values]));
    // Every provider's original statement is intact — which is what makes revocation safe.
    assert.equal(byProvider[fx.providerA.id].website, 'https://from-provider-a.example.com');
    assert.equal(byProvider[fx.providerB.id].website, 'https://from-provider-b.example.com');
});

test('the public profile reflects the owner correction', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('GET',
        `/directory/${fx.country.slug}/${fx.region.slug}/${fx.city.slug}/${fx.category.slug}/${fx.business.slug}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.business.website, 'https://alpha-owner.example');
    assert.equal(res.body.business.ownership.isClaimed, true);
    assert.equal(res.body.business.ownership.isVerified, true);
    assert.equal(res.body.business.ownership.claimable, false);
    // Provenance is a reviewer concern: which vendor supplied which field is commercial
    // information and must not appear in a public payload.
    assert.equal(res.body.business.field_provenance, undefined);
    assert.equal(res.body.business.sources, undefined);
});

// --- revocation --------------------------------------------------------------------------------

test('revoking a claim restores the provider value and un-verifies the listing', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('POST', `/admin/directory/claims/${fx.claimId}/revoke`, {
        as: USER_ADMIN, roles: ['admin'], body: { reason: 'Ownership disputed.' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.claim.status, 'revoked');
    assert.deepEqual(res.body.restoredFields.sort(), ['description', 'website']);

    const business = await db.DirectoryBusiness.findByPk(fx.business.id);
    // The provider value is back — because it was never overwritten, only outranked.
    assert.equal(business.website, 'https://from-provider-a.example.com');
    assert.equal(business.field_provenance.website.layer, 'provider');
    assert.equal(business.verification_status, 'unverified');
    assert.equal(business.claimed_by_claim_id, null);
});

test('the owner\'s assertions survive as deactivated history', async (t) => {
    if (!available) return t.skip('no database');
    const overrides = await db.DirectoryBusinessFieldOverride.findAll({ where: { business_id: fx.business.id } });
    assert.ok(overrides.length >= 2, 'override rows are deactivated, never deleted');
    assert.ok(overrides.every((o) => o.is_active === false));
    assert.ok(overrides.every((o) => o.deactivated_at));
    const website = overrides.find((o) => o.field === 'website');
    assert.equal(website.value, 'https://alpha-owner.example');
});

test('a revoked owner can no longer edit', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('PATCH', `/directory/owned/${fx.business.id}`, {
        as: USER_CLAIMANT, body: { description: 'Still mine?' },
    });
    assert.equal(res.status, 403);
});

test('the listing becomes claimable again after revocation', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('POST', '/directory/claims', {
        as: USER_STRANGER, body: { businessId: fx.business.id, verificationMethod: 'document_review' },
    });
    assert.equal(res.status, 201, 'a revoked claim must not lock the listing forever');
    assert.equal(res.body.claim.status, 'pending');
    fx.secondClaimId = res.body.claim.id;
});

test('rejection requires a reason and leaves the listing untouched', async (t) => {
    if (!available) return t.skip('no database');
    const noReason = await call('POST', `/admin/directory/claims/${fx.secondClaimId}/reject`, {
        as: USER_ADMIN, roles: ['admin'], body: {},
    });
    assert.equal(noReason.status, 400, 'an unexplained rejection cannot be appealed');

    const res = await call('POST', `/admin/directory/claims/${fx.secondClaimId}/reject`, {
        as: USER_ADMIN, roles: ['admin'], body: { reason: 'Could not establish ownership.' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.claim.status, 'rejected');

    const business = await db.DirectoryBusiness.findByPk(fx.business.id);
    assert.equal(business.verification_status, 'unverified');
    assert.equal(business.website, 'https://from-provider-a.example.com');
});

test('a claimant sees only their own claims', async (t) => {
    if (!available) return t.skip('no database');
    const mine = await call('GET', '/directory/claims/mine', { as: USER_CLAIMANT });
    assert.equal(mine.status, 200);
    assert.ok(mine.body.claims.every((c) => c.business_id));
    // The stranger's claim must not appear in the claimant's list, and vice versa.
    const strangerClaims = await call('GET', '/directory/claims/mine', { as: USER_STRANGER });
    const mineIds = new Set(mine.body.claims.map((c) => c.id));
    assert.ok(strangerClaims.body.claims.every((c) => !mineIds.has(c.id)));
    // Reviewer-only fields never reach a claimant.
    assert.ok(mine.body.claims.every((c) => c.reviewer_note === undefined));
});

test('an inactive or duplicate listing cannot be claimed', async (t) => {
    if (!available) return t.skip('no database');
    await businessService.setStatus(db, fx.otherBusiness, 'inactive');
    const inactive = await call('POST', '/directory/claims', {
        as: USER_CLAIMANT, body: { businessId: fx.otherBusiness.id, verificationMethod: 'phone_code' },
    });
    assert.equal(inactive.status, 409);
    assert.equal(inactive.error.code, 'BUSINESS_NOT_CLAIMABLE');

    await businessService.setStatus(db, fx.otherBusiness, 'active');
    await fx.otherBusiness.update({ duplicate_of_id: fx.business.id });
    const duplicate = await call('POST', '/directory/claims', {
        as: USER_CLAIMANT, body: { businessId: fx.otherBusiness.id, verificationMethod: 'phone_code' },
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.error.code, 'BUSINESS_IS_DUPLICATE');
    await fx.otherBusiness.update({ duplicate_of_id: null });
});

test('a claim for a nonexistent business 404s rather than leaking existence', async (t) => {
    if (!available) return t.skip('no database');
    const res = await call('POST', '/directory/claims', {
        as: USER_CLAIMANT,
        body: { businessId: '00000000-0000-0000-0000-000000000000', verificationMethod: 'phone_code' },
    });
    assert.equal(res.status, 404);
});

test('audit rows never contain verification material', async (t) => {
    if (!available) return t.skip('no database');
    const rows = await db.DirectoryAuditLog.findAll({ where: { action: { [Op.like]: 'claim.%' } }, limit: 200 });
    for (const row of rows) {
        const serialized = JSON.stringify({ before: row.before, after: row.after });
        assert.ok(!serialized.includes('verification_token'), 'no token material in the audit log');
        assert.ok(!/[A-Za-z0-9_-]{32,}/.test(serialized) || !serialized.includes('token'));
    }
});

test('teardown', async (t) => {
    if (!available) return t.skip('no database');
    await destroyFixture();
    await statsService.recomputeAll(db);
    if (server) await new Promise((resolve) => server.close(resolve));
    await db.sequelize.close();
});
