// The daily automatic check, against a real database and a pretend YouTube (no network).
// Needs the same DB_* settings as the service, on a throwaway database with migrations applied.
process.env.YOUTUBE_API_KEY = 'test-key-123';
process.env.YOUTUBE_API_BASE = 'http://youtube.invalid';
const db = require('../models');
const { runOnce } = require('../service/researchJobs');
const { check, done } = require('./lib');

const CHANNEL = `UC${'c'.repeat(22)}`;
let calls = 0;
const fetcher = async (url) => {
  calls += 1;
  const u = new URL(url);
  const body = (data) => ({ ok: true, status: 200, json: async () => data, text: async () => JSON.stringify(data) });
  const path = u.pathname.replace(/^\//, '');
  if (path === 'channels' && u.searchParams.get('part') === 'statistics') return body({ items: [{ id: 'UCs', statistics: { subscriberCount: '1000' } }] });
  if (path === 'channels') return body({ items: [{ id: CHANNEL, snippet: { title: 'Job Channel' }, statistics: { subscriberCount: '10', viewCount: '100', videoCount: '1' }, contentDetails: { relatedPlaylists: { uploads: 'UU' } } }] });
  if (path === 'playlistItems') return body({ items: [{ contentDetails: { videoId: 'j1' } }] });
  if (path === 'videos') return body({ items: [{ id: 'j1', snippet: { title: 'T', channelId: 'UCs', channelTitle: 'C', publishedAt: new Date().toISOString() }, statistics: { viewCount: '20000' }, contentDetails: { duration: 'PT10M' } }] });
  if (path === 'search') return body({ items: [{ id: { videoId: 'j1' } }] });
  throw new Error(`unexpected ${path}`);
};

(async () => {
  await db.sequelize.query('TRUNCATE brand.media_research_quota, brand.media_research_snapshots, brand.media_research_scans, brand.media_research_niches, brand.media_research_channels RESTART IDENTITY CASCADE');
  await db.MediaResearchChannel.create({ youtube_id: CHANNEL, title: 'Job Channel', niche: 'other', added_by: 'test' });
  await db.MediaResearchNiche.create({ phrase: 'job phrase', added_by: 'test' });
  const now = Date.now();

  // With a small allowance the reserve is kept: the channel is checked, the phrase scan (which needs a search) is not.
  process.env.RESEARCH_DAILY_QUOTA = '600';
  process.env.RESEARCH_DAILY_SEARCHES = '5'; // all of them are held back for work done by hand
  const small = await runOnce({ now, fetcher });
  check('channel checked first', small.checked === 1);
  check('the reserve is kept, so no scan', small.scanned === 0);

  process.env.RESEARCH_DAILY_QUOTA = '8000';
  process.env.RESEARCH_DAILY_SEARCHES = '100';
  const full = await runOnce({ now, fetcher });
  check('fresh channel is not checked again', full.checked === 0);
  check('the phrase is scanned', full.scanned === 1);

  const before = calls;
  const again = await runOnce({ now: now + 3_600_000, fetcher });
  check('nothing is repeated within the day', again.checked === 0 && again.scanned === 0 && calls === before);

  const later = await runOnce({ now: now + 21 * 3_600_000, fetcher });
  check('a channel is checked again after 20 hours', later.checked === 1 && later.scanned === 0);
  check('a phrase is scanned again only after 6 days', (await runOnce({ now: now + 7 * 86_400_000, fetcher })).scanned === 1);

  // Saved results are deleted after 30 days, and newer ones stay.
  const { purgeOld } = require('../controller/mediaResearchController');
  const row = (days) => ({ kind: 'keyword', q: 'k' + days, language: 'en', region: 'US', explored_at: new Date(now - days * 86_400_000), score: 1, result: {}, created_by: 'test' });
  await db.MediaResearchExplore.bulkCreate([row(31), row(5)]);
  await purgeOld(now);
  const left = (await db.MediaResearchExplore.findAll({ attributes: ['q'], raw: true })).map((r) => r.q);
  check('a result older than 30 days is deleted and a newer one is kept', left.includes('k5') && !left.includes('k31'));

  delete process.env.YOUTUBE_API_KEY;
  check('without a key nothing runs', (await runOnce({ now, fetcher })).skipped === 'no API key');
  await db.sequelize.close();
  done();
})();
