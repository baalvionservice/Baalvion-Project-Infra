'use strict';
// Regional staff teams, and announcements from Baalvion Media Network to many creators at once.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const audit = require('../service/audit');
const { isCountry } = require('../service/regions');
const { sendingEnabled } = require('../service/mailer');
const { findPage } = require('../utils/page');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const parse = (schema, value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw invalid(parsed);
    return parsed.data;
};
const conflict = (message) => new AppError('CONFLICT', message, 409);
const countries = z.array(z.string().trim().toUpperCase().refine(isCountry, 'Not a country code')).max(250).transform((list) => [...new Set(list)].sort());

// ── Regional teams ──

const teamSchema = z.object({ name: z.string().trim().min(2).max(80), countries });

/** A country may belong to one team only, so every creator has one owner or none. */
const assertFree = async (list, exceptId = 0) => {
    if (!list.length) return;
    const clash = await db.MediaTeam.findOne({ where: { id: { [Op.ne]: exceptId }, countries: { [Op.overlap]: list } }, raw: true });
    if (clash) {
        const shared = clash.countries.filter((c) => list.includes(c));
        throw conflict(`${shared.join(', ')} already belong${shared.length === 1 ? 's' : ''} to ${clash.name}`);
    }
};

exports.teams = handler(async (req, res) => {
    const teams = await db.MediaTeam.findAll({ order: [['name', 'ASC']], raw: true });
    const members = await db.MediaTeamMember.findAll({ raw: true });
    // Creators per team, from one count per country rather than one query per team.
    const counts = await db.MediaCreator.findAll({
        attributes: ['country', [db.sequelize.fn('count', db.sequelize.col('id')), 'count']], group: ['country'], raw: true,
    });
    const byCountry = new Map(counts.map((c) => [c.country, Number(c.count)]));
    const covered = new Set(teams.flatMap((t) => t.countries));
    const uncovered = counts.filter((c) => !c.country || !covered.has(c.country)).reduce((sum, c) => sum + Number(c.count), 0);
    return sendSuccess(req, res, {
        teams: teams.map((t) => ({
            ...t,
            members: members.filter((m) => m.team_id === t.id).map((m) => m.user_id),
            creators: t.countries.reduce((sum, c) => sum + (byCountry.get(c) || 0), 0),
        })),
        creators_without_team: uncovered,
        mine: members.filter((m) => m.user_id === String(req.auth.userId)).map((m) => m.team_id),
        // Names for the member lists; the full staff list only for those who can change teams.
        staff: await db.StaffMember.findAll({
            where: req.staff.permissions.includes('region.manage') ? { active: true } : { user_id: [...new Set(members.map((m) => m.user_id))] },
            attributes: ['user_id', 'display_name', 'role'], order: [['display_name', 'ASC']], raw: true,
        }),
    });
});

exports.createTeam = handler(async (req, res) => {
    const data = parse(teamSchema, req.body);
    if (await db.MediaTeam.findOne({ where: { name: data.name } })) throw conflict('A team with that name already exists');
    await assertFree(data.countries);
    const row = await db.sequelize.transaction(async (t) => {
        const created = await db.MediaTeam.create(data, { transaction: t });
        await audit.record(req, { action: 'team.created', targetType: 'team', targetId: created.id, after: data }, t);
        return created;
    });
    return sendSuccess(req, res, row, 201);
});

exports.updateTeam = handler(async (req, res) => {
    const row = await db.MediaTeam.findByPk(idOf(req));
    if (!row) throw notFound('Team');
    const data = parse(teamSchema.partial(), req.body);
    if (data.name && data.name !== row.name && (await db.MediaTeam.findOne({ where: { name: data.name } }))) throw conflict('A team with that name already exists');
    if (data.countries) await assertFree(data.countries, row.id);
    await db.sequelize.transaction(async (t) => {
        const before = { name: row.name, countries: row.countries };
        await row.update(data, { transaction: t });
        await audit.record(req, { action: 'team.changed', targetType: 'team', targetId: row.id, before, after: data }, t);
    });
    return sendSuccess(req, res, row);
});

exports.deleteTeam = handler(async (req, res) => {
    const row = await db.MediaTeam.findByPk(idOf(req));
    if (!row) throw notFound('Team');
    await db.sequelize.transaction(async (t) => {
        await row.destroy({ transaction: t });
        await audit.record(req, { action: 'team.deleted', targetType: 'team', targetId: row.id, before: { name: row.name, countries: row.countries } }, t);
    });
    return sendSuccess(req, res, { deleted: true });
});

exports.addMember = handler(async (req, res) => {
    const row = await db.MediaTeam.findByPk(idOf(req));
    if (!row) throw notFound('Team');
    const { user_id: userId } = parse(z.object({ user_id: z.string().trim().min(1).max(64) }), req.body);
    // Only people already on the staff list can join a team.
    if (!(await db.StaffMember.findOne({ where: { user_id: userId, active: true } }))) throw new AppError('VALIDATION_ERROR', 'Add this person to the staff first', 400);
    await db.sequelize.transaction(async (t) => {
        await db.MediaTeamMember.findOrCreate({ where: { team_id: row.id, user_id: userId }, transaction: t });
        await audit.record(req, { action: 'team.member_added', targetType: 'team', targetId: row.id, after: { user_id: userId } }, t);
    });
    return sendSuccess(req, res, { team_id: row.id, user_id: userId }, 201);
});

exports.removeMember = handler(async (req, res) => {
    const teamId = idOf(req);
    const userId = String(req.params.userId || '').slice(0, 64);
    await db.sequelize.transaction(async (t) => {
        const gone = await db.MediaTeamMember.destroy({ where: { team_id: teamId, user_id: userId }, transaction: t });
        if (!gone) throw notFound('Team member');
        await audit.record(req, { action: 'team.member_removed', targetType: 'team', targetId: teamId, before: { user_id: userId } }, t);
    });
    return sendSuccess(req, res, { removed: true });
});

// ── Announcements ──

const STATUSES = ['applied', 'screening', 'approved', 'onboarding', 'active', 'paused', 'offboarding'];
const announcementSchema = z.object({
    subject: z.string().trim().min(5).max(160),
    body: z.string().trim().min(10).max(5000),
    send_email: z.boolean().default(false),
    statuses: z.array(z.enum(STATUSES)).min(1).max(STATUSES.length).default(['active']),
    countries: countries.default([]),
    relationship: z.union([z.literal(''), z.enum(['independent', 'managed'])]).transform((v) => v || null).nullish(),
    team_id: z.union([z.literal(''), z.coerce.number().int().positive()]).transform((v) => v || null).nullish(),
});

// Stands for "no country at all": an empty list means every country, so reaching nobody needs a value.
const NOBODY = '--';

/**
 * The countries an announcement reaches. No countries and no team: everyone. A team: its countries,
 * narrowed to the announcement's own list when it has one. Nothing left over: nobody.
 */
const audienceCountries = async (row) => {
    if (!row.team_id) return row.countries;
    const team = await db.MediaTeam.findByPk(row.team_id, { raw: true });
    const teamCountries = team ? team.countries : [];
    const list = row.countries.length ? row.countries.filter((c) => teamCountries.includes(c)) : teamCountries;
    return list.length ? list : [NOBODY];
};

/** Which creators an announcement reaches, as a condition on media_creators. */
const audienceWhere = (row, list) => ({
    status: { [Op.in]: row.statuses },
    ...(list.length ? { country: { [Op.in]: list } } : {}),
    ...(row.relationship ? { relationship: row.relationship } : {}),
});

const view = (row) => (row.toJSON ? row.toJSON() : row);

exports.announcements = handler(async (req, res) =>
    sendSuccess(req, res, (await findPage(req, res, db.MediaAnnouncement, { search: ['subject'] })).map(view)));

exports.createAnnouncement = handler(async (req, res) => {
    const data = parse(announcementSchema, req.body);
    const row = await db.sequelize.transaction(async (t) => {
        const created = await db.MediaAnnouncement.create({ ...data, created_by: String(req.auth.userId) }, { transaction: t });
        await audit.record(req, { action: 'announcement.written', targetType: 'announcement', targetId: created.id, after: { subject: data.subject, send_email: data.send_email } }, t);
        return created;
    });
    return sendSuccess(req, res, view(row), 201);
});

exports.updateAnnouncement = handler(async (req, res) => {
    const row = await db.MediaAnnouncement.findByPk(idOf(req));
    if (!row) throw notFound('Announcement');
    if (row.status !== 'draft') throw conflict('Only a draft can be changed');
    const data = parse(announcementSchema.partial(), req.body);
    await row.update(data);
    return sendSuccess(req, res, view(row));
});

/** How many creators a draft would reach now, and how many of them would get an email. */
exports.previewAnnouncement = handler(async (req, res) => {
    const row = await db.MediaAnnouncement.findByPk(idOf(req));
    if (!row) throw notFound('Announcement');
    const where = audienceWhere(row, await audienceCountries(row));
    const [creators, emails] = await Promise.all([
        db.MediaCreator.count({ where }),
        row.send_email ? db.MediaCreator.count({ where: { ...where, announcement_emails: true } }) : 0,
    ]);
    return sendSuccess(req, res, { creators, emails, email_sending_on: sendingEnabled() });
});

const SITE = () => (process.env.MEDIA_SITE_URL || 'https://media.baalvion.com').replace(/\/$/, '');

// Sending is the point of no return: a second person approves it, the audience is fixed, and the
// emails are queued in one statement inside the database (fast even for a million creators).
exports.sendAnnouncement = handler(async (req, res) => {
    const result = await db.sequelize.transaction(async (t) => {
        const row = await db.MediaAnnouncement.findByPk(idOf(req), { transaction: t, lock: t.LOCK.UPDATE });
        if (!row) throw notFound('Announcement');
        if (row.status !== 'draft') throw conflict('This announcement has already been sent or cancelled');
        if (row.created_by === String(req.auth.userId)) throw new AppError('FORBIDDEN', 'Someone other than the writer must approve sending', 403);
        const list = await audienceCountries(row);
        const where = audienceWhere(row, list);
        const audience = await db.MediaCreator.count({ where, transaction: t });
        let queued = 0;
        if (row.send_email) {
            const footer = `\n\n—\nYou get this as a Baalvion Media Network creator. To stop announcement emails, untick them in your profile: ${SITE()}/studio#profile`;
            const [, inserted] = await db.sequelize.query(
                `INSERT INTO brand.media_outbox (to_email, subject, body, status, announcement_id, created_at)
                 SELECT c.email, :subject, :body, :status, :id, now()
                   FROM brand.media_creators c
                  WHERE c.status = ANY(ARRAY[:statuses]::varchar[])
                    AND (:anyCountry OR c.country = ANY(ARRAY[:countries]::varchar[]))
                    AND (:relationship::varchar IS NULL OR c.relationship = :relationship::varchar)
                    AND c.announcement_emails = true`,
                {
                    replacements: {
                        subject: row.subject.slice(0, 200), body: (row.body + footer).slice(0, 6000), status: sendingEnabled() ? 'queued' : 'recorded', id: row.id,
                        statuses: row.statuses, anyCountry: list.length === 0, countries: list.length ? list : [NOBODY], relationship: row.relationship,
                    },
                    transaction: t,
                },
            );
            queued = typeof inserted === 'number' ? inserted : (inserted && inserted.rowCount) || 0;
        }
        await row.update({ status: 'sent', approved_by: String(req.auth.userId), sent_at: new Date(), countries: list, audience_count: audience, emails_queued: queued }, { transaction: t });
        await audit.record(req, { action: 'announcement.sent', targetType: 'announcement', targetId: row.id, after: { audience, emails: queued } }, t);
        return row;
    });
    return sendSuccess(req, res, view(result));
});

exports.cancelAnnouncement = handler(async (req, res) => {
    const row = await db.MediaAnnouncement.findByPk(idOf(req));
    if (!row) throw notFound('Announcement');
    if (row.status !== 'draft') throw conflict('Only a draft can be cancelled');
    await db.sequelize.transaction(async (t) => {
        await row.update({ status: 'cancelled' }, { transaction: t });
        await audit.record(req, { action: 'announcement.cancelled', targetType: 'announcement', targetId: row.id }, t);
    });
    return sendSuccess(req, res, view(row));
});

/** The latest announcements that reached this creator, newest first, for their studio. */
exports.myAnnouncements = handler(async (req, res) => {
    const creator = await db.MediaCreator.findOne({ where: { user_id: String(req.auth.userId) }, raw: true });
    if (!creator) return sendSuccess(req, res, []);
    // The audience was fixed when it was sent: statuses, countries (empty = all) and relationship.
    const [rows] = await db.sequelize.query(
        `SELECT id, subject, body, sent_at FROM brand.media_announcements
          WHERE status = 'sent'
            AND :status = ANY(statuses)
            AND (cardinality(countries) = 0 OR :country::varchar = ANY(countries))
            AND (relationship IS NULL OR relationship = :relationship)
          ORDER BY sent_at DESC LIMIT 20`,
        { replacements: { status: creator.status, country: creator.country || NOBODY, relationship: creator.relationship } },
    );
    return sendSuccess(req, res, rows);
});

exports._test = { audienceCountries, audienceWhere };
