'use strict';
// Tells the team something is waiting. No personal details go in the email, and each kind is
// sent at most once every ten minutes so a flood of forms cannot flood the inbox.
const { notify } = require('./notify');

const GAP = 10 * 60_000;
const last = new Map();

const teamNotice = async (kind, now = Date.now()) => {
    const to = process.env.MEDIA_TEAM_EMAIL;
    if (!to || now - (last.get(kind) ?? -GAP) < GAP) return false;
    last.set(kind, now);
    await notify(to, `Waiting for you: ${kind}`, `There is a new ${kind} in the Baalvion Media admin panel. More may arrive in the next ten minutes without another email.`);
    return true;
};

module.exports = { teamNotice };
