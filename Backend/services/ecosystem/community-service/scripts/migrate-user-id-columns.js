'use strict';
/**
 * Widens every user-reference column from uuid to varchar(64). The platform's user ids are issued by
 * auth-service as plain integers, which a uuid column rejects ("invalid input syntax for type uuid"),
 * so notifications, KYC, nightlife, education and staff all failed for real tokens. A varchar holds a
 * uuid or an integer, existing values are kept as text, and indexes and unique constraints are kept.
 *
 * Only columns that are still uuid are touched, so re-running is a no-op. Dry run unless --apply.
 *
 *   node scripts/migrate-user-id-columns.js
 *   node scripts/migrate-user-id-columns.js --apply
 */
const { sequelize } = require('../models');

const APPLY = process.argv.includes('--apply');
const USER_COLUMN = '(user_id|_by|sender_id|owner_id|assigned_to|admin_id|actor_id|student_id|user_a_id|user_b_id)$';

(async () => {
    const [rows] = await sequelize.query(
        `SELECT table_name AS t, column_name AS c FROM information_schema.columns
          WHERE table_schema = 'community' AND data_type = 'uuid' AND column_name ~ :re ORDER BY 1, 2`,
        { replacements: { re: USER_COLUMN } },
    );
    console.log(`${APPLY ? 'APPLY' : 'DRY RUN'}: ${rows.length} uuid user column(s) to widen`);
    for (const { t, c } of rows) console.log(`  community.${t}.${c}`);
    if (!APPLY || !rows.length) return;
    await sequelize.transaction(async (transaction) => {
        for (const { t, c } of rows) {
            await sequelize.query(`ALTER TABLE community."${t}" ALTER COLUMN "${c}" TYPE varchar(64) USING "${c}"::text`, { transaction });
        }
    });
    console.log('done');
})().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => sequelize.close());
