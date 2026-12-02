'use strict';
// The rules of the creator workspace, kept apart from the database so they can be tested directly.

const STATUSES = ['idea', 'scripting', 'production', 'review', 'scheduled', 'published', 'archived'];
const KINDS = ['video', 'short', 'post'];
const ROLES = ['owner', 'editor', 'reviewer', 'viewer'];

// What each role may do. Owners can do everything; viewers can only read.
const CAN = {
    edit: ['owner', 'editor'],          // create, change, move, duplicate, delete content
    comment: ['owner', 'editor', 'reviewer'],
    requestApproval: ['owner', 'editor'],
    decide: ['owner', 'reviewer'],      // approve or ask for changes
    manage: ['owner'],                  // members, invites, settings
};
const can = (role, action) => (CAN[action] || []).includes(role);

// Platforms a plan can mention. None can be published to from here yet: each needs that platform's approved API access.
const PLATFORMS = {
    youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', pinterest: 'Pinterest', x: 'X',
};
const capabilities = () => Object.entries(PLATFORMS).map(([id, name]) => ({
    id, name, publish: false, schedule: false, analytics: id === 'youtube' ? 'connect a channel under My channels (read-only analytics)' : false,
    reason: id === 'youtube'
        ? 'Uploading needs Google\'s upload permission and verification, which this product does not have yet.'
        : `Needs approved ${name} API access and an authorised account connection, which are not set up.`,
    manual: 'You can plan a caption and a date here and mark the post as done yourself once you have posted it.',
}));

/**
 * Whether an item may move to a status. Scheduling or publishing needs an approval when the workspace asks for one.
 * Returns null when allowed, or the reason it is not.
 */
const moveBlocked = ({ workspace, item, to }) => {
    if (!STATUSES.includes(to)) return 'Unknown status';
    if (item.is_template && to !== 'idea') return 'A template stays as an idea. Use it to make a new item.';
    if (workspace.require_approval && ['scheduled', 'published'].includes(to) && item.approval !== 'approved') return 'This workspace needs approval before scheduling or publishing.';
    return null;
};

/** Changing what was approved (the words or the plan) takes the approval away, so approval always describes the current content. */
const CONTENT_FIELDS = ['title', 'script', 'description', 'tags', 'notes', 'kind', 'targets'];
const resetsApproval = (item, changes) => item.approval === 'approved' && CONTENT_FIELDS.some((k) => k in changes && JSON.stringify(changes[k]) !== JSON.stringify(item[k]));

/** Result of an approval action, or an error string. */
const approvalStep = ({ role, item, action }) => {
    if (action === 'request') {
        if (!can(role, 'requestApproval')) return { error: 'Only owners and editors can ask for approval.' };
        if (item.approval === 'approved') return { error: 'This is already approved.' };
        return { approval: 'requested' };
    }
    if (!can(role, 'decide')) return { error: 'Only owners and reviewers can approve or ask for changes.' };
    if (item.approval !== 'requested') return { error: 'Approval has not been requested for this item.' };
    return { approval: action === 'approve' ? 'approved' : 'changes_requested' };
};

const day = (d) => (d ? String(d).slice(0, 10) : null);
const OPEN = (s) => !['published', 'archived'].includes(s);

/** Items needing attention: overdue, due today, or due within `ahead` days. Templates and finished items are left out. */
const reminders = (items, today, ahead = 3) => {
    const end = new Date(Date.parse(`${today}T00:00:00Z`) + ahead * 86_400_000).toISOString().slice(0, 10);
    const out = [];
    for (const it of items) {
        if (it.is_template || !OPEN(it.status)) continue;
        for (const [field, label] of [['due_on', 'work due'], ['publish_on', 'planned to publish']]) {
            const d = day(it[field]);
            if (!d || d > end) continue;
            out.push({ item_id: it.id, workspace_id: it.workspace_id, title: it.title, status: it.status, kind: label, date: d, state: d < today ? 'overdue' : d === today ? 'today' : 'soon' });
        }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
};

/** Counts from the rows themselves. Nothing is estimated. */
const report = (items, { today, days = 30 }) => {
    const real = items.filter((i) => !i.is_template);
    const since = new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, real.filter((i) => i.status === s).length]));
    const done = real.filter((i) => i.status === 'published' && day(i.published_on) && day(i.published_on) >= since);
    const planned = done.filter((i) => day(i.publish_on));
    const onTime = planned.filter((i) => day(i.published_on) <= day(i.publish_on));
    const overdue = real.filter((i) => OPEN(i.status) && ((day(i.due_on) && day(i.due_on) < today) || (day(i.publish_on) && day(i.publish_on) < today)));
    const weeks = {};
    for (const i of done) {
      const d = new Date(`${day(i.published_on)}T00:00:00Z`); const mon = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
      weeks[mon] = (weeks[mon] || 0) + 1;
    }
    const kinds = {}; for (const i of done) kinds[i.kind] = (kinds[i.kind] || 0) + 1;
    return {
        days, by_status: byStatus, published_in_period: done.length, published_by_kind: kinds,
        on_time: planned.length ? { of: planned.length, on_time: onTime.length, rate: Math.round((onTime.length / planned.length) * 100) } : null,
        overdue: overdue.length, per_week: Object.entries(weeks).sort().map(([week_starting, published]) => ({ week_starting, published })),
        pipeline: real.filter((i) => OPEN(i.status) && i.status !== 'idea').length,
    };
};

module.exports = { STATUSES, KINDS, ROLES, PLATFORMS, can, capabilities, moveBlocked, resetsApproval, approvalStep, reminders, report, CONTENT_FIELDS };
