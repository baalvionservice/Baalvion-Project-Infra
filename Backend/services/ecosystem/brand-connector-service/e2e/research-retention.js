// Retention of stored YouTube data. Start the service with TRUST_PROXY_HOPS=2 on a fresh database with migrations 001-030.
const { token, call, expect, check, done } = require('./lib');

(async () => {
  const db = require('../models');
  const { run } = require('../service/researchRetention');
  const Q = (sql, repl) => db.sequelize.query(sql, { replacements: repl, type: db.sequelize.QueryTypes.SELECT });
  const count = async (t, where = 'true') => (await Q(`SELECT count(*)::int AS n FROM brand.${t} WHERE ${where}`))[0].n;
  const NOW = Date.now(); const D = 86400000;
  const at = (d) => new Date(NOW - d * D);
  const dayStr = (d) => at(d).toISOString().slice(0, 10);
  const noRevoke = async () => {};

  // --- seed ---
  const tracked = await db.MediaResearchChannel.create({ youtube_id: 'UCtracked1', title: 'Tracked', handle: '@t', country: 'IN', added_by: 'x' });
  const loose = await db.MediaResearchChannel.create({ youtube_id: 'UCloose1', title: 'Loose', added_by: 'x' });
  const fresh = await db.MediaResearchChannel.create({ youtube_id: 'UCfresh1', title: 'Fresh', added_by: 'x' });
  await db.MediaResearchUserTrack.create({ user_id: 'kim', channel_id: tracked.id });
  await db.sequelize.query('UPDATE brand.media_research_channels SET updated_at = :o WHERE id IN (:ids)', { replacements: { o: at(40).toISOString(), ids: [tracked.id, loose.id] } });
  const vid = [{ id: 'v1', title: 'A title', published: at(5).toISOString(), seconds: 60, views: 10, likes: 0, comments: 0, tags: ['x tag'] }];
  for (const d of [1, 10, 40, 400]) await db.MediaResearchSnapshot.create({ channel_id: fresh.id, taken_at: at(d), subs: 100, views: 1000, videos: 5, recent: vid });
  const niche = await db.MediaResearchNiche.create({ phrase: 'n1', language: 'en', region: 'US', added_by: 'x' });
  await db.MediaResearchScan.create({ niche_id: niche.id, scanned_at: at(40), results: 5, median_views: 1, small_wins: 1, top: [{ title: 'T' }] });
  await db.MediaResearchScan.create({ niche_id: niche.id, scanned_at: at(2), results: 5, median_views: 1, small_wins: 1, top: [{ title: 'T' }] });
  const sv = await db.MediaResearchSaved.create({ user_id: 'kim', q: 'kw', region: 'IN', language: 'en' });
  await db.MediaResearchSavedCheck.bulkCreate([{ saved_id: sv.id, checked_at: at(3), score: 50, small_wins: 1, median_views: 1 }, { saved_id: sv.id, checked_at: at(45), score: 40, small_wins: 1, median_views: 1 }]);
  const rt = await db.MediaResearchRankTrack.create({ user_id: 'kim', q: 'kw', region: 'IN', language: 'en', kind: 'video', target_id: 'vidOLD00000', target_label: 'Old title' });
  const rt2 = await db.MediaResearchRankTrack.create({ user_id: 'kim', q: 'kw2', region: 'IN', language: 'en', kind: 'video', target_id: 'vidNEW00000', target_label: 'New title' });
  await db.sequelize.query('UPDATE brand.media_research_rank_tracks SET updated_at = :o WHERE id = :id', { replacements: { o: at(40).toISOString(), id: rt.id } });
  await db.MediaResearchRankCheck.bulkCreate([{ track_id: rt.id, day: dayStr(2), rank: 3, checked_at: at(2) }, { track_id: rt.id, day: dayStr(50), rank: 9, checked_at: at(50) }]);
  const mkConn = (yt, synced) => db.MediaResearchConnection.create({ user_id: 'kim', youtube_channel_id: yt, title: yt, token_enc: 'x', last_synced_at: synced });
  const ok = await mkConn('UCconnOK', at(1));
  const dead = await mkConn('UCconnDEAD', at(40));
  const row = (cid, d) => ({ connection_id: cid, day: dayStr(d), views: 1, watch_minutes: 1, subs_gained: 0, subs_lost: 0 });
  await db.MediaResearchConnectionDay.bulkCreate([row(ok.id, 2), row(ok.id, 60), row(dead.id, 41)]);

  // --- dry run changes nothing ---
  const before = { snaps: await count('media_research_snapshots'), conns: await count('media_research_connections') };
  const dry = await run({ now: NOW, env: { RESEARCH_RETENTION_DRY_RUN: 'true' } });
  check('dry run reports counts', dry.dry_run === true && dry.snapshots_deleted === 2 && dry.connections_deleted === 1);
  check('dry run deleted nothing', (await count('media_research_snapshots')) === before.snaps && (await count('media_research_connections')) === before.conns);

  // --- the real pass, default 30-day policy ---
  const revoked = [];
  const c = await run({ now: NOW, env: {}, revoke: async (r) => { revoked.push(r.id); } });
  check('snapshots older than 30 days are deleted (400 and 40 days)', (await count('media_research_snapshots', `channel_id = ${fresh.id}`)) === 2 && c.snapshots_deleted === 2);
  check('titles and tags stay only on snapshots inside the window', (await count('media_research_snapshots', `channel_id = ${fresh.id} AND recent <> '[]'::jsonb`)) === 2);
  check('old scans deleted, recent scan keeps its list', (await count('media_research_scans')) === 1 && (await count('media_research_scans', "top <> '[]'::jsonb")) === 1);
  check('keyword checks older than the window are deleted, recent kept', (await count('media_research_saved_checks')) === 1);
  check('rank checks older than the window are deleted', (await count('media_research_rank_checks')) === 1);
  check('analytics days older than the window are deleted', (await count('media_research_connection_days', `connection_id = ${ok.id}`)) === 1);
  check('a connection that has not synced for 30 days is revoked and deleted with its numbers', c.connections_deleted === 1 && revoked.join() === String(dead.id) && (await count('media_research_connections', `id = ${dead.id}`)) === 0 && (await count('media_research_connection_days', `connection_id = ${dead.id}`)) === 0);
  check('a healthy connection is kept', (await count('media_research_connections', `id = ${ok.id}`)) === 1);
  check('stale untracked channel is deleted', (await count('media_research_channels', `id = ${loose.id}`)) === 0);
  const tr = (await Q('SELECT title, handle, country FROM brand.media_research_channels WHERE id = :id', { id: tracked.id }))[0];
  check('stale tracked channel is kept but its YouTube text is masked', tr.title === 'UCtracked1' && tr.handle === null && tr.country === null);
  check('fresh channel untouched', (await count('media_research_channels', `id = ${fresh.id} AND title = 'Fresh'`)) === 1);
  const lbl = await Q('SELECT id, target_label FROM brand.media_research_rank_tracks ORDER BY id');
  check('stale rank label masked, fresh label kept', lbl.find((r) => r.id === rt.id).target_label === 'vidOLD00000' && lbl.find((r) => r.id === rt2.id).target_label === 'New title');
  const again = await run({ now: NOW, env: {}, revoke: noRevoke });
  check('second pass changes nothing (idempotent)', Object.entries(again).filter(([k]) => /deleted|stripped|masked/.test(k)).every(([, v]) => v === 0));

  // --- approved long statistics window: statistics kept up to 36 months, text still 30 days ---
  await db.MediaResearchSnapshot.create({ channel_id: fresh.id, taken_at: at(100), subs: 9, views: 9, videos: 1, recent: vid });
  await db.MediaResearchSavedCheck.create({ saved_id: sv.id, checked_at: at(100), score: 33, small_wins: 0, median_views: 1 });
  const ap = await run({ now: NOW, env: { RESEARCH_DERIVED_METRICS_APPROVED: 'true' }, revoke: noRevoke });
  check('approved: statistics older than 30 days are kept', (await count('media_research_saved_checks')) === 2 && ap.stats_days === 1095);
  check('approved: titles and tags of old snapshots are still stripped', (await count('media_research_snapshots', "taken_at < now() - interval '30 days' AND recent <> '[]'::jsonb")) === 0);
  check('approved: a snapshot older than 36 months still goes', (await run({ now: NOW + 1200 * D, env: { RESEARCH_DERIVED_METRICS_APPROVED: 'true' }, revoke: noRevoke })).snapshots_deleted >= 1);

  // --- the API tells the pages how long data is kept ---
  const kim = token('kim');
  const t = expect('tracking', await call(kim, 'GET', '/media/me/research/tracking'), 200);
  check('tracking reports retention_days', typeof t.retention_days === 'number' && t.retention_days >= 1);
  const d = expect('dashboard', await call(kim, 'GET', '/media/me/research/dashboard'), 200);
  check('dashboard reports retention_days', typeof d.retention_days === 'number');
  done();
  process.exit();
})();
