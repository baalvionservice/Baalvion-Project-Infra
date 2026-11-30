'use strict';
// For a monitor or cron: exits 1 and says why when something needs attention.
//   node scripts/check.js
require('dotenv').config({ quiet: true });
const db = require('../db/pool');

async function main() {
    const problems = [];
    const url = process.env.CHECK_URL || `http://127.0.0.1:${process.env.PORT || 3112}/health`;
    const health = await fetch(url, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
    if (!health) problems.push(`the service does not answer at ${url}`);
    const one = async (sql) => (await db.query(sql)).rows[0];
    const beat = await one("SELECT EXTRACT(EPOCH FROM now() - MAX(seen_at))::int AS age FROM worker_heartbeats");
    if (beat.age === null || beat.age > 120) problems.push(beat.age === null ? 'the worker has never reported' : `the worker was last seen ${beat.age} seconds ago`);
    const stuck = await one("SELECT COUNT(*)::int AS n FROM generation_jobs WHERE status IN ('queued','submitted','running') AND created_at < now() - interval '1 hour'");
    if (stuck.n) problems.push(`${stuck.n} generations have been running for over an hour`);
    const publishing = await one("SELECT COUNT(*)::int AS n FROM post_targets WHERE status = 'publishing' AND next_attempt_at < now() - interval '30 minutes'");
    if (publishing.n) problems.push(`${publishing.n} posts are waiting to be published for over 30 minutes`);
    const hooks = await one("SELECT COUNT(*)::int AS n FROM webhook_events WHERE error IS NOT NULL AND processed_at IS NULL AND received_at < now() - interval '15 minutes'");
    if (hooks.n) problems.push(`${hooks.n} payment notifications are failing`);
    if (problems.length) {
        console.error(`PROBLEM: ${problems.join('; ')}`);
        process.exitCode = 1;
    } else {
        console.log('OK');
    }
}

main().catch((err) => { console.error(`PROBLEM: check failed: ${err.message}`); process.exitCode = 1; }).finally(() => db.pool.end());
