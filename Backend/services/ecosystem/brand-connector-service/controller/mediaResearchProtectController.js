'use strict';
// Creator protection: pre-publish risk checks, rights records, a self-reported policy log and the disclosure assistant.
// Everything is limited to the signed-in user's own rows. Scripts are not stored: only a short fingerprint, so later scripts can be compared.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const risk = require('../service/researchRisk');
const policies = require('../service/riskPolicies');
const plans = require('../service/researchPlans');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };
const verified = (req) => { if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first.', 403); };
const monthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); };
const noTags = z.string().regex(/^[^<>]*$/, 'Remove the < and > characters');
const bool = z.boolean().optional();

const checkSchema = z.object({
    project: noTags.max(120).optional(),
    title: noTags.trim().min(1).max(300),
    description: z.string().max(12_000).default(''),
    script: z.string().max(60_000).default(''),
    tags: z.array(z.string().trim().min(1).max(100)).max(100).default([]),
    thumbnail_text: z.string().max(300).default(''),
    has_thumbnail: z.boolean().optional(),
    uploads_per_day: z.number().int().min(0).max(1000).optional(),
    declarations: z.object({
        script_by_ai: bool, human_edited: bool, adds_commentary: bool, uses_third_party_footage: bool, transformed: bool,
        uses_music: bool, uses_images: bool, uses_footage: bool, uses_voice_of_others: bool,
    }).strict().optional(),
    disclosure: z.object({
        real_person_likeness: bool, real_event_altered: bool, realistic_scene_fabricated: bool, synthetic_voice_realistic: bool, uses_ai_assistance: bool,
    }).strict().optional(),
});

const DISCLAIMER = 'This is an internal content-pattern check against YouTube\'s published policy themes. It is not a copyright or plagiarism scan, does not predict what YouTube will decide, and cannot guarantee that a video or channel is safe or will be monetised.';
const NOT_CHECKED = [
    'The picture in your thumbnail and the frames of your video (only the text you typed was read).',
    'Audio and video files: no fingerprinting, so music, footage and voices are not matched against anyone\'s works.',
    'Similarity with anyone else\'s content. Only your own earlier checks on this site are compared.',
    'Your channel\'s real standing with YouTube (strikes, claims, eligibility). Only YouTube knows these.',
];

const present = (row, withFindings = true) => ({
    id: row.id, project: row.project, title: row.title, attention: row.attention, created_at: row.created_at, policy_version: row.policy_version,
    ...(withFindings ? { findings: row.result.findings, counts: row.result.counts, disclosure: row.result.disclosure, policy: row.result.policy, disclaimer: DISCLAIMER, not_checked: NOT_CHECKED } : { counts: row.result.counts }),
});

exports.policies = handler(async (req, res) => sendSuccess(req, res, {
    ...(await policies.status()), items: Object.entries(policies.POLICIES).map(([id, p]) => ({ id, name: p.name, url: p.url, about: p.about })),
    note: 'These are links to YouTube\'s own pages with a short summary written by Baalvion. YouTube may have changed its policies since the date above.',
}));

exports.check = handler(async (req, res) => {
    verified(req);
    const userId = me(req);
    const input = parse(checkSchema, req.body);
    const plan = await plans.planFor(userId);
    const used = await db.MediaResearchRiskReport.count({ where: { user_id: userId, created_at: { [Op.gte]: monthStart() } } });
    if (used >= plan.riskChecks) throw new AppError('LIMIT', `You have used this month's ${plan.riskChecks} content checks on the ${plan.name} plan. They renew on the 1st.`, 403);
    const previous = (await db.MediaResearchRiskReport.findAll({ where: { user_id: userId }, order: [['created_at', 'DESC']], limit: 50, attributes: ['id', 'title', 'fingerprint', 'created_at'] })).map((r) => r.get({ plain: true }));
    const rights = (await db.MediaResearchRight.findAll({ where: { user_id: userId, ...(input.project ? { project: { [Op.in]: [input.project, ''] } } : {}) } })).map((r) => r.get({ plain: true }));
    const out = risk.analyze(input, { previous, rights });
    const pol = await policies.status();
    const result = {
        findings: out.findings, counts: out.counts, disclosure: out.disclosure,
        policy: { version: pol.version, staff_reviewed: pol.staff_reviewed, reviewed_at: pol.reviewed_at, note: pol.staff_reviewed ? null : 'The policy links have not yet been confirmed against the live YouTube pages by a Baalvion team member. Check the linked pages for the current wording.' },
    };
    const row = await db.MediaResearchRiskReport.create({ user_id: userId, project: input.project || null, title: input.title.slice(0, 200), words: out.words, fingerprint: out.fingerprint, result, attention: out.attention, policy_version: pol.version });
    return sendSuccess(req, res, { ...present(row), checks_left: Math.max(0, plan.riskChecks - used - 1) }, 201);
});

exports.reports = handler(async (req, res) => {
    const rows = await db.MediaResearchRiskReport.findAll({ where: { user_id: me(req) }, order: [['created_at', 'DESC']], limit: 100 });
    return sendSuccess(req, res, rows.map((r) => present(r, false)));
});
exports.report = handler(async (req, res) => {
    const row = await db.MediaResearchRiskReport.findOne({ where: { id: idOf(req), user_id: me(req) } });
    if (!row) throw notFound('Report');
    return sendSuccess(req, res, present(row));
});
exports.removeReport = handler(async (req, res) => {
    const n = await db.MediaResearchRiskReport.destroy({ where: { id: idOf(req), user_id: me(req) } });
    if (!n) throw notFound('Report');
    return sendSuccess(req, res, { removed: true });
});

/** Quick answer to the disclosure questions, with nothing stored. */
exports.disclosure = handler(async (req, res) => {
    const a = parse(checkSchema.shape.disclosure.unwrap(), req.body);
    return sendSuccess(req, res, { ...risk.assessDisclosure(a), policy: { name: policies.POLICIES.synthetic.name, url: policies.POLICIES.synthetic.url }, ...(await policies.status()) });
});

// ---- rights records ----
const rightSchema = z.object({
    project: noTags.max(120).optional(), kind: z.enum(['music', 'image', 'footage', 'voice', 'font', 'other']),
    title: noTags.trim().min(1).max(200), source: noTags.max(200).optional(), license: noTags.max(120).optional(),
    license_url: z.string().url().max(400).refine((u) => /^https?:\/\//.test(u), 'Use an http or https link').optional(),
    proof: noTags.max(1000).optional(), expires_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
const RIGHTS_LIMIT = 500;
exports.rights = handler(async (req, res) => {
    const rows = await db.MediaResearchRight.findAll({ where: { user_id: me(req) }, order: [['created_at', 'DESC']], limit: RIGHTS_LIMIT });
    return sendSuccess(req, res, rows);
});
exports.addRight = handler(async (req, res) => {
    verified(req);
    const d = parse(rightSchema, req.body);
    if ((await db.MediaResearchRight.count({ where: { user_id: me(req) } })) >= RIGHTS_LIMIT) throw new AppError('LIMIT', 'You have reached the limit of rights records.', 403);
    return sendSuccess(req, res, await db.MediaResearchRight.create({ ...d, project: d.project || '', user_id: me(req) }), 201);
});
exports.removeRight = handler(async (req, res) => {
    if (!(await db.MediaResearchRight.destroy({ where: { id: idOf(req), user_id: me(req) } }))) throw notFound('Rights record');
    return sendSuccess(req, res, { removed: true });
});

// ---- policy log (self-reported: YouTube does not give strike or claim details to other apps) ----
const eventSchema = z.object({
    kind: z.enum(['copyright_claim', 'copyright_strike', 'guidelines_warning', 'guidelines_strike', 'age_restriction', 'limited_ads', 'demonetized', 'other']),
    happened_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), video: noTags.max(200).optional(), notes: noTags.max(1000).optional(),
    status: z.enum(['open', 'appealed', 'resolved', 'expired']).default('open'),
});
exports.events = handler(async (req, res) => {
    const rows = await db.MediaResearchPolicyEvent.findAll({ where: { user_id: me(req) }, order: [['happened_on', 'DESC']], limit: 200 });
    const open = rows.filter((r) => r.status === 'open' || r.status === 'appealed');
    const reports = await db.MediaResearchRiskReport.findAll({ where: { user_id: me(req) }, order: [['created_at', 'DESC']], limit: 20, attributes: ['id', 'title', 'attention', 'created_at', 'result'] });
    const themes = {};
    for (const r of reports) for (const f of r.result.findings) if (f.classification === 'potential') themes[f.category] = (themes[f.category] || 0) + 1;
    return sendSuccess(req, res, {
        source_note: 'This log is what you tell us. YouTube does not let other apps read your strikes or claims, so check YouTube Studio for your real status.',
        open_count: open.length, items: rows,
        recurring_concerns: Object.entries(themes).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([category, times]) => ({ category, times, in_last_checks: reports.length })),
        history: reports.map((r) => ({ id: r.id, title: r.title, attention: r.attention, created_at: r.created_at })),
        guidance: {
            copyright_claim: 'Open the claim in YouTube Studio under Content, then Copyright. Check whether it is a claim (money or blocking) or a strike. Dispute only if you have the rights and can show proof.',
            copyright_strike: 'Strikes expire in 90 days if the issue is resolved. A takedown can be answered with a counter-notification only if you are sure it was a mistake; this is a legal step with consequences.',
            guidelines_strike: 'Read the removal reason in Studio, remove or fix similar videos, and appeal only if you believe the decision was wrong.',
        },
    });
});
exports.addEvent = handler(async (req, res) => {
    verified(req);
    const d = parse(eventSchema, req.body);
    return sendSuccess(req, res, await db.MediaResearchPolicyEvent.create({ ...d, user_id: me(req) }), 201);
});
exports.setEvent = handler(async (req, res) => {
    const { status } = parse(z.object({ status: z.enum(['open', 'appealed', 'resolved', 'expired']) }), req.body);
    const row = await db.MediaResearchPolicyEvent.findOne({ where: { id: idOf(req), user_id: me(req) } });
    if (!row) throw notFound('Entry');
    await row.update({ status });
    return sendSuccess(req, res, row);
});
exports.removeEvent = handler(async (req, res) => {
    if (!(await db.MediaResearchPolicyEvent.destroy({ where: { id: idOf(req), user_id: me(req) } }))) throw notFound('Entry');
    return sendSuccess(req, res, { removed: true });
});

/** Part of "delete everything". Free-access records (trial, referral and coupon ledger) are kept: they hold no content and stop repeat free access. */
exports.erase = async (userId) => {
    await db.MediaResearchRiskReport.destroy({ where: { user_id: userId } });
    await db.MediaResearchRight.destroy({ where: { user_id: userId } });
    await db.MediaResearchPolicyEvent.destroy({ where: { user_id: userId } });
    await db.MediaResearchReferralCode.destroy({ where: { user_id: userId } });
};

// ---- staff ----
/** A person confirms the policy links against the live YouTube pages. Reports then stop saying the references are unconfirmed. */
exports.staffReviewed = handler(async (req, res) => {
    const { note } = parse(z.object({ note: z.string().trim().min(3).max(300) }), req.body);
    const value = { version: policies.VERSION, date: new Date().toISOString().slice(0, 10), note };
    await db.MediaResearchSetting.upsert({ key: 'policy_reviewed_at', value, updated_by: me(req) });
    await audit.record(req, { action: 'research.policies_reviewed', targetType: 'research_policies', targetId: policies.VERSION, after: value });
    return sendSuccess(req, res, await policies.status());
});
