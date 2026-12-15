'use strict';
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { q, one, tx, fail, found, audit } = require('../lib/core');
const video = require('../lib/video');

const mediaPath = (name) => path.join(config.mediaDir, path.basename(name));
const HOLD_HOURS = 72;
const HOLD_LIMIT = 3;
const MAX_AT_ONCE = 360; // every look in every shape, for ten opening lines

const balance = async (db, brandId) =>
  (await db.one('SELECT coalesce(sum(credits),0)::int AS total FROM ctmarket.credit_entries WHERE brand_id=$1', [brandId])).total;

/** Queues one version per opening line, look, shape and starting point. Staff can make them without charging credits. */
async function queue(actor, brand, campaignId, videoId, { hooks, captions, shapes, styles, start_offsets: offsets }, { free = false } = {}) {
  const price = free ? 0 : config.creditsPerVersion;
  return tx(async (db) => {
    await db.q('SELECT 1 FROM ctmarket.brands WHERE id=$1 FOR UPDATE', [brand.id]); // one spend at a time
    const source = found(await db.one('SELECT * FROM ctmarket.videos WHERE id=$1 AND campaign_id=$2 AND removed_at IS NULL', [videoId, campaignId]), 'Video');
    const count = hooks.length * styles.length * shapes.length * offsets.length;
    if (count > MAX_AT_ONCE) fail(400, 'TOO_MANY', `Ask for at most ${MAX_AT_ONCE} versions at a time`);
    if (offsets.some((s) => s >= Number(source.duration_seconds) - 1)) fail(400, 'START', 'A starting point is past the end of the video');
    const cost = count * price;
    const have = await balance(db, brand.id);
    if (cost && have < cost) fail(402, 'NO_CREDITS', `This needs ${cost} credits and you have ${have}`);
    const combos = hooks.flatMap((hook) => styles.flatMap((style) => shapes.flatMap((shape) => offsets.map((start) => ({ hook, style, shape, start })))));
    for (const [n, { hook, style, shape, start }] of combos.entries()) {
      const row = await db.one(
        `INSERT INTO ctmarket.versions (video_id, campaign_id, shape, hook, caption, start_seconds, credits, style)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [source.id, campaignId, shape, hook, captions.length ? captions[n % captions.length] : '', start, price, style]);
      if (price) {
        await db.q('INSERT INTO ctmarket.credit_entries (brand_id, credits, reason, reference) VALUES ($1,$2,$3,$4)',
          [brand.id, -price, 'Video version', `version:${row.id}`]);
      }
    }
    await audit(db, actor, 'versions.queued', `campaign:${campaignId}`, { count, credits: cost });
    return { queued: count, credits: cost };
  });
}

async function renderNext() {
  const job = await one(
    `UPDATE ctmarket.versions SET status='rendering' WHERE id=(
       SELECT id FROM ctmarket.versions WHERE status='queued' ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`);
  if (!job) return false;
  const file = `version-${job.id}.mp4`;
  try {
    const source = await one('SELECT file FROM ctmarket.videos WHERE id=$1', [job.video_id]);
    await video.render({ source: mediaPath(source.file), target: mediaPath(file), shape: job.shape, hook: job.hook, caption: job.caption, start: Number(job.start_seconds), style: job.style });
    await q("UPDATE ctmarket.versions SET status='ready', file=$2 WHERE id=$1", [job.id, file]);
  } catch (err) {
    console.error(JSON.stringify({ level: 'error', message: `render ${job.id} failed: ${err.message}` }));
    fs.rmSync(mediaPath(file), { force: true });
    await tx(async (db) => {
      await db.q("UPDATE ctmarket.versions SET status='failed', error=$2 WHERE id=$1", [job.id, err.message]);
      const campaign = await db.one('SELECT brand_id FROM ctmarket.campaigns WHERE id=$1', [job.campaign_id]);
      if (job.credits) {
        await db.q('INSERT INTO ctmarket.credit_entries (brand_id, credits, reason, reference) VALUES ($1,$2,$3,$4) ON CONFLICT (reference) DO NOTHING',
          [campaign.brand_id, job.credits, 'Returned: version failed', `version-failed:${job.id}`]);
      }
    });
  }
  return true;
}

const REMIND_AFTER_HOURS = HOLD_HOURS - 24;
/** Tells a creator once, a day before a video they hold goes to someone else. The deadline in the text is what marks it as sent. */
async function remindHolds() {
  await q(
    `WITH due AS (
       SELECT DISTINCT v.assigned_to AS user_id,
              c.title || ': post it before ' || to_char((v.assigned_at + make_interval(hours => $1)) AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon, FMHH12:MI AM') || ' India time, or it goes to another creator.' AS body
       FROM ctmarket.versions v JOIN ctmarket.campaigns c ON c.id=v.campaign_id
       WHERE c.status='active' AND v.status='ready' AND v.assigned_to IS NOT NULL
         AND v.assigned_at > now() - make_interval(hours => $1) AND v.assigned_at <= now() - make_interval(hours => $2)
         AND NOT EXISTS (SELECT 1 FROM ctmarket.posts p WHERE p.version_id=v.id AND p.status<>'rejected'))
     INSERT INTO ctmarket.notifications (user_id, title, body, email_state)
     SELECT user_id, 'One day left to post your video', body, $3 FROM due
     WHERE NOT EXISTS (SELECT 1 FROM ctmarket.notifications n WHERE n.user_id=due.user_id AND n.body=due.body)`,
    [HOLD_HOURS, REMIND_AFTER_HOURS, config.email.on ? 'queued' : 'none']);
}

/** One render at a time, so video work never crowds out the rest of the service. */
function startWorker() {
  let stopped = false;
  let reminded = 0;
  const loop = async () => {
    if (stopped) return;
    if (Date.now() - reminded > 60_000) {
      reminded = Date.now();
      await remindHolds().catch((err) => console.error(`video reminder failed: ${err.message}`));
      await require('./offers').sweep().catch((err) => console.error(`offer sweep failed: ${err.message}`));
    }
    const busy = await renderNext().catch((err) => { console.error(err.message); return false; });
    setTimeout(loop, busy ? 100 : 2000).unref();
  };
  // Anything left half done by a restart is tried again.
  q("UPDATE ctmarket.versions SET status='queued' WHERE status='rendering'").then(loop, (err) => console.error(err.message));
  return () => { stopped = true; };
}

/** Gives a creator one approved version that nobody else holds. */
async function claim(creatorId, campaignId) {
  return tx(async (db) => {
    await db.q('SELECT 1 FROM ctmarket.creators WHERE user_id=$1 FOR UPDATE', [creatorId]);
    const campaign = await db.one(
      `SELECT c.id FROM ctmarket.campaigns c JOIN ctmarket.participations p ON p.campaign_id=c.id
       WHERE c.id=$1 AND c.status='active' AND c.ends_at>now() AND p.creator_id=$2 AND p.status='accepted'`, [campaignId, creatorId]);
    if (!campaign) fail(409, 'CAMPAIGN_STATE', 'This campaign is not giving out videos to you');
    const unposted = "NOT EXISTS (SELECT 1 FROM ctmarket.posts p WHERE p.version_id=v.id AND p.status<>'rejected')";
    const held = await db.one(
      `SELECT count(*)::int AS n FROM ctmarket.versions v WHERE v.assigned_to=$1 AND v.assigned_at > now() - make_interval(hours => $2) AND ${unposted}`,
      [creatorId, HOLD_HOURS]);
    if (held.n >= HOLD_LIMIT) fail(409, 'HOLD_LIMIT', `Post the ${HOLD_LIMIT} videos you already have first`);
    const free = await db.one(
      `SELECT v.id FROM ctmarket.versions v WHERE v.campaign_id=$1 AND v.status='ready' AND v.file IS NOT NULL AND v.review='approved'
         AND (v.assigned_to IS NULL OR v.assigned_at <= now() - make_interval(hours => $2)) AND ${unposted}
       ORDER BY v.id FOR UPDATE SKIP LOCKED LIMIT 1`, [campaignId, HOLD_HOURS]);
    if (!free) fail(409, 'NONE_LEFT', 'No videos are waiting right now');
    await db.q('UPDATE ctmarket.versions SET assigned_to=$2, assigned_at=now() WHERE id=$1', [free.id, creatorId]);
    return { version_id: free.id };
  });
}

module.exports = { MAX_AT_ONCE, queue, renderNext, startWorker, claim, balance, mediaPath, HOLD_HOURS };
