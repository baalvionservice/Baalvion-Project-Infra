'use strict';
// Creators' connected accounts: connect, post one video, read view counts. Each platform stays
// off until its keys are set.
const crypto = require('crypto');
const config = require('../config');
const { q, one, tx, fail, found, audit, encrypt, decrypt } = require('../lib/core');
const { postId } = require('../lib/platforms');
const PROVIDERS = require('./providers');
const { mediaPath } = require('./versions');
const flags = require('./flags');

const NAMES = Object.keys(PROVIDERS);
const redirectUri = (platform) => `${config.siteUrl}/api/public/social/${platform}/callback`;
const provider = (platform) => {
  if (!Object.hasOwn(PROVIDERS, platform)) fail(404, 'NOT_FOUND', 'No such platform');
  const p = PROVIDERS[platform];
  if (!p.enabled()) fail(503, 'PLATFORM_OFF', `${p.label} posting is not open yet`);
  return p;
};
const anyEnabled = () => NAMES.some((n) => PROVIDERS[n].enabled());

async function status(creatorId) {
  const mine = await q('SELECT platform, title, tokens_encrypted FROM ctmarket.connections WHERE creator_id=$1', [creatorId]);
  return Object.fromEntries(NAMES.map((n) => {
    const link = mine.find((m) => m.platform === n);
    const entry = { available: PROVIDERS[n].enabled(), account: link?.title ?? null };
    // Names and ids only: the tokens never leave the server.
    if (n === 'facebook' && link) {
      const tokens = decrypt(link.tokens_encrypted);
      entry.pages = (tokens.pages ?? []).map((p) => ({ id: p.id, name: p.name }));
      entry.page_id = tokens.page_id;
    }
    return [n, entry];
  }));
}

/** Which of their Facebook Pages a creator's posts go to. */
async function choosePage(creatorId, pageId) {
  const link = found(await one("SELECT id, tokens_encrypted FROM ctmarket.connections WHERE creator_id=$1 AND platform='facebook'", [creatorId]), 'Facebook account');
  const tokens = decrypt(link.tokens_encrypted);
  const page = found((tokens.pages ?? []).find((p) => p.id === pageId), 'Page');
  if (await one("SELECT 1 FROM ctmarket.connections WHERE platform='facebook' AND external_id=$1 AND creator_id<>$2", [page.id, creatorId])) {
    fail(409, 'ACCOUNT_TAKEN', 'That Page is connected to another creator');
  }
  await tx(async (db) => {
    await db.q('UPDATE ctmarket.connections SET external_id=$2, title=$3, tokens_encrypted=$4 WHERE id=$1',
      [link.id, page.id, page.name, encrypt({ ...tokens, page_id: page.id, page_token: page.access_token })]);
    await db.q("INSERT INTO ctmarket.social_accounts (creator_id, platform, url, check_code, status) VALUES ($1,'facebook',$2,'OAUTH','verified') ON CONFLICT DO NOTHING",
      [creatorId, `https://www.facebook.com/${page.id}`]);
    await audit(db, creatorId, 'facebook.page_chosen', `account:${page.id}`);
  });
}

async function start(userId, platform) {
  const p = provider(platform);
  const state = crypto.randomBytes(24).toString('hex');
  await q('DELETE FROM ctmarket.oauth_states WHERE expires_at < now() OR (user_id=$1 AND platform=$2)', [userId, platform]);
  await q("INSERT INTO ctmarket.oauth_states (state, user_id, platform, expires_at) VALUES ($1,$2,$3, now() + interval '10 minutes')", [state, userId, platform]);
  return { url: p.authUrl(state, redirectUri(platform)), state };
}

async function finish(platform, state, code) {
  const p = provider(platform);
  const row = await one('DELETE FROM ctmarket.oauth_states WHERE state=$1 AND platform=$2 AND expires_at > now() RETURNING user_id', [state, platform]);
  if (!row) fail(400, 'STATE', 'This connection link has expired. Start again.');
  const account = await p.connect(code, redirectUri(platform));
  const taken = await one('SELECT 1 FROM ctmarket.connections WHERE platform=$1 AND external_id=$2 AND creator_id<>$3', [platform, account.externalId, row.user_id]);
  if (taken) fail(409, 'ACCOUNT_TAKEN', 'That account is connected to another creator');
  await tx(async (db) => {
    await db.q(
      `INSERT INTO ctmarket.connections (creator_id, platform, external_id, title, tokens_encrypted) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (creator_id, platform) DO UPDATE SET external_id=$3, title=$4, tokens_encrypted=$5`,
      [row.user_id, platform, account.externalId, account.title, encrypt(account.tokens)]);
    // Signing in to the account proves ownership, so it needs no code in the bio.
    await db.q(
      `INSERT INTO ctmarket.social_accounts (creator_id, platform, url, check_code, status) VALUES ($1,$2,$3,'OAUTH','verified')
       ON CONFLICT DO NOTHING`, [row.user_id, platform, account.url]);
    await audit(db, row.user_id, `${platform}.connected`, `account:${account.externalId}`);
  });
}

/** A working session for one creator's account. */
async function session(creatorId, platform) {
  const p = provider(platform);
  const link = await one('SELECT id, tokens_encrypted FROM ctmarket.connections WHERE creator_id=$1 AND platform=$2', [creatorId, platform]);
  if (!link) fail(409, 'NOT_CONNECTED', `Connect your ${p.label} account first`);
  const opened = await p.open(decrypt(link.tokens_encrypted));
  if (opened.renewed) await q('UPDATE ctmarket.connections SET tokens_encrypted=$2 WHERE id=$1', [link.id, encrypt(opened.renewed)]);
  return opened;
}

async function disconnect(creatorId, platform) {
  if (!Object.hasOwn(PROVIDERS, platform)) fail(404, 'NOT_FOUND', 'No such platform');
  const link = await one('DELETE FROM ctmarket.connections WHERE creator_id=$1 AND platform=$2 RETURNING tokens_encrypted, external_id', [creatorId, platform]);
  if (!link) return;
  // Facebook, and Instagram reached through it, share one permission grant: withdrawn with the last of the two.
  const tokens = decrypt(link.tokens_encrypted);
  const twin = { facebook: 'instagram', instagram: 'facebook' }[platform];
  const other = twin && !tokens.direct && await one('SELECT tokens_encrypted FROM ctmarket.connections WHERE creator_id=$1 AND platform=$2', [creatorId, twin]);
  if (!other || decrypt(other.tokens_encrypted).direct) {
    await PROVIDERS[platform].revoke(tokens).catch((err) => console.error(`${platform} revoke failed: ${err.message}`));
  }
  await audit({ q }, creatorId, `${platform}.disconnected`, `account:${link.external_id}`);
}

/** Renews sign-ins that would otherwise run out while a creator is away. Each platform renews only when due. */
async function keepConnected() {
  const links = await q("SELECT creator_id FROM ctmarket.connections WHERE platform='instagram'");
  for (const { creator_id: creatorId } of links) {
    await session(creatorId, 'instagram').catch((err) => console.error(`instagram renewal failed for ${creatorId}: ${err.message}`));
  }
}

/** Uploads a version the creator holds to their own account and records it as their post. */
async function publish(creatorId, versionId, platform, { title, privacy } = {}) {
  const p = provider(platform);
  const version = found(await one(
    `SELECT v.*, c.disclosure_tag, c.status AS campaign_status, c.platforms, c.starts_at, c.ends_at, s.ai_content
     FROM ctmarket.versions v JOIN ctmarket.campaigns c ON c.id=v.campaign_id JOIN ctmarket.videos s ON s.id=v.video_id
     WHERE v.id=$1 AND v.assigned_to=$2 AND v.status='ready' AND v.review='approved'`, [versionId, creatorId]), 'Video');
  if (version.campaign_status !== 'active' || new Date() < version.starts_at || new Date() > version.ends_at) fail(409, 'CAMPAIGN_STATE', 'The campaign is not running');
  if (!version.platforms.includes(platform)) fail(400, 'PLATFORM', `This campaign does not run on ${p.label}`);
  // Reserve the post first, so a double click cannot upload the same video twice.
  const reserved = await one(
    `INSERT INTO ctmarket.posts (campaign_id, creator_id, platform, url, external_id, published_at, version_id, posted_by_platform, status)
     VALUES ($1,$2,$3,'https://', $4, now(), $5, true, 'submitted')
     ON CONFLICT DO NOTHING RETURNING id`, [version.campaign_id, creatorId, platform, `uploading-${version.id}`, version.id]);
  if (!reserved) fail(409, 'DUPLICATE', 'This video was already posted or is uploading');
  try {
    const done = await p.publish(await session(creatorId, platform), {
      file: mediaPath(version.file),
      title: title || version.hook,
      description: `${version.caption || version.hook}\n\n${version.disclosure_tag}`.trim(),
      aiContent: version.ai_content,
      privacy,
    });
    // The id in the public link is what stops the same post being submitted again by hand.
    // The video was already approved, so the post needs no second content review.
    await q("UPDATE ctmarket.posts SET url=$2, external_id=$3, api_id=$4, status='approved' WHERE id=$1",
      [reserved.id, done.url, postId(platform, done.url) || done.apiId, done.apiId]);
    await audit({ q }, creatorId, `${platform}.published`, `post:${reserved.id}`, { id: done.apiId });
    return { post_id: reserved.id, url: done.url };
  } catch (err) {
    await q('DELETE FROM ctmarket.posts WHERE id=$1', [reserved.id]);
    throw err;
  }
}

/** Records one count read from a platform. Staff still confirm it before it earns. */
const record = (rowId, { views, likes, comments }, platform) => tx(async (db) => {
  await db.q('SELECT 1 FROM ctmarket.posts WHERE id=$1 FOR UPDATE', [rowId]);
  const last = await db.one("SELECT views FROM ctmarket.snapshots WHERE post_id=$1 AND status<>'rejected' ORDER BY taken_at DESC LIMIT 1", [rowId]);
  if (last?.views === views) return false;
  await db.q("UPDATE ctmarket.snapshots SET status='rejected', review_note='replaced by a newer report' WHERE post_id=$1 AND status='pending'", [rowId]);
  const whole = (n) => (Number.isSafeInteger(n) ? n : null);
  await db.q("INSERT INTO ctmarket.snapshots (post_id, views, likes, comments, source, recorded_by) VALUES ($1,$2,$3,$4,'platform_api',$5)",
    [rowId, views, whole(likes), whole(comments), platform]);
  await flags.check(db, rowId);
  return true;
});

/** Reads view counts for posts on connected accounts. */
async function syncViews() {
  if (!anyEnabled()) fail(503, 'PLATFORM_OFF', 'No platform is connected yet');
  // A YouTube link holds the id the API wants; the others only work for posts made from here.
  const posts = await q(
    `SELECT p.id, p.creator_id, p.platform, coalesce(p.api_id, CASE WHEN p.platform='youtube' THEN p.external_id END) AS api_id
     FROM ctmarket.posts p JOIN ctmarket.campaigns c ON c.id=p.campaign_id
     JOIN ctmarket.connections n ON n.creator_id=p.creator_id AND n.platform=p.platform
     WHERE p.status='approved' AND c.status IN ('active','paused','capped','completed') AND now() <= c.ends_at + interval '48 hours'`);
  let recorded = 0;
  const failed = [];
  const accounts = new Map();
  for (const post of posts) {
    if (!post.api_id || !PROVIDERS[post.platform].enabled()) continue;
    const key = `${post.creator_id}\n${post.platform}`;
    accounts.set(key, [...(accounts.get(key) ?? []), post]);
  }
  for (const [key, mine] of accounts) {
    const [creatorId, platform] = key.split('\n');
    try {
      const counts = await PROVIDERS[platform].views(await session(creatorId, platform), mine);
      for (const [rowId, count] of counts) {
        if (count.url) await q('UPDATE ctmarket.posts SET url=$2, external_id=$3, api_id=$3 WHERE id=$1', [rowId, count.url, count.apiId]);
        if (Number.isSafeInteger(count.views) && await record(rowId, count, platform)) recorded += 1;
      }
    } catch (err) {
      failed.push({ creator_id: creatorId, platform, reason: err.message });
    }
  }
  return { posts: posts.length, recorded, failed };
}

module.exports = { NAMES, PROVIDERS, anyEnabled, choosePage, status, start, finish, session, disconnect, keepConnected, publish, syncViews };
