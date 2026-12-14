'use strict';
const { signals } = require('../lib/signals');

/** Call inside the transaction that added a view report. */
async function check(db, postId) {
  const history = await db.q(
    'SELECT views, likes, comments, source, taken_at FROM ctmarket.snapshots WHERE post_id=$1 ORDER BY taken_at, id', [postId]);
  for (const { rule, detail } of signals(history)) {
    // A new jump or drop re-opens a dismissed flag. Low reactions would repeat on every reading, so it does not.
    await db.q(
      `INSERT INTO ctmarket.post_flags (post_id, rule, detail) VALUES ($1,$2,$3)
       ON CONFLICT (post_id, rule) DO UPDATE SET detail=$3, status='open', decided_by=NULL, decided_at=NULL
       WHERE ctmarket.post_flags.status='dismissed' AND $2 <> 'few_reactions'`, [postId, rule, detail]);
  }
}

module.exports = { check };
