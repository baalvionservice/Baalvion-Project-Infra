// Real Google round trip, read-only. NOT run yet: it needs a real OAuth client and a test Google account that owns a YouTube channel.
//
//   Missing inputs are listed when you run it without them:        node scripts/google-live-check.cjs
//   Step 1, get a test refresh token (opens a local page):          node scripts/google-live-check.cjs --login [--revenue]
//   Step 2, run the checks (and revoke at the end):                 node scripts/google-live-check.cjs
//        keep the token for another run instead of revoking:        node scripts/google-live-check.cjs --keep
//
// Environment (or the credentials folder file, see below):
//   GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET   the OAuth client of the Google Cloud project
//   GOOGLE_TEST_REFRESH_TOKEN                            printed by --login (kept in the credentials folder, never in the repository)
// For --login, add http://127.0.0.1:53682/callback to the client's authorised redirect URIs (a test client is best; remove it afterwards).
// It prints PASS or FAIL per step, never prints a secret or token, and never writes to the channel.
const fs = require('fs');
const http = require('http');
const path = require('path');

const dir = 'D:/Company Data/Baalvion Industries Pvt Ltd/Credentials/Google';
const tokenFile = path.join(dir, 'research-test-refresh-token.json');
const args = new Set(process.argv.slice(2));

if (!process.env.GOOGLE_TEST_REFRESH_TOKEN && fs.existsSync(tokenFile)) {
  try { process.env.GOOGLE_TEST_REFRESH_TOKEN = JSON.parse(fs.readFileSync(tokenFile, 'utf8')).refresh_token; } catch { /* ignored: reported below as missing */ }
}
const missing = ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET'].filter((k) => !process.env[k]);
if (!args.has('--login') && !process.env.GOOGLE_TEST_REFRESH_TOKEN) missing.push('GOOGLE_TEST_REFRESH_TOKEN (run with --login first, or put {"refresh_token":"..."} in ' + tokenFile + ')');
if (missing.length) {
  console.log('Not run. Missing:\n  - ' + missing.join('\n  - '));
  console.log('\nNothing was sent to Google. See docs/research-platform/OWNER_ACTIONS.md, section "Real Google test", for the steps.');
  process.exit(2);
}
process.env.RESEARCH_TOKEN_KEY = process.env.RESEARCH_TOKEN_KEY || '0'.repeat(64); // unused here; only so the service module reads its settings
process.env.JWT_PUBLIC_KEY = process.env.JWT_PUBLIC_KEY || 'live-check';
const google = require('../service/googleChannels');

const results = [];
const step = async (name, fn) => {
  try { const note = await fn(); results.push([true, name, note || '']); }
  catch (e) { results.push([false, name, String(e.message || e).slice(0, 160)]); return false; }
  return true;
};
const report = () => {
  for (const [ok, name, note] of results) console.log((ok ? 'PASS ' : 'FAIL ') + name + (note ? ' - ' + note : ''));
  const bad = results.filter((r) => !r[0]).length;
  console.log(bad ? bad + ' FAILED' : 'ALL REAL-GOOGLE CHECKS PASSED');
  process.exitCode = bad ? 1 : 0;
};

async function login() {
  const redirect = 'http://127.0.0.1:53682/callback';
  const c = google.config();
  const scopes = args.has('--revenue') ? google.SCOPES : google.BASE_SCOPES;
  const url = c.authUrl + '?' + new URLSearchParams({ client_id: c.clientId, redirect_uri: redirect, response_type: 'code', scope: scopes.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'false', state: 'live-check' });
  console.log('Open this address in a browser signed in to the TEST Google account, and allow access:\n\n' + url + '\n');
  await new Promise((done) => {
    const server = http.createServer(async (req, res) => {
      const q = new URL(req.url, redirect).searchParams;
      if (!req.url.startsWith('/callback')) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      if (q.get('state') !== 'live-check' || !q.get('code')) { res.end('Not allowed or wrong state. You can close this tab.'); console.log('FAIL login: Google did not return a code (' + String(q.get('error') || 'no code').replace(/[^A-Za-z0-9_ .-]/g, '').slice(0, 80) + ')'); server.close(); return done(); }
      try {
        const body = new URLSearchParams({ code: q.get('code'), client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: redirect, grant_type: 'authorization_code' });
        const r = await fetch(c.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
        const t = await r.json();
        if (!r.ok || typeof t.refresh_token !== 'string' || !/^[A-Za-z0-9_./~+-]{10,2048}$/.test(t.refresh_token)) throw new Error('Google refused the code (' + (t.error || r.status) + ')');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(tokenFile, JSON.stringify({ refresh_token: t.refresh_token, scope: t.scope, saved: new Date().toISOString() }));
        console.log('PASS login - refresh token saved to ' + tokenFile + ' (not printed). Scopes granted: ' + t.scope);
        res.end('Done. You can close this tab.');
      } catch (e) { res.end('Failed. You can close this tab.'); console.log('FAIL login: ' + e.message); }
      server.close(); done();
    }).listen(53682, '127.0.0.1');
  });
}

(async () => {
  if (args.has('--login')) return login();
  let access = '';
  let rt = process.env.GOOGLE_TEST_REFRESH_TOKEN;
  if (!(await step('exchange the refresh token for an access token', async () => { access = await google.accessTokenFor(rt); if (!access) throw new Error('no access token'); }))) return report();
  let channel;
  await step('channels.list mine=true returns the test account\'s own channel', async () => { channel = await google.ownChannel(access); return 'channel "' + channel.title + '"'; });
  await step('YouTube Analytics daily report (views, minutes, subscribers) for 28 days', async () => {
    const r = await google.dailyReport(access, { days: 28, monetary: false });
    if (!Array.isArray(r.rows)) throw new Error('no rows array');
    return r.rows.length + ' day rows, revenue ' + (r.revenue ? 'present' : 'not requested');
  });
  if (args.has('--revenue')) await step('revenue metric is available or refused cleanly', async () => { const r = await google.dailyReport(access, { days: 28, monetary: true }); return r.revenue ? 'revenue returned' : 'channel has no revenue or the scope was not granted (handled, not an error)'; });
  if (args.has('--keep')) results.push([true, 'revoke skipped (--keep)', 'the test token is still valid']);
  else await step('revoke the grant at Google, then confirm the token no longer works', async () => {
    await fetch(google.config().revokeUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: rt }) }).then((r) => { if (!r.ok) throw new Error('revoke answered ' + r.status); });
    let refused = false;
    try { await google.accessTokenFor(rt); } catch { refused = true; }
    if (!refused) throw new Error('the token still works after revoke');
    try { fs.unlinkSync(tokenFile); } catch { /* none saved */ }
    return 'revoked; run --login again for another round';
  });
  report();
})().catch((e) => { console.log('FAILED:', e.message); process.exit(1); });
