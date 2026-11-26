'use strict';
// Removes old records once someone has decided how long to keep them. Every period is unset
// by default, so nothing is ever deleted until a retention rule is configured.
const { Op } = require('sequelize');
const db = require('../models');

const RULES = [
    { key: 'notices', env: 'RETAIN_NOTICES_DAYS', model: 'MediaOutbox', where: {}, label: 'Email notices' },
    { key: 'rejected_enquiries', env: 'RETAIN_REJECTED_APPLICATIONS_DAYS', model: 'Enquiry', where: { status: 'rejected' }, label: 'Rejected applications and messages' },
    { key: 'messages', env: 'RETAIN_MESSAGES_DAYS', model: 'MediaMessage', where: {}, label: 'Brand and creator messages' },
];

const apply = async ({ dryRun = true, env = process.env, now = Date.now() } = {}) => {
    const results = [];
    for (const rule of RULES) {
        const days = Number(env[rule.env]);
        // Under 30 days is treated as a typing mistake, not a policy.
        if (!Number.isInteger(days) || days < 30) {
            results.push({ key: rule.key, label: rule.label, days: null, count: 0 });
            continue;
        }
        const where = { ...rule.where, created_at: { [Op.lt]: new Date(now - days * 86_400_000) } };
        const count = dryRun ? await db[rule.model].count({ where }) : await db[rule.model].destroy({ where });
        results.push({ key: rule.key, label: rule.label, days, count });
    }
    return results;
};

module.exports = { apply };
