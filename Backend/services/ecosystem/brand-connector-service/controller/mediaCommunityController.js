'use strict';
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../models');
const audit = require('../service/audit');
const { notify } = require('../service/notify');
const { brandFor, requireVerified } = require('../service/brandAccess');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');
const { findPage } = require('../utils/page');

const conflict = (message) => new AppError('CONFLICT', message, 409);
const forbidden = (message) => new AppError('FORBIDDEN', message, 403);
const parse = (schema, value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw invalid(parsed);
    return parsed.data;
};
const sha = (value) => crypto.createHash('sha256').update(value).digest('hex');
const myCreator = async (req) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
    if (!creator) throw notFound('Creator profile');
    return creator;
};

// ── Brand team ───────────────────────────────────────────────────────────────
const MAX_MEMBERS = 10;
const owner = async (req) => {
    const access = await brandFor(req);
    if (!access || access.role !== 'owner') throw forbidden('Only the company owner manages the team');
    return access.brand;
};
const member = ({ id, label, role, user_id: user }) => ({ id, label, role, joined: Boolean(user) });

exports.team = handler(async (req, res) => {
    const brand = await owner(req);
    return sendSuccess(req, res, (await db.MediaBrandMember.findAll({ where: { brand_id: brand.id }, order: [['id', 'ASC']] })).map(member));
});

exports.inviteMember = handler(async (req, res) => {
    const brand = await owner(req);
    const data = parse(z.object({ label: z.string().trim().min(2).max(120), role: z.enum(['manager', 'viewer']) }), req.body);
    if ((await db.MediaBrandMember.count({ where: { brand_id: brand.id } })) >= MAX_MEMBERS) throw conflict(`A team can have ${MAX_MEMBERS} members`);
    // Shown once; only its hash is kept.
    const code = crypto.randomBytes(12).toString('base64url');
    const row = await db.MediaBrandMember.create({ brand_id: brand.id, ...data, code_hash: sha(code), expires_at: new Date(Date.now() + 7 * 86_400_000) });
    return sendSuccess(req, res, { ...member(row), code }, 201);
});

exports.removeMember = handler(async (req, res) => {
    const brand = await owner(req);
    const removed = await db.MediaBrandMember.destroy({ where: { id: idOf(req), brand_id: brand.id } });
    if (!removed) throw notFound('Team member');
    return sendSuccess(req, res, { removed: true });
});

exports.join = handler(async (req, res) => {
    const { code } = parse(z.object({ code: z.string().trim().min(10).max(64) }), req.body);
    if (await brandFor(req)) throw conflict('This account already belongs to a company');
    const invitation = await db.MediaBrandMember.findOne({ where: { code_hash: sha(code), user_id: null } });
    if (!invitation || invitation.expires_at < new Date()) throw notFound('Invitation code');
    // Only one person can claim it, even if two try at once.
    const [claimed] = await db.MediaBrandMember.update(
        { user_id: String(req.auth.userId), code_hash: null },
        { where: { id: invitation.id, user_id: null } },
    );
    if (!claimed) throw notFound('Invitation code');
    return sendSuccess(req, res, { joined: true });
});

// ── Shortlist ────────────────────────────────────────────────────────────────
const LISTED = { status: 'active', listed_consent: true };
const publicCreator = (c) => ({ id: c.id, display_name: c.display_name, channel_url: c.channel_url, niche: c.niche, country: c.country, bio: c.bio });

exports.shortlist = handler(async (req, res) => {
    const brand = await requireVerified(req);
    const saved = await db.MediaShortlist.findAll({ where: { brand_id: brand.id }, order: [['id', 'DESC']] });
    // Someone who has since hidden their profile disappears from the list.
    const creators = await db.MediaCreator.findAll({ where: { id: saved.map((s) => s.creator_id), ...LISTED } });
    return sendSuccess(req, res, creators.map(publicCreator));
});

exports.addToShortlist = handler(async (req, res) => {
    const brand = await requireVerified(req, { write: true });
    const creator = await db.MediaCreator.findOne({ where: { id: idOf(req), ...LISTED } });
    if (!creator) throw notFound('Creator');
    if ((await db.MediaShortlist.count({ where: { brand_id: brand.id } })) >= 500) throw conflict('Your shortlist is full');
    await db.MediaShortlist.findOrCreate({ where: { brand_id: brand.id, creator_id: creator.id } });
    return sendSuccess(req, res, { saved: true }, 201);
});

exports.removeFromShortlist = handler(async (req, res) => {
    const brand = await requireVerified(req, { write: true });
    await db.MediaShortlist.destroy({ where: { brand_id: brand.id, creator_id: idOf(req) } });
    return sendSuccess(req, res, { saved: false });
});

// ── Messages about one invitation ────────────────────────────────────────────
// Returns the invitation and which side the caller is on, or nothing at all.
const conversation = async (req, side) => {
    const invite = await db.MediaInvite.findByPk(idOf(req));
    if (!invite) throw notFound('Conversation');
    const brief = await db.MediaBrief.findByPk(invite.brief_id);
    if (side === 'creator') {
        const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) } });
        if (!creator || creator.id !== invite.creator_id) throw notFound('Conversation');
        return { invite, brief, creator };
    }
    const access = await brandFor(req);
    if (!access || access.brand.id !== brief.brand_id) throw notFound('Conversation');
    return { invite, brief, access };
};
const thread = async (inviteId) => (await db.MediaMessage.findAll({ where: { invite_id: inviteId }, order: [['id', 'ASC']] }))
    .map((m) => ({ id: m.id, side: m.side, body: m.body }));
const text = z.object({ body: z.string().trim().min(1).max(2000) });

const messageRoutes = (side) => ({
    read: handler(async (req, res) => {
        const { invite } = await conversation(req, side);
        return sendSuccess(req, res, await thread(invite.id));
    }),
    send: handler(async (req, res) => {
        const { invite, brief, access, creator } = await conversation(req, side);
        if (access && access.role === 'viewer') throw forbidden('Your team role can read but not send');
        if (invite.status === 'declined') throw conflict('This invitation was declined');
        const { body } = parse(text, req.body);
        if ((await db.MediaMessage.count({ where: { invite_id: invite.id } })) >= 500) throw conflict('This conversation is full. Contact support.');
        await db.MediaMessage.create({ invite_id: invite.id, side, author_id: String(req.auth.userId), body });
        // The message stays on the site; email only says there is one.
        const to = side === 'brand'
            ? (await db.MediaCreator.findByPk(invite.creator_id)).email
            : (await db.MediaBrand.findByPk(brief.brand_id)).email;
        await notify(to, `New message about: ${brief.title}`, side === 'brand' ? 'Sign in to read it.' : `${creator.display_name} sent a message. Sign in to read it.`);
        return sendSuccess(req, res, await thread(invite.id), 201);
    }),
});
exports.brandMessages = messageRoutes('brand');
exports.creatorMessages = messageRoutes('creator');

// Staff can read a conversation to settle a dispute. Reading it is recorded.
exports.staffMessages = handler(async (req, res) => {
    const invite = await db.MediaInvite.findByPk(idOf(req));
    if (!invite) throw notFound('Conversation');
    await audit.record(req, { action: 'messages.read', targetType: 'invite', targetId: invite.id });
    return sendSuccess(req, res, await thread(invite.id));
});

// ── Referrals ────────────────────────────────────────────────────────────────
// Tracking only. No reward is promised until terms are published.
const codeFor = (creatorId) => `${creatorId.toString(36)}-${sha(`referral:${creatorId}`).slice(0, 6)}`;

exports.myReferrals = handler(async (req, res) => {
    const creator = await myCreator(req);
    const used = await db.MediaReferral.findOne({ where: { referred_creator_id: creator.id } });
    return sendSuccess(req, res, {
        code: codeFor(creator.id),
        referred: await db.MediaReferral.count({ where: { referrer_creator_id: creator.id } }),
        used_a_code: Boolean(used),
    });
});

exports.useReferral = handler(async (req, res) => {
    const { code } = parse(z.object({ code: z.string().trim().toLowerCase().max(20) }), req.body);
    const creator = await myCreator(req);
    const referrerId = parseInt(code.split('-')[0], 36);
    if (!Number.isInteger(referrerId) || referrerId === creator.id || codeFor(referrerId) !== code) throw notFound('Referral code');
    if (!(await db.MediaCreator.findByPk(referrerId))) throw notFound('Referral code');
    // Only new applicants: an established creator cannot be claimed afterwards.
    if (creator.status !== 'applied') throw conflict('A referral code can only be added while your application is new');
    if (await db.MediaReferral.findOne({ where: { referred_creator_id: creator.id } })) throw conflict('You have already used a code');
    await db.MediaReferral.create({ referrer_creator_id: referrerId, referred_creator_id: creator.id });
    return sendSuccess(req, res, { recorded: true }, 201);
});

exports.referrals = handler(async (req, res) => {
    const rows = await findPage(req, res, db.MediaReferral, { statuses: false });
    const ids = rows.flatMap((r) => [r.referrer_creator_id, r.referred_creator_id]);
    const name = new Map((await db.MediaCreator.findAll({ where: { id: ids } })).map((c) => [c.id, c.display_name]));
    return sendSuccess(req, res, rows.map((r) => ({ id: r.id, referrer: name.get(r.referrer_creator_id), referred: name.get(r.referred_creator_id) })));
});

// ── Academy ──────────────────────────────────────────────────────────────────
exports.myLessons = handler(async (req, res) => {
    const creator = await myCreator(req);
    return sendSuccess(req, res, (await db.MediaLesson.findAll({ where: { creator_id: creator.id } })).map((l) => l.slug));
});
exports.completeLesson = handler(async (req, res) => {
    const { slug } = parse(z.object({ slug: z.string().regex(/^[a-z0-9-]{3,80}$/) }), req.body);
    const creator = await myCreator(req);
    if ((await db.MediaLesson.count({ where: { creator_id: creator.id } })) >= 200) throw conflict('Lesson limit reached');
    await db.MediaLesson.findOrCreate({ where: { creator_id: creator.id, slug } });
    return sendSuccess(req, res, { completed: slug }, 201);
});
