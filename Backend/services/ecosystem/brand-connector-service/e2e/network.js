// Network dashboard, invitation on approval, and account linking.
// Needs the service started with AUTH_API_URL=http://127.0.0.1:3998 (this file runs that stand-in).
const http = require('http');
const { token, call, expect, check, done } = require('./lib');

const accounts = { jo: ['jo@example.com', true], sam: ['sam@example.com', false] };
const login = http.createServer((req, res) => {
  const sub = JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub;
  const [email, emailVerified] = accounts[sub] || [`${sub}@example.com`, true];
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ data: { email, emailVerified } }));
});

(async () => {
  await new Promise((resolve) => login.listen(3998, '127.0.0.1', resolve));
  const boss = token('boss', ['super_admin']);
  const profile = (email) => ({ display_name: 'Test Person', email, channel_url: 'https://example.com/jo', niche: 'Travel', country: 'IN', listed_consent: false });

  for (const [who, ip] of [['jo', '1'], ['sam', '2']]) {
    const enquiry = expect('apply', await call(null, 'POST', '/enquiries/public', { type: 'membership', name: who, email: `${who.toUpperCase()}@example.com`, channel_url: 'https://example.com/' + who, consent: true }, { 'X-Forwarded-For': `10.7.0.${ip}, 10.0.0.1` }), 201);
    const approved = expect('approve with invitation', await call(boss, 'PATCH', `/enquiries/${enquiry.id}`, { status: 'approved', invite: true }), 200);
    check('invitation sent once', approved.invited === true);
    const again = expect('approve again', await call(boss, 'PATCH', `/enquiries/${enquiry.id}`, { status: 'approved', invite: true }), 200);
    check('no second invitation', again.invited === false);
    check('approval adds the creator record', approved.creator_added === true);
    check('approving again adds nothing', again.creator_added === false);
    expect('no second record', await call(boss, 'POST', `/media-creators/from-enquiry/${enquiry.id}`), 409);
  }
  const outbox = expect('outbox', await call(boss, 'GET', '/media/staff/outbox'), 200);
  check('invitation names the sign-up page', outbox.some((n) => /auth\/signup\/creator/.test(n.body)));

  const jo = expect('verified person opens the studio', await call(token('jo'), 'GET', '/media-creators/me'), 200);
  check('their application fills the form', jo.profile === null && jo.application?.channel_url === 'https://example.com/jo');
  const sam = expect('unverified person opens the studio', await call(token('sam'), 'GET', '/media-creators/me'), 200);
  check('nothing is shown for an unproved address', sam.application === null);

  expect('verified person saves', await call(token('jo'), 'PUT', '/media-creators/me', profile('jo@example.com')), 200);
  expect('unverified person saves', await call(token('sam'), 'PUT', '/media-creators/me', profile('sam@example.com')), 200);
  const all = expect('creators', await call(boss, 'GET', '/media-creators?q=example.com&limit=100'), 200);
  const records = (email) => all.filter((c) => c.email.toLowerCase() === email);
  check('verified account takes over its record', records('jo@example.com').length === 1 && records('jo@example.com')[0].user_id === 'jo');
  check('unverified account never takes a record', records('sam@example.com').some((c) => c.user_id === null) && records('sam@example.com').length === 2);

  expect('stranger', await call(token('nobody'), 'GET', '/media/staff/network/overview'), 403);
  const full = expect('super admin', await call(boss, 'GET', '/media/staff/network/overview'), 200);
  check('every part', ['money', 'channels', 'cases', 'new_applications', 'creators_in_screening'].every((k) => k in full));
  expect('add technology', await call(boss, 'POST', '/staff', { user_id: 'tech1', display_name: 'Test Tech', role: 'technology' }), 201);
  const tech = expect('technology', await call(token('tech1'), 'GET', '/media/staff/network/overview'), 200);
  check('no money without finance access', !('money' in tech) && 'channels' in tech);

  // Money figures come from imported reports.
  const channel = expect('channel', await call(token('jo'), 'POST', '/media/creator/channels', { platform: 'youtube', external_id: 'UCjo', url: 'https://example.com/jo' }), 201);
  expect('link', await call(boss, 'PATCH', `/media/staff/channels/${channel.id}`, { verified: true, revenue_share_bps: 3000, network_status: 'invited' }), 200);
  expect('linked', await call(boss, 'PATCH', `/media/staff/channels/${channel.id}`, { network_status: 'linked' }), 200);
  for (const [month, amount] of [['2027-01', '100.00'], ['2027-02', '250.00']]) {
    expect('import', await call(boss, 'POST', '/media/staff/earnings/import', { period: month, currency: 'GBP', csv: `UCjo,${amount}`, dry_run: false }), 201);
  }
  const after = expect('overview with money', await call(boss, 'GET', '/media/staff/network/overview'), 200);
  const gbp = after.money.find((m) => m.currency === 'GBP');
  check('months in order', gbp.months.map((m) => m.period).join() === '2027-01,2027-02');
  check('split adds up', gbp.months[1].gross_minor === 25000 && gbp.months[1].ours_minor === 7500 && gbp.months[1].creators_minor === 17500);
  check('owed', gbp.owed_minor === 24500);
  check('top channel is the latest month', gbp.top_channels.length === 1 && gbp.top_channels[0].gross_minor === 25000 && gbp.top_channels[0].share_bps === 3000);
  check('bank check', gbp.bank_check.period === '2027-02' && !gbp.bank_check.covered);
  check('channel counts', after.channels.linked >= 1 && after.channels.terms_pending >= 1);
  login.close();
  done();
})();
