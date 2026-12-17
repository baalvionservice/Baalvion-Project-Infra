'use strict';
// Creator channel marketplace. Trust model: a seller needs approved KYC and a staff decision, each
// listing needs screenshots and its own staff decision, and nothing is public until both are
// approved. A waiting seller may already add channels; approving a channel approves that seller too. Screenshots are not proof of ownership. No money moves here: a buy request is followed up by staff.
const crypto = require('crypto');
const { Op } = require('sequelize');
const db = require('../models');
const kyc = require('./kycService');
const kycRule = require('./channelKycRule');
const { AppError } = require('../utils/errors');
const sellerTypes = require('./sellerTypeService');
const { platformOf, listingSchema, priceSchema, MAX_PROOF_BYTES, REQUIRED_FIGURES } = require('../validators/channelMarket');
const { parseImage } = require('./channelProofImage');
const events = require('./notifyEvents');
const youtube = require('./youtubeCheck');
const { canBuyNow } = require('./channelOrderService');

const REQUESTS_PER_DAY = 20;
const LISTINGS_PER_SELLER = 500;
const PAGE_MAX = 100;
const code = (prefix) => `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
const num = (v) => Number(v);
const pageOf = ({ limit, offset }) => ({ limit: Math.min(Number(limit) || 50, PAGE_MAX), offset: Number(offset) || 0 });

const toSeller = (r, { own = false } = {}) => ({
    id: r.id, handle: r.handle, displayName: r.display_name, country: r.country, about: r.about,
    status: r.status, certificateNo: r.status === 'verified' ? r.certificate_no : null,
    verifiedAt: r.status === 'verified' ? r.reviewed_at : null,
    ...(own ? {
        reviewNote: r.review_note, razorpayAccountId: r.razorpay_account_id,
        requestedPlatforms: r.requested_platforms || [], enabledPlatforms: r.enabled_platforms || [],
    } : {}),
});
const toListing = (r, { own = false } = {}) => ({
    id: r.id, platform: r.platform, category: r.category, channelUrl: r.channel_url, title: r.title, niche: r.niche, language: r.language,
    description: r.description, subscribers: num(r.subscribers), videos: r.videos, views90d: num(r.views_90d),
    watchHours90d: num(r.watch_hours_90d), subscribersGained90d: num(r.subscribers_gained_90d),
    revenue90d: num(r.revenue_90d), monetised: r.monetised, price: num(r.price), currency: r.currency,
    status: r.status, statsChecked: r.stats_checked, listedAt: r.createdAt,
    seller: r.seller ? toSeller(r.seller) : undefined,
    ...(own ? { reviewNote: r.review_note, proofIds: (r.proofs || []).map((p) => p.id) } : {}),
});
const listingColumns = (d) => ({
    category: d.category,
    channel_url: d.channelUrl, title: d.title, niche: d.niche, language: d.language, description: d.description || null,
    subscribers: d.subscribers, videos: d.videos, views_90d: d.views90d, watch_hours_90d: d.watchHours90d,
    subscribers_gained_90d: d.subscribersGained90d, revenue_90d: d.revenue90d, monetised: d.monetised,
    price: d.price, currency: d.currency,
});

// Once KYC is required, sellers without it drop out of public view.
async function publicSellerWhere() {
    if (!kycRule.required()) return { status: 'verified' };
    const rows = await db.KycVerification.findAll({ where: { status: 'approved', expires_at: { [Op.gt]: new Date() } }, attributes: ['user_id'] });
    return { status: 'verified', user_id: { [Op.in]: rows.map((r) => r.user_id) } };
}
const sellerInclude = async () => ({ model: db.ChannelSeller, as: 'seller', where: await publicSellerWhere(), required: true });

// Ids only: the image bytes are read one at a time.
const proofIds = () => ({ model: db.ChannelProof, as: 'proofs', attributes: ['id'] });
const PROOFS_PER_LISTING = 8;

async function requireKyc(userId) {
    if (!kycRule.required()) return;
    const { approved } = await kyc.statusForUser(userId);
    if (!approved) throw new AppError('KYC_REQUIRED', 'Complete identity verification (KYC) first', 403);
}

// TikTok is banned in India, so sellers there cannot offer TikTok accounts.
function assertAllowedForCountry(platform, country) {
    if (platform === 'tiktok' && country === 'IN') throw new AppError('PLATFORM_NOT_ALLOWED', 'TikTok accounts cannot be listed by sellers in India', 422);
}

function assertPlatformEnabled(platform, seller) {
    if (platform !== 'youtube' && !seller.enabled_platforms.includes(platform)) {
        throw new AppError('PLATFORM_NOT_ENABLED', 'Ask Hell Road to enable this platform on your store first', 403);
    }
}

async function mySeller(userId) {
    const row = await db.ChannelSeller.findOne({ where: { user_id: userId } });
    if (!row) throw new AppError('SELLER_REQUIRED', 'Apply as a seller first', 403);
    return row;
}

// ── Public ───────────────────────────────────────────────────────────────────
const SORTS = { price_low: ['price', 'ASC'], price_high: ['price', 'DESC'], audience: ['subscribers', 'DESC'] };

async function listPublic({ niche, category, platform, maxPrice, sort, minSubscribers, limit, offset }) {
    const where = { status: 'approved' };
    if (platform) where.platform = String(platform).slice(0, 20);
    // A price ceiling only makes sense within one currency.
    if (Number(maxPrice) > 0) Object.assign(where, { price: { [Op.lte]: Math.floor(Number(maxPrice)) }, currency: 'USD' });
    if (category) where.category = String(category).slice(0, 30);
    if (Number(minSubscribers) > 0) where.subscribers = { [Op.gte]: Math.floor(Number(minSubscribers)) };
    if (niche) where.niche = { [Op.iLike]: String(niche).slice(0, 60).replace(/[\\%_]/g, (m) => `\\${m}`) };
    const { rows, count } = await db.ChannelListing.findAndCountAll({
        where, include: [await sellerInclude()], order: [Object.hasOwn(SORTS, sort) ? SORTS[sort] : ['created_at', 'DESC'], ['id', 'ASC']], ...pageOf({ limit, offset }),
    });
    return { items: rows.map((r) => toListing(r)), total: count };
}

async function getPublicListing(id) {
    const row = await db.ChannelListing.findOne({ where: { id, status: 'approved' }, include: [await sellerInclude()] });
    if (!row) throw new AppError('NOT_FOUND', 'Listing not found', 404);
    return { ...toListing(row), buyNow: canBuyNow(row, row.seller) };
}

async function getStore(handle) {
    const seller = await db.ChannelSeller.findOne({ where: { ...await publicSellerWhere(), handle: String(handle).toLowerCase() } });
    if (!seller) throw new AppError('NOT_FOUND', 'Store not found', 404);
    const rows = await db.ChannelListing.findAll({
        where: { seller_id: seller.id, status: { [Op.in]: ['approved', 'sold'] } }, order: [['created_at', 'DESC']],
    });
    const { approved } = await kyc.statusForUser(seller.user_id);
    return { seller: { ...toSeller(seller), identityVerified: approved }, listings: rows.map((r) => toListing(r)) };
}

// A certificate is valid while the seller is approved (and, once KYC is required, has it). It says
// identity was verified only when it actually was.
async function getCertificate(certificateNo) {
    const seller = await db.ChannelSeller.findOne({ where: { certificate_no: String(certificateNo).toUpperCase() } });
    if (!seller) throw new AppError('NOT_FOUND', 'No certificate with this number', 404);
    const { approved } = await kyc.statusForUser(seller.user_id);
    return {
        certificateNo: seller.certificate_no, identityVerified: approved,
        valid: seller.status === 'verified' && (approved || !kycRule.required()),
        displayName: seller.display_name, handle: seller.handle, country: seller.country, issuedAt: seller.reviewed_at,
    };
}

// ── Seller ───────────────────────────────────────────────────────────────────
async function getMine(userId) {
    const seller = await db.ChannelSeller.findOne({ where: { user_id: userId } });
    const { approved, status } = await kyc.statusForUser(userId);
    return { kyc: { approved, status, required: kycRule.required(), requiredFrom: kycRule.requiredFrom() }, seller: seller ? toSeller(seller, { own: true }) : null };
}

// Any change goes back to review: the badge vouches for the name and handle that were checked.
async function saveSeller(userId, data) {
    await requireKyc(userId);
    const existing = await db.ChannelSeller.findOne({ where: { user_id: userId } });
    // Closed to new sellers; a store that already exists can still be edited.
    if (!existing) await sellerTypes.assertOpen('channels');
    if (existing && existing.status === 'suspended') throw new AppError('SELLER_SUSPENDED', 'Your seller account is suspended', 403);
    const clash = await db.ChannelSeller.findOne({ where: { handle: data.handle, user_id: { [Op.ne]: userId } } });
    if (clash) throw new AppError('CONFLICT', 'That store address is taken', 409);
    const fields = {
        handle: data.handle, display_name: data.displayName, country: data.country, about: data.about || null,
        status: 'pending', review_note: null, reviewed_by: null, reviewed_at: null, terms_accepted_at: new Date(),
    };
    const row = existing ? await existing.update(fields) : await db.ChannelSeller.create({ ...fields, user_id: userId });
    events.channelSellerSubmitted(row);
    return toSeller(row, { own: true });
}

async function myListings(userId) {
    const seller = await mySeller(userId);
    const rows = await db.ChannelListing.findAll({ where: { seller_id: seller.id }, include: [proofIds()], order: [['created_at', 'DESC']] });
    return rows.map((r) => toListing(r, { own: true }));
}

async function assertChannelFree(channelUrl, exceptId) {
    const where = { channel_url: channelUrl, status: 'approved' };
    if (exceptId) where.id = { [Op.ne]: exceptId };
    if (await db.ChannelListing.findOne({ where })) throw new AppError('CONFLICT', 'This channel is already listed', 409);
}

async function listingSeller(userId) {
    await requireKyc(userId);
    const seller = await mySeller(userId);
    if (!['pending', 'verified'].includes(seller.status)) throw new AppError('SELLER_NOT_VERIFIED', 'Your seller account is not approved', 403);
    return seller;
}

async function addListing(seller, data) {
    if (await db.ChannelListing.findOne({ where: { seller_id: seller.id, channel_url: data.channelUrl, status: { [Op.in]: ['pending', 'approved'] } } })) {
        throw new AppError('CONFLICT', 'You already listed this channel', 409);
    }
    await assertChannelFree(data.channelUrl);
    const platform = platformOf(data.channelUrl);
    assertAllowedForCountry(platform, seller.country);
    assertPlatformEnabled(platform, seller);
    return db.ChannelListing.create({ ...listingColumns(data), platform, seller_id: seller.id });
}

const spaceLeft = async (seller) => LISTINGS_PER_SELLER - await db.ChannelListing.count({ where: { seller_id: seller.id } });
const limitReached = () => new AppError('LIMIT_REACHED', `Listing limit reached (${LISTINGS_PER_SELLER} per seller)`, 429);

async function createListing(userId, data) {
    const seller = await listingSeller(userId);
    if (await spaceLeft(seller) <= 0) throw limitReached();
    const row = await addListing(seller, data);
    events.channelListingSubmitted(row);
    return toListing(row, { own: true });
}

// One spreadsheet row per channel. A bad row is reported and the rest are still added.
async function createListings(userId, rows) {
    const seller = await listingSeller(userId);
    let space = await spaceLeft(seller);
    let created = 0;
    const failed = [];
    for (const [index, raw] of rows.entries()) {
        try {
            // An empty cell must not silently become 0.
            const empty = REQUIRED_FIGURES.find((k) => String(raw[k] ?? '').trim() === '');
            if (empty) throw new AppError('VALIDATION_ERROR', `${empty} is empty`, 422);
            const parsed = listingSchema.safeParse(raw);
            if (!parsed.success) {
                const issue = parsed.error.issues[0];
                throw new AppError('VALIDATION_ERROR', `${issue.path.join('.')}: ${issue.message}`, 422);
            }
            if (space <= 0) throw limitReached();
            await addListing(seller, parsed.data);
            created += 1;
            space -= 1;
        } catch (err) {
            if (!(err instanceof AppError)) throw err;
            failed.push({ index, message: err.message });
        }
    }
    if (created) events.channelListingsSubmitted(seller, created);
    return { created, failed };
}

async function setMyListingStatus(userId, id, status) {
    const seller = await mySeller(userId);
    const row = await db.ChannelListing.findOne({ where: { id, seller_id: seller.id } });
    if (!row) throw new AppError('NOT_FOUND', 'Listing not found', 404);
    if (row.status === 'reserved') throw new AppError('CONFLICT', 'A buyer has paid for this channel', 409);
    if (status === 'sold' && row.status !== 'approved') throw new AppError('CONFLICT', 'Only a live listing can be marked sold', 409);
    await row.update({ status });
    return toListing(row, { own: true });
}

// A live listing can only change its price: everything else was what staff approved. A waiting or refused
// one can be corrected, which sends it back for review.
async function updateListing(userId, id, body) {
    const seller = await listingSeller(userId);
    const row = await db.ChannelListing.findOne({ where: { id, seller_id: seller.id } });
    if (!row) throw new AppError('NOT_FOUND', 'Listing not found', 404);
    const check = (schema, value) => {
        const r = schema.safeParse(value);
        if (!r.success) throw new AppError('VALIDATION_ERROR', `${r.error.issues[0].path.join('.')}: ${r.error.issues[0].message}`, 422);
        return r.data;
    };
    if (row.status === 'approved') {
        await row.update(check(priceSchema, body));
    } else if (row.status === 'pending' || row.status === 'rejected') {
        const data = check(listingSchema, { ...body, channelUrl: row.channel_url });
        if (row.status === 'rejected') {
            const twin = await db.ChannelListing.findOne({ where: { id: { [Op.ne]: id }, seller_id: seller.id, channel_url: row.channel_url, status: { [Op.in]: ['pending', 'approved'] } } });
            if (twin) throw new AppError('CONFLICT', 'You already listed this channel', 409);
            assertPlatformEnabled(row.platform, seller);
        }
        const resubmitted = row.status === 'rejected';
        await row.update({ ...listingColumns(data), status: 'pending', stats_checked: false, review_note: null });
        if (resubmitted) events.channelListingSubmitted(row);
    } else {
        throw new AppError('CONFLICT', 'This listing is closed', 409);
    }
    return toListing(row, { own: true });
}

// ── Extra platforms ──────────────────────────────────────────────────────────
async function requestPlatform(userId, platform) {
    const seller = await mySeller(userId);
    if (!['pending', 'verified'].includes(seller.status)) throw new AppError('SELLER_NOT_VERIFIED', 'Your seller account is not approved', 403);
    assertAllowedForCountry(platform, seller.country);
    if (seller.enabled_platforms.includes(platform)) throw new AppError('CONFLICT', 'This platform is already enabled', 409);
    if (!seller.requested_platforms.includes(platform)) {
        await seller.update({ requested_platforms: [...seller.requested_platforms, platform] });
        events.channelPlatformRequested(seller, platform);
    }
    return toSeller(seller, { own: true });
}

// Enabling or refusing answers the request. Switching a platform off also takes its listings down.
async function decidePlatform(adminId, id, { platform, enabled }) {
    const seller = await db.ChannelSeller.findByPk(id);
    if (!seller) throw new AppError('NOT_FOUND', 'Seller not found', 404);
    if (enabled) assertAllowedForCountry(platform, seller.country);
    const others = (list) => list.filter((p) => p !== platform);
    await seller.update({
        requested_platforms: others(seller.requested_platforms),
        enabled_platforms: enabled ? [...others(seller.enabled_platforms), platform] : others(seller.enabled_platforms),
    });
    if (!enabled) {
        await db.ChannelListing.update(
            { status: 'rejected', review_note: 'This platform is not enabled on your store', reviewed_by: adminId, reviewed_at: new Date() },
            { where: { seller_id: id, platform, status: { [Op.in]: ['pending', 'approved'] } } },
        );
    }
    events.channelPlatformDecided(seller, platform, enabled);
    return toSeller(seller, { own: true });
}

async function platformRequests() {
    const rows = await db.ChannelSeller.findAll({
        where: db.sequelize.where(db.sequelize.fn('cardinality', db.sequelize.col('requested_platforms')), { [Op.gt]: 0 }),
        order: [['updated_at', 'ASC']], limit: PAGE_MAX,
    });
    return rows.map((r) => toSeller(r, { own: true }));
}

// ── Screenshots ──────────────────────────────────────────────────────────────
async function myPendingListing(userId, listingId) {
    const seller = await mySeller(userId);
    const listing = await db.ChannelListing.findOne({ where: { id: listingId, seller_id: seller.id } });
    if (!listing) throw new AppError('NOT_FOUND', 'Listing not found', 404);
    return listing;
}

// Only while waiting for review, so what was approved cannot be swapped afterwards.
function assertPending(listing) {
    if (listing.status !== 'pending') throw new AppError('CONFLICT', 'Screenshots can only be changed while the listing is waiting for review', 409);
}

async function addProof(userId, listingId, { image }) {
    const listing = await myPendingListing(userId, listingId);
    assertPending(listing);
    const file = parseImage(image, MAX_PROOF_BYTES);
    if (!file) throw new AppError('VALIDATION_ERROR', 'Upload a JPEG, PNG or WebP image under 2 MB', 422);
    if (await db.ChannelProof.count({ where: { listing_id: listingId } }) >= PROOFS_PER_LISTING) {
        throw new AppError('LIMIT_REACHED', `Up to ${PROOFS_PER_LISTING} screenshots per listing`, 429);
    }
    const row = await db.ChannelProof.create({ listing_id: listingId, mime: file.mime, bytes: file.bytes });
    return { id: row.id };
}

async function removeProof(userId, listingId, proofId) {
    assertPending(await myPendingListing(userId, listingId));
    const removed = await db.ChannelProof.destroy({ where: { id: proofId, listing_id: listingId } });
    if (!removed) throw new AppError('NOT_FOUND', 'Screenshot not found', 404);
    return { id: proofId };
}

async function readProof(listingId, proofId) {
    const row = await db.ChannelProof.findOne({ where: { id: proofId, listing_id: listingId } });
    if (!row) throw new AppError('NOT_FOUND', 'Screenshot not found', 404);
    return { mime: row.mime, bytes: row.bytes };
}

async function myProof(userId, listingId, proofId) {
    await myPendingListing(userId, listingId);
    return readProof(listingId, proofId);
}

// ── Buyer ────────────────────────────────────────────────────────────────────
async function requestToBuy(userId, listingId, { message }) {
    const listing = await db.ChannelListing.findOne({ where: { id: listingId, status: 'approved' }, include: [await sellerInclude()] });
    if (!listing) throw new AppError('NOT_FOUND', 'Listing not found', 404);
    if (listing.seller.user_id === userId) throw new AppError('CONFLICT', 'This is your own listing', 409);
    if (await db.ChannelBuyRequest.findOne({ where: { listing_id: listingId, buyer_id: userId } })) {
        throw new AppError('CONFLICT', 'You already asked to buy this channel', 409);
    }
    const since = new Date(Date.now() - 86400000);
    if (await db.ChannelBuyRequest.count({ where: { buyer_id: userId, created_at: { [Op.gte]: since } } }) >= REQUESTS_PER_DAY) {
        throw new AppError('LIMIT_REACHED', 'Too many requests today. Try again tomorrow.', 429);
    }
    const row = await db.ChannelBuyRequest.create({ listing_id: listingId, buyer_id: userId, message: message || null });
    events.channelBuyRequested(row, listing);
    return { id: row.id, status: row.status, createdAt: row.createdAt };
}

async function buyerRequests(userId) {
    const rows = await db.ChannelBuyRequest.findAll({
        where: { buyer_id: userId }, include: [{ model: db.ChannelListing, as: 'listing' }],
        order: [['created_at', 'DESC']], limit: PAGE_MAX,
    });
    return rows.map((r) => ({
        id: r.id, listingId: r.listing_id, status: r.status, message: r.message, createdAt: r.createdAt,
        listingTitle: r.listing ? r.listing.title : null, price: r.listing ? num(r.listing.price) : null,
        currency: r.listing ? r.listing.currency : null, listingLive: !!r.listing && r.listing.status === 'approved',
    }));
}

// The seller sees that someone asked and what they wrote; contact details stay with staff.
async function sellerRequests(userId) {
    const seller = await mySeller(userId);
    const rows = await db.ChannelBuyRequest.findAll({
        include: [{ model: db.ChannelListing, as: 'listing', where: { seller_id: seller.id }, required: true }],
        order: [['created_at', 'DESC']], limit: PAGE_MAX,
    });
    return rows.map((r) => ({ id: r.id, listingId: r.listing_id, listingTitle: r.listing.title, message: r.message, status: r.status, createdAt: r.createdAt }));
}

// ── Staff ────────────────────────────────────────────────────────────────────
async function adminSellers({ status, limit, offset }) {
    const rows = await db.ChannelSeller.findAll({ where: status ? { status: { [Op.in]: String(status).split(',') } } : {}, order: [['created_at', 'ASC']], ...pageOf({ limit, offset }) });
    return Promise.all(rows.map(async (r) => ({
        ...toSeller(r, { own: true }), userId: r.user_id, kycApproved: (await kyc.statusForUser(r.user_id)).approved,
    })));
}

async function reviewSeller(adminId, id, { status, note }) {
    const row = await db.ChannelSeller.findByPk(id);
    if (!row) throw new AppError('NOT_FOUND', 'Seller not found', 404);
    if (status === 'verified') await requireKyc(row.user_id);
    await row.update({
        status, review_note: note || null, reviewed_by: adminId, reviewed_at: new Date(),
        certificate_no: row.certificate_no || (status === 'verified' ? code('HRC') : null),
    });
    events.channelSellerDecided(row);
    return toSeller(row, { own: true });
}

async function setPayoutAccount(id, accountId) {
    const row = await db.ChannelSeller.findByPk(id);
    if (!row) throw new AppError('NOT_FOUND', 'Seller not found', 404);
    await row.update({ razorpay_account_id: accountId });
    return toSeller(row, { own: true });
}

async function adminListings({ status, sellerId, ready, limit, offset }) {
    const where = { ...(status ? { status } : {}), ...(/^[0-9a-f-]{36}$/i.test(sellerId || '') ? { seller_id: sellerId } : {}) };
    if (ready === '1') where.id = { [Op.in]: db.sequelize.literal('(SELECT listing_id FROM community.channel_proofs)') };
    const { rows, count } = await db.ChannelListing.findAndCountAll({
        where, include: [{ model: db.ChannelSeller, as: 'seller' }, proofIds()], distinct: true,
        order: [['created_at', 'ASC'], ['id', 'ASC']], ...pageOf({ limit, offset }),
    });
    return { items: rows.map((r) => toListing(r, { own: true })), total: count };
}

// Several listings decided together. The seller gets one notification, not one per channel.
async function approveListings(adminId, items) {
    const approved = [];
    const failed = [];
    for (const { id, statsChecked } of items) {
        try {
            approved.push(await decideListing(adminId, id, { status: 'approved', statsChecked }));
        } catch (err) {
            if (!(err instanceof AppError)) throw err;
            failed.push({ id, message: err.message });
        }
    }
    const bySeller = new Map();
    for (const { seller } of approved) bySeller.set(seller.id, { seller, n: (bySeller.get(seller.id)?.n || 0) + 1 });
    for (const { seller, n } of bySeller.values()) events.channelListingsApproved(seller, n);
    return { approved: approved.length, failed };
}

async function reviewListing(adminId, id, decision) {
    const { row, seller } = await decideListing(adminId, id, decision);
    events.channelListingDecided(row, seller);
    return toListing(row, { own: true });
}

async function decideListing(adminId, id, { status, note, statsChecked }) {
    const row = await db.ChannelListing.findByPk(id);
    if (!row) throw new AppError('NOT_FOUND', 'Listing not found', 404);
    if (['withdrawn', 'sold', 'reserved'].includes(row.status)) throw new AppError('CONFLICT', 'This listing is closed or has a paid order', 409);
    const seller = await db.ChannelSeller.findByPk(row.seller_id);
    if (status === 'approved') {
        if (!await db.ChannelProof.count({ where: { listing_id: id } })) throw new AppError('PROOF_REQUIRED', 'The seller has not uploaded any screenshot yet', 409);
        assertAllowedForCountry(row.platform, seller.country);
        assertPlatformEnabled(row.platform, seller);
        await assertChannelFree(row.channel_url, row.id);
        // One approval for both: staff see the store name beside the channel they are approving.
        if (seller.status === 'pending') await reviewSeller(adminId, seller.id, { status: 'verified' });
        else if (seller.status !== 'verified') throw new AppError('SELLER_NOT_VERIFIED', 'Approve this seller again before approving their channels', 409);
        await seller.reload();
    }
    await row.update({
        status, review_note: note || null, reviewed_by: adminId, reviewed_at: new Date(),
        stats_checked: status === 'approved' && statsChecked,
    });
    return { row, seller };
}

// What YouTube shows publicly right now, to help staff decide. Nothing is stored.
async function adminYoutubeCheck(id) {
    const row = await db.ChannelListing.findByPk(id);
    if (!row) throw new AppError('NOT_FOUND', 'Listing not found', 404);
    if (row.platform !== 'youtube') throw new AppError('CONFLICT', 'Only YouTube channels can be checked automatically', 409);
    return youtube.inspect(row.channel_url);
}

async function adminRequests({ limit, offset }) {
    const rows = await db.ChannelBuyRequest.findAll({
        include: [{ model: db.ChannelListing, as: 'listing', include: [{ model: db.ChannelSeller, as: 'seller' }] }],
        order: [['created_at', 'DESC']], ...pageOf({ limit, offset }),
    });
    const contacts = await db.NotificationContact.findAll({ where: { user_id: rows.map((r) => r.buyer_id) } });
    const email = new Map(contacts.map((c) => [c.user_id, c.email]));
    return rows.map((r) => ({
        id: r.id, status: r.status, message: r.message, createdAt: r.createdAt,
        buyerId: r.buyer_id, buyerEmail: email.get(r.buyer_id) || null,
        listingId: r.listing_id, listingTitle: r.listing ? r.listing.title : null,
        sellerName: r.listing && r.listing.seller ? r.listing.seller.display_name : null,
    }));
}

async function setRequestStatus(id, status) {
    const row = await db.ChannelBuyRequest.findByPk(id);
    if (!row) throw new AppError('NOT_FOUND', 'Request not found', 404);
    await row.update({ status });
    return { id: row.id, status: row.status };
}

module.exports = {
    listPublic, getPublicListing, getStore, getCertificate, getMine, saveSeller, myListings, createListing,
    setMyListingStatus, requestToBuy, sellerRequests, adminSellers, reviewSeller, adminListings, reviewListing,
    adminRequests, setRequestStatus, adminYoutubeCheck, setPayoutAccount,
    requestPlatform, decidePlatform, platformRequests, createListings, approveListings, buyerRequests, updateListing,
    addProof, removeProof, myProof, readProof,
};
