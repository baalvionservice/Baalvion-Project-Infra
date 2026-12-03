// The waiting list: a new account applies with its social profiles, staff approve it, and nothing works before that.
// Runs against a STAND-IN YouTube. Start the service with: RESEARCH_WAITLIST=true YOUTUBE_API_KEY=test-key-123 YOUTUBE_API_BASE=http://127.0.0.1:3294
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const channel = (id, subs, hidden) => ({ items: [{ id, snippet: { title: 'Real Channel', customUrl: '@real' }, statistics: hidden ? { hiddenSubscriberCount: true } : { subscriberCount: String(subs) } }] });
const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (code, d) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
  const handle = url.searchParams.get('forHandle');
  if (handle === '@real') return send(200, channel(`UC${'r'.repeat(22)}`, 12345));
  if (handle === '@shy') return send(200, channel(`UC${'s'.repeat(22)}`, 0, true));
  if (handle === '@broken') return send(500, {});
  return send(200, { items: [] });
});

(async () => {
  await new Promise((ok) => fake.listen(3294, '127.0.0.1', ok));
  const db = require('../models');
  const base = '/media/me/research'; const staff = '/media/staff/research';
  const nia = token('nia'); const raj = token('raj'); const new1 = token('unproved', ['member'], { email_verified: false }); const boss = token('boss', ['super_admin']);
  const profile = (platform, url, followers, extra = {}) => ({ platform, url, followers, ...extra });
  const form = (socials, extra = {}) => ({ name: 'Nia Creator', country: 'in', niche: 'Travel', about: 'I film trains.', socials, consent: true, ...extra });

  const first = expect('a new account sees the waiting list', await call(nia, 'GET', `${base}/access`), 200);
  check('it has not applied yet', first.state === 'none' && first.application === null && first.platforms.includes('instagram'));
  for (const path of ['plan', 'dashboard', 'saved', 'profile', 'workspaces']) {
    const r = await call(nia, 'GET', `${base}/${path}`);
    expect(`${path} is closed before approval`, r, 403);
    check(`${path} says why`, r.error?.code === 'WAITLIST');
  }
  expect('changes are closed too', await call(nia, 'POST', `${base}/saved`, { q: 'trains', region: 'IN', language: 'en' }), 403);
  check('no trial starts while waiting', (await db.MediaResearchTrialClaim.count({ where: { user_id: 'nia' } })) === 0);
  expect('they can still take their data', await call(nia, 'GET', `${base}/export`), 200);
  expect('and see their connected channels', await call(nia, 'GET', `${base}/channels`), 200);
  expect('signed out', await call(null, 'GET', `${base}/access`), 401);

  const good = [profile('youtube', 'https://www.youtube.com/@real', 999999), profile('instagram', 'https://www.instagram.com/nia', 5000, { avg_views: 800 })];
  expect('an unproved address cannot apply', await call(new1, 'POST', `${base}/access`, form(good)), 403);
  expect('no consent', await call(nia, 'POST', `${base}/access`, form(good, { consent: false })), 400);
  expect('no profiles', await call(nia, 'POST', `${base}/access`, form([])), 400);
  expect('a link on the wrong platform', await call(nia, 'POST', `${base}/access`, form([profile('instagram', 'https://evil.example/nia', 10)])), 400);
  expect('a look-alike domain', await call(nia, 'POST', `${base}/access`, form([profile('instagram', 'https://notinstagram.com/nia', 10)])), 400);
  expect('a script address', await call(nia, 'POST', `${base}/access`, form([profile('other', 'javascript:alert(1)', 10)])), 400);
  expect('a negative figure', await call(nia, 'POST', `${base}/access`, form([profile('instagram', 'https://instagram.com/nia', -1)])), 400);
  expect('the same profile twice', await call(nia, 'POST', `${base}/access`, form([good[1], good[1]])), 400);
  expect('a channel YouTube does not have', await call(nia, 'POST', `${base}/access`, form([profile('youtube', 'https://youtube.com/@nobody', 5)])), 400);
  expect('the same profile with trailing slashes', await call(nia, 'POST', `${base}/access`, form([good[1], { ...good[1], url: `${good[1].url}///` }])), 400);
  expect('they cannot approve themselves', await call(nia, 'POST', `${base}/access`, { ...form(good), status: 'approved' }), 400);

  const sent = expect('apply', await call(nia, 'POST', `${base}/access`, form(good)), 201);
  const yt = sent.application.socials.find((s) => s.platform === 'youtube'); const ig = sent.application.socials.find((s) => s.platform === 'instagram');
  check('YouTube\'s figure replaces the typed one', yt.followers === 12345 && yt.source === 'youtube' && yt.title === 'Real Channel' && yt.owner_proved === false);
  check('other platforms are marked as the person\'s own figure', ig.followers === 5000 && ig.source === 'self_reported');
  check('the total is the sum, and they are waiting', sent.application.total_followers === 17345 && sent.state === 'waiting');
  check('staff-only fields are not shown to them', !('staff_note' in sent.application) && !('user_id' in sent.application));
  expect('still closed while waiting', await call(nia, 'GET', `${base}/dashboard`), 403);

  const odd = expect('another applies', await call(raj, 'POST', `${base}/access`, form([profile('youtube', 'https://youtube.com/@shy', 40), profile('youtube', 'https://youtube.com/@broken', 70)], { name: 'Raj' })), 201);
  check('a hidden or unreachable YouTube count stays the person\'s own', odd.application.socials.every((s) => s.source === 'self_reported') && odd.application.total_followers === 110);

  expect('members cannot read applications', await call(nia, 'GET', `${staff}/access`), 403);
  expect('members cannot approve', await call(nia, 'POST', `${staff}/access/1/decide`, { decision: 'approve' }), 403);
  expect('members cannot switch the list off', await call(nia, 'POST', `${staff}/access-gate`, { on: false, note: 'let me in' }), 403);
  const queue = expect('staff see the queue', await call(boss, 'GET', `${staff}/access?status=waiting`), 200);
  check('with name, figures and sources', queue.length === 2 && queue.some((q) => q.name === 'Nia Creator' && q.total_followers === 17345));
  const nid = queue.find((q) => q.user_id === 'nia').id; const rid = queue.find((q) => q.user_id === 'raj').id;
  await db.MediaResearchConnection.create({ user_id: 'nia', youtube_channel_id: `UC${'r'.repeat(22)}`, title: 'Real Channel', token_enc: 'x', scopes: '', monetary: false });
  const proved = (await call(boss, 'GET', `${staff}/access?q=Nia`)).data[0];
  check('signing in to the channel with Google marks it as proved', proved.socials.find((s) => s.platform === 'youtube').owner_proved === true && !JSON.stringify(proved).includes('token'));

  expect('declining needs a reason', await call(boss, 'POST', `${staff}/access/${rid}/decide`, { decision: 'decline' }), 400);
  expect('decline', await call(boss, 'POST', `${staff}/access/${rid}/decide`, { decision: 'decline', note: 'Please add a working channel link.' }), 200);
  const told = (await call(raj, 'GET', `${base}/access`)).data;
  check('the declined person sees the reason', told.state === 'declined' && /working channel/.test(told.application.note_from_us));
  const again = expect('and can apply again', await call(raj, 'POST', `${base}/access`, form([profile('x', 'https://x.com/raj', 30)], { name: 'Raj' })), 200);
  check('back in the queue', again.state === 'waiting' && again.application.note_from_us === null);

  expect('approve', await call(boss, 'POST', `${staff}/access/${nid}/decide`, { decision: 'approve' }), 200);
  expect('approving twice', await call(boss, 'POST', `${staff}/access/${nid}/decide`, { decision: 'approve' }), 409);
  expect('the dashboard opens', await call(nia, 'GET', `${base}/dashboard`), 200);
  check('the state says approved', (await call(nia, 'GET', `${base}/access`)).data.state === 'approved');
  const updated = expect('updating figures keeps approval', await call(nia, 'POST', `${base}/access`, form([profile('instagram', 'https://instagram.com/nia', 9000)])), 200);
  check('still approved', updated.state === 'approved' && updated.application.total_followers === 9000);
  check('the decision is in the audit log', (await db.AuditEvent.count({ where: { action: 'research.access_decided' } })) === 2);

  check('staff are never kept waiting', (await call(boss, 'GET', `${base}/access`)).data.state === 'open');
  const exported = expect('export', await call(nia, 'GET', `${base}/export`), 200);
  check('the application is in the download', exported.access_application.socials.length === 1 && !('decided_by' in exported.access_application));
  expect('delete everything', await call(nia, 'POST', `${base}/erase`, {}), 200);
  check('the application goes with it', (await db.MediaResearchAccess.count({ where: { user_id: 'nia' } })) === 0);
  expect('so the account is closed again', await call(nia, 'GET', `${base}/dashboard`), 403);

  const summary = expect('summary', await call(boss, 'GET', `${staff}/access-summary`), 200);
  check('counts', summary.gate_on === true && summary.counts.waiting === 1);
  expect('switching needs a reason', await call(boss, 'POST', `${staff}/access-gate`, { on: false }), 400);
  expect('switch the list off', await call(boss, 'POST', `${staff}/access-gate`, { on: false, note: 'open launch' }), 200);
  expect('everyone gets in', await call(raj, 'GET', `${base}/dashboard`), 200);
  expect('and back on', await call(boss, 'POST', `${staff}/access-gate`, { on: true, note: 'closed again' }), 200);
  expect('closed again', await call(raj, 'GET', `${base}/dashboard`), 403);

  fake.close();
  await db.sequelize.close();
  done();
})();
