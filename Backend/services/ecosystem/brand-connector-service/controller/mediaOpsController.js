'use strict';
const crypto = require('crypto');
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const { findPage } = require('../utils/page');
const audit = require('../service/audit');
const { notify } = require('../service/notify');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

// Raise only if YouTube raises it for our content manager.
const INVITE_LIMIT = Number(process.env.MEDIA_YOUTUBE_INVITE_LIMIT || 10);
const text = (min, max) => z.string().trim().min(min).max(max);
const url = z.string().trim().url().max(500).regex(/^https?:\/\//i);
const creatorId = z.coerce.number().int().positive();
const parse = (schema, value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw invalid(parsed);
    return parsed.data;
};
const conflict = (message) => new AppError('CONFLICT', message, 409);

const myCreator = async (req) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
    if (!creator) throw notFound('Creator profile');
    return creator;
};
const findCreator = async (id) => {
    const creator = await db.MediaCreator.findByPk(id);
    if (!creator) throw notFound('Creator');
    return creator;
};
const withNames = async (rows) => {
    const creators = await db.MediaCreator.findAll({ where: { id: rows.map((r) => r.creator_id) } });
    const names = new Map(creators.map((c) => [c.id, c.display_name]));
    return rows.map((r) => ({ ...r.toJSON(), creator_name: names.get(r.creator_id) }));
};
const listAll = (model, search) => handler(async (req, res) =>
    sendSuccess(req, res, await withNames(await findPage(req, res, db[model], { search }))));
const listMine = (model, hide = () => ({})) => handler(async (req, res) => {
    const creator = await myCreator(req);
    const rows = await db[model].findAll({ where: { creator_id: creator.id, ...hide() }, order: [['id', 'DESC']], limit: 200 });
    return sendSuccess(req, res, rows);
});

// Saves a change together with its audit record.
const change = (req, row, changes, action, targetType, note) =>
    db.sequelize.transaction(async (t) => {
        const before = Object.fromEntries(Object.keys(changes).map((k) => [k, row[k]]));
        await row.update(changes, { transaction: t });
        await audit.record(req, { action, targetType, targetId: row.id, before, after: changes, note }, t);
    });
const create = (req, model, data, action, targetType) =>
    db.sequelize.transaction(async (t) => {
        const row = await db[model].create(data, { transaction: t });
        await audit.record(req, { action, targetType, targetId: row.id, after: { creator_id: data.creator_id } }, t);
        return row;
    });

exports.creatorOptions = handler(async (req, res) => {
    const rows = await db.MediaCreator.findAll({ attributes: ['id', 'display_name'], order: [['display_name', 'ASC']], limit: 5000 });
    return sendSuccess(req, res, rows);
});

// ── Contracts ────────────────────────────────────────────────────────────────
const contractSchema = z.object({ creator_id: creatorId, title: text(5, 160), body: text(50, 50_000) });
const hash = (title, body) => crypto.createHash('sha256').update(`${title}\n${body}`).digest('hex');

exports.contracts = listAll('MediaContract', ['title']);
// Drafts stay internal until sent.
exports.myContracts = listMine('MediaContract', () => ({ status: ['sent', 'accepted', 'declined', 'terminated'] }));

exports.createContract = handler(async (req, res) => {
    const data = parse(contractSchema, req.body);
    await findCreator(data.creator_id);
    const row = await create(req, 'MediaContract', { ...data, content_hash: hash(data.title, data.body) }, 'contract.created', 'contract');
    return sendSuccess(req, res, row, 201);
});

const CONTRACT_MOVES = { draft: ['sent'], sent: ['terminated'], accepted: ['terminated'], declined: [], terminated: [] };
exports.updateContract = handler(async (req, res) => {
    const { status } = parse(z.object({ status: z.enum(['sent', 'terminated']) }), req.body);
    const row = await db.MediaContract.findByPk(idOf(req));
    if (!row) throw notFound('Contract');
    if (!CONTRACT_MOVES[row.status].includes(status)) throw conflict(`A ${row.status} contract cannot be ${status}`);
    await change(req, row, { status }, 'contract.status', 'contract');
    if (status === 'sent') await notify((await findCreator(row.creator_id)).email, `Agreement to review: ${row.title}`, 'Sign in to read it.');
    return sendSuccess(req, res, row);
});

exports.answerContract = handler(async (req, res) => {
    const data = parse(z.object({ status: z.enum(['accepted', 'declined']), name: text(2, 120), content_hash: z.string().length(64) }), req.body);
    const creator = await myCreator(req);
    const row = await db.MediaContract.findOne({ where: { id: idOf(req), creator_id: creator.id } });
    if (!row) throw notFound('Contract');
    if (row.status !== 'sent') throw conflict('This agreement can no longer be answered');
    // The answer applies to exactly the text the creator was shown.
    if (data.content_hash !== row.content_hash) throw conflict('The text has changed. Reload and read it again.');
    await row.update({ status: data.status, accepted_name: data.name, accepted_at: new Date() });
    return sendSuccess(req, res, row);
});

// ── Rights records and cases ─────────────────────────────────────────────────
const assetSchema = z.object({ title: text(2, 160), kind: z.enum(['video', 'music', 'image', 'brand', 'other']), reference_url: url, ownership_note: text(10, 1000) });
const caseSchema = z.object({
    kind: z.enum(['claim_received', 'strike_received', 'my_work_copied', 'monetisation', 'claim_release', 'allowlist', 'leave_network']),
    content_url: url,
    description: text(10, 2000),
    deadline: z.union([z.literal(''), z.string().date()]).transform((v) => v || null).nullish(),
});
// Stops one account filling the queues.
const limit = async (model, creator, max) => {
    if ((await db[model].count({ where: { creator_id: creator.id } })) >= max) throw conflict(`You have reached the limit of ${max}. Contact support.`);
};
const CASE_STATUSES = ['open', 'evidence_needed', 'under_review', 'submitted', 'resolved', 'closed'];

exports.assets = listAll('MediaAsset', ['title', 'reference_url']);
exports.myAssets = listMine('MediaAsset');
exports.addAsset = handler(async (req, res) => {
    const creator = await myCreator(req);
    await limit('MediaAsset', creator, 500);
    return sendSuccess(req, res, await db.MediaAsset.create({ ...parse(assetSchema, req.body), creator_id: creator.id }), 201);
});
exports.reviewAsset = handler(async (req, res) => {
    const { status, note } = parse(z.object({ status: z.enum(['verified', 'rejected']), note: z.string().max(500).optional() }), req.body);
    const row = await db.MediaAsset.findByPk(idOf(req));
    if (!row) throw notFound('Asset');
    await change(req, row, { status }, 'asset.status', 'asset', note);
    return sendSuccess(req, res, row);
});

exports.cases = listAll('MediaCase', ['content_url', 'description']);
exports.myCases = handler(async (req, res) => {
    const creator = await myCreator(req);
    const rows = await db.MediaCase.findAll({ where: { creator_id: creator.id }, order: [['id', 'DESC']] });
    return sendSuccess(req, res, rows.map(({ id, kind, content_url, status, deadline }) => ({ id, kind, content_url, status, deadline })));
});
exports.openCase = handler(async (req, res) => {
    const creator = await myCreator(req);
    await limit('MediaCase', creator, 200);
    return sendSuccess(req, res, await db.MediaCase.create({ ...parse(caseSchema, req.body), creator_id: creator.id }), 201);
});
exports.updateCase = handler(async (req, res) => {
    const data = parse(z.object({ status: z.enum(CASE_STATUSES), staff_note: z.string().trim().max(2000).optional() }), req.body);
    const row = await db.MediaCase.findByPk(idOf(req));
    if (!row) throw notFound('Case');
    await change(req, row, data, 'case.changed', 'case');
    await notify((await findCreator(row.creator_id)).email, `Case #${row.id}: ${data.status.replace('_', ' ')}`, 'Sign in to see your case.');
    return sendSuccess(req, res, row);
});

// ── Channels and network ─────────────────────────────────────────────────────
const channelSchema = z.object({ platform: z.enum(['youtube', 'instagram', 'tiktok', 'other']), external_id: text(2, 100), url });

exports.channels = listAll('MediaChannel', ['external_id', 'url']);
exports.myChannels = listMine('MediaChannel');
exports.addChannel = handler(async (req, res) => {
    const creator = await myCreator(req);
    const data = parse(channelSchema, req.body);
    await limit('MediaChannel', creator, 20);
    if (await db.MediaChannel.findOne({ where: { platform: data.platform, external_id: data.external_id } })) {
        throw conflict('That channel is already registered. Contact support if it is yours.');
    }
    const verification_code = `baalvion-${crypto.randomBytes(6).toString('hex')}`;
    return sendSuccess(req, res, await db.MediaChannel.create({ ...data, creator_id: creator.id, verification_code }), 201);
});
exports.updateChannel = handler(async (req, res) => {
    const data = parse(z.object({
        verified: z.boolean().optional(),
        network_status: z.enum(['none', 'invited', 'linked', 'released']).optional(),
        revenue_share_bps: z.coerce.number().int().min(0).max(10000).optional(),
        terms_accepted: z.boolean().optional(),
    }), req.body);
    const row = await db.MediaChannel.findByPk(idOf(req));
    if (!row) throw notFound('Channel');
    const { verified, terms_accepted: terms, ...changes } = data;
    if (terms !== undefined) changes.terms_accepted_at = terms ? new Date() : null;
    if (verified !== undefined) changes.verified_at = verified ? new Date() : null;
    const isVerified = changes.verified_at !== undefined ? changes.verified_at : row.verified_at;
    if (['invited', 'linked'].includes(changes.network_status) && !isVerified) throw conflict('Verify channel ownership first');
    if (changes.network_status === 'invited' && row.network_status !== 'invited') {
        // YouTube's default for affiliate networks: 10 channel invitations in any 30 days.
        const since = new Date(Date.now() - 30 * 86_400_000);
        const recent = await db.MediaChannel.count({ where: { platform: 'youtube', invited_at: { [Op.gte]: since } } });
        if (row.platform === 'youtube' && recent >= INVITE_LIMIT) throw conflict(`${INVITE_LIMIT} YouTube invitations were already sent in the last 30 days`);
        changes.invited_at = new Date();
    }
    await change(req, row, changes, 'channel.changed', 'channel');
    return sendSuccess(req, res, row);
});
