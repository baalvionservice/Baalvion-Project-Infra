'use strict';
/**
 * Gives a user a reserved member number (below 10000000, e.g. 666 -> HR-00000666) and optionally a
 * display name. Reserved numbers are never generated randomly, so this is the only way to get one.
 * Refuses a number already held by someone else. Dry run unless --apply is passed.
 *
 *   node scripts/assignMemberNumber.cjs --user 8 --number 666 --name "Allen"
 *   node scripts/assignMemberNumber.cjs --user 8 --number 666 --name "Allen" --apply
 */
const { CommerceMemberProfile, connectDB, sequelize } = require('../models');
const { MIN, formatMemberNumber } = require('../utils/memberId');

const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : undefined; };
const APPLY = process.argv.includes('--apply');

(async () => {
    const userId = arg('user');
    const number = Number(arg('number'));
    const name = arg('name');
    if (!userId || !Number.isInteger(number) || number < 1 || number >= MIN) throw new Error(`--user and --number (1 to ${MIN - 1}) are required`);
    await connectDB();
    const holder = await CommerceMemberProfile.findOne({ where: { memberNumber: number } });
    if (holder && String(holder.userId) !== String(userId)) throw new Error(`${formatMemberNumber(number)} already belongs to user ${holder.userId}`);
    const profile = await CommerceMemberProfile.findByPk(userId);
    console.log(`${APPLY ? 'APPLY' : 'DRY RUN'}: user ${userId} ${profile ? `(currently ${formatMemberNumber(profile.memberNumber)})` : '(no profile yet)'} -> ${formatMemberNumber(number)}${name ? ` "${name}"` : ''}`);
    if (!APPLY) return;
    if (profile) await profile.update({ memberNumber: number, ...(name ? { displayName: name } : {}) });
    else await CommerceMemberProfile.create({ userId, memberNumber: number, displayName: name || null });
    console.log('done');
})().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => sequelize.close());
