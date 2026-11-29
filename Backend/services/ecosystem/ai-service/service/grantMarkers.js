'use strict';
// One-per-person grants must survive erasure: erasing replaces the account, so without this a
// person could erase, sign in again and collect the free credits or the same code once more.
// Only a keyed one-way fingerprint of the sign-in is kept, and only until the grant lapses.
const db = require('../db/pool');
const { fingerprint } = require('../utils/secrets');

// Codes with no end date are remembered this long.
const OPEN_ENDED_DAYS = 365;

async function claimed(q, userId, grantRef) {
    const { rows: [u] } = await q.query('SELECT platform_subject FROM users WHERE id = $1', [userId]);
    if (!u) return false;
    const { rows } = await q.query('SELECT 1 FROM grant_markers WHERE subject_hash = $1 AND grant_ref = $2 AND expires_at > now()', [fingerprint(u.platform_subject), grantRef]);
    return rows.length > 0;
}

// Call before the subject is replaced.
async function remember(client, userId, subject) {
    const hash = fingerprint(subject);
    await client.query(
        `INSERT INTO grant_markers (subject_hash, grant_ref, expires_at)
         SELECT $2, origin_ref, expires_at FROM credit_buckets
         WHERE user_id = $1 AND origin_ref LIKE 'free:%' AND expires_at > now()
         ON CONFLICT DO NOTHING`,
        [userId, hash],
    );
    await client.query(
        `INSERT INTO grant_markers (subject_hash, grant_ref, expires_at)
         SELECT $2, 'coupon:' || r.coupon_code, COALESCE(c.expires_at, now() + make_interval(days => $3))
         FROM coupon_redemptions r JOIN coupons c ON c.code = r.coupon_code WHERE r.user_id = $1
         ON CONFLICT DO NOTHING`,
        [userId, hash, OPEN_ENDED_DAYS],
    );
}

const purgeExpired = () => db.query('DELETE FROM grant_markers WHERE expires_at <= now()');

module.exports = { claimed, remember, purgeExpired };
