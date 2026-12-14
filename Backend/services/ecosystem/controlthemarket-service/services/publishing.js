'use strict';
// Staff press one button; every creator who gave permission gets one approved video posted to
// each of their connected accounts. Uploads run in the background and every result is kept.
const config = require('../config');
const { q, one, tx, fail, found, audit, notify } = require('../lib/core');
const social = require('./social');
const { HOLD_HOURS } = require('./versions');

// TikTok requires the creator to choose and confirm each post themselves.
const AUTOMATIC = ['youtube', 'instagram', 'facebook'];

const ELIGIBLE = `
  SELECT k.user_id AS creator_id, k.handle, n.platform
  FROM ctmarket.participations p
  JOIN ctmarket.creators k ON k.user_id=p.creator_id AND k.status='active'
  JOIN ctmarket.connections n ON n.creator_id=k.user_id AND n.platform = ANY($2)
  WHERE p.campaign_id=$1 AND p.status='accepted' AND p.auto_post_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM ctmarket.posts x WHERE x.campaign_id=$1 AND x.creator_id=k.user_id AND x.platform=n.platform AND x.status<>'rejected')
    AND NOT EXISTS (SELECT 1 FROM ctmarket.publish_jobs j WHERE j.campaign_id=$1 AND j.creator_id=k.user_id AND j.platform=n.platform AND j.status IN ('queued','posting'))
  ORDER BY p.id, n.platform`;
const FREE = `
  SELECT v.id FROM ctmarket.versions v WHERE v.campaign_id=$1 AND v.status='ready' AND v.review='approved'
    AND (v.assigned_to IS NULL OR v.assigned_at <= now() - make_interval(hours => $2))
    AND NOT EXISTS (SELECT 1 FROM ctmarket.posts p WHERE p.version_id=v.id AND p.status<>'rejected')
    AND NOT EXISTS (SELECT 1 FROM ctmarket.publish_jobs j WHERE j.version_id=v.id AND j.status IN ('queued','posting'))
  ORDER BY v.id`;

const usable = (campaign) => campaign.platforms.filter((p) => AUTOMATIC.includes(p) && social.PROVIDERS[p].enabled());

async function overview(campaignId) {
  const campaign = found(await one('SELECT * FROM ctmarket.campaigns WHERE id=$1', [campaignId]), 'Campaign');
  const [eligible, free, jobs, failures] = await Promise.all([
    q(ELIGIBLE, [campaignId, usable(campaign)]),
    q(FREE, [campaignId, HOLD_HOURS]),
    q('SELECT status, count(*)::int AS n FROM ctmarket.publish_jobs WHERE campaign_id=$1 GROUP BY status', [campaignId]),
    q(`SELECT j.id, j.platform, j.error, k.handle FROM ctmarket.publish_jobs j JOIN ctmarket.creators k ON k.user_id=j.creator_id
       WHERE j.campaign_id=$1 AND j.status='failed' ORDER BY j.id DESC LIMIT 50`, [campaignId]),
  ]);
  return {
    status: campaign.status,
    platforms: usable(campaign),
    waiting_accounts: eligible.length,
    ready_videos: free.length,
    jobs: Object.fromEntries(jobs.map((j) => [j.status, j.n])),
    failures,
  };
}

async function enqueue(actor, campaignId) {
  return tx(async (db) => {
    const campaign = found(await db.one('SELECT * FROM ctmarket.campaigns WHERE id=$1 FOR UPDATE', [campaignId]), 'Campaign');
    if (campaign.status !== 'active' || new Date() < campaign.starts_at || new Date() > campaign.ends_at) fail(409, 'CAMPAIGN_STATE', 'The campaign is not running');
    const platforms = usable(campaign);
    if (!platforms.length) fail(409, 'PLATFORM_OFF', 'None of this campaign’s platforms is open for automatic posting');
    const accounts = await db.q(ELIGIBLE, [campaignId, platforms]);
    if (!accounts.length) fail(409, 'NOBODY', 'No creator who gave permission is waiting for a video');
    const videos = await db.q(`${FREE} FOR UPDATE SKIP LOCKED`, [campaignId, HOLD_HOURS]);
    if (!videos.length) fail(409, 'NONE_LEFT', 'No approved videos are free. Make and approve more versions.');
    const count = Math.min(accounts.length, videos.length);
    for (let i = 0; i < count; i += 1) {
      const { creator_id: creatorId, platform } = accounts[i];
      await db.q('UPDATE ctmarket.versions SET assigned_to=$2, assigned_at=now() WHERE id=$1', [videos[i].id, creatorId]);
      await db.q('INSERT INTO ctmarket.publish_jobs (campaign_id, creator_id, platform, version_id, requested_by) VALUES ($1,$2,$3,$4,$5)',
        [campaignId, creatorId, platform, videos[i].id, actor]);
    }
    await audit(db, actor, 'publish.queued', `campaign:${campaignId}`, { count });
    return { queued: count, without_video: accounts.length - count };
  });
}

const release = (versionId) => q(
  "UPDATE ctmarket.versions SET assigned_to=NULL, assigned_at=NULL WHERE id=$1 AND NOT EXISTS (SELECT 1 FROM ctmarket.posts p WHERE p.version_id=$1 AND p.status<>'rejected')",
  [versionId]);
const finishJob = (id, status, error) => q('UPDATE ctmarket.publish_jobs SET status=$2, error=$3, finished_at=now() WHERE id=$1', [id, status, error]);

async function runNext() {
  const job = await one(
    `UPDATE ctmarket.publish_jobs SET status='posting' WHERE id=(
       SELECT id FROM ctmarket.publish_jobs WHERE status='queued' ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`);
  if (!job) return false;
  try {
    // Permission is checked again at the moment of posting.
    const allowed = await one(
      `SELECT 1 FROM ctmarket.participations p JOIN ctmarket.creators k ON k.user_id=p.creator_id
       WHERE p.campaign_id=$1 AND p.creator_id=$2 AND p.status='accepted' AND p.auto_post_at IS NOT NULL AND k.status='active'`,
      [job.campaign_id, job.creator_id]);
    if (!allowed) fail(409, 'NO_PERMISSION', 'The creator no longer allows automatic posting');
    const recent = await one(
      `SELECT count(*)::int AS n FROM ctmarket.posts WHERE creator_id=$1 AND platform=$2 AND posted_by_platform AND published_at > now() - interval '24 hours'`,
      [job.creator_id, job.platform]);
    if (recent.n >= config.dailyPostsPerAccount) fail(409, 'DAILY_LIMIT', `This account already has ${recent.n} posts in the last 24 hours`);
    const done = await social.publish(job.creator_id, job.version_id, job.platform);
    await finishJob(job.id, 'done', null);
    await notify({ q }, job.creator_id, 'A campaign video was posted for you', done.url);
  } catch (err) {
    console.error(JSON.stringify({ level: 'warn', message: `publish job ${job.id} failed: ${err.message}` }));
    await finishJob(job.id, 'failed', err.message.slice(0, 500));
    await release(job.version_id);
  }
  return true;
}

/** Stops what has not started for one creator, when they withdraw permission. */
async function withdraw(creatorId, campaignId) {
  const rows = await q(
    `UPDATE ctmarket.publish_jobs SET status='failed', error='The creator turned automatic posting off', finished_at=now()
     WHERE creator_id=$1 AND campaign_id=$2 AND status='queued' RETURNING version_id`, [creatorId, campaignId]);
  for (const row of rows) await release(row.version_id);
}

function startWorker() {
  let stopped = false;
  const loop = async () => {
    if (stopped) return;
    const busy = await runNext().catch((err) => { console.error(err.message); return false; });
    setTimeout(loop, busy ? 100 : 2000).unref();
  };
  // A half finished upload may or may not be on the platform, so it is not repeated by itself.
  q("UPDATE ctmarket.publish_jobs SET status='failed', error='Interrupted by a restart. Check the account before publishing again.', finished_at=now() WHERE status='posting'")
    .then(() => { for (let i = 0; i < config.publishConcurrency; i += 1) loop(); }, (err) => console.error(err.message));
  return () => { stopped = true; };
}

module.exports = { AUTOMATIC, overview, enqueue, runNext, withdraw, startWorker };
