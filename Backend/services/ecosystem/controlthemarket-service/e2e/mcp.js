'use strict';
// The MCP server (public/mcp/ctm-mcp.mjs) talking to the developer API, the way an AI assistant would.
// Needs `node scripts/local.mjs reset` then `node scripts/local.mjs --no-web`, and ffmpeg.
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');

const AUTH = 'http://127.0.0.1:3101/v1/auth';
const API = 'http://127.0.0.1:3120/v1';
const local = path.join(__dirname, '../scripts/local.mjs');
const server = path.join(__dirname, '../../../../../Frontend/controlthemarket.com/public/mcp/ctm-mcp.mjs');
let failures = 0;
let passed = 0;
const check = (label, ok, extra) => {
  if (ok) passed += 1; else failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && extra !== undefined ? ` :: ${JSON.stringify(extra)}` : ''}`);
};
async function call(url, { token, body, method } = {}) {
  const res = await fetch(url, { method: method || (body === undefined ? 'GET' : 'POST'), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  return { status: res.status, data: json?.data ?? json };
}
const sql = (text) => execFileSync('docker', ['exec', '-i', 'ctm-local-pg', 'psql', '-U', 'postgres', '-d', 'ctm_local', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: text }).toString().trim();
const password = 'Str0ng-Passw0rd!9x';
const run = Date.now();
async function account(name) {
  const email = `${name}-${run}@example.com`;
  const r = await call(`${AUTH}/register`, { body: { email, password, fullName: `Test ${name}` } });
  if (!r.data?.accessToken) throw new Error(`sign up failed for ${name}`);
  return { email, token: r.data.accessToken };
}
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString();

/** Starts the server and returns a function that sends one request and waits for its reply. */
function start(env) {
  const child = spawn(process.execPath, [server], { env: { ...process.env, CTM_FILES_DIR: os.tmpdir(), ...env }, stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = new Map();
  let n = 0;
  readline.createInterface({ input: child.stdout }).on('line', (line) => { const m = JSON.parse(line); waiting.get(m.id)?.(m); });
  const rpc = (method, params) => new Promise((resolve) => { n += 1; waiting.set(n, resolve); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`); });
  const tool = async (name, args) => { const r = await rpc('tools/call', { name, arguments: args }); return { error: r.result?.isError === true, text: r.result?.content?.[0]?.text, raw: r }; };
  return { child, rpc, tool, notify: (method) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method })}\n`) };
}

(async () => {
  const boss = await account('mcp-boss');
  execFileSync(process.execPath, [local, 'admin', boss.email]);
  boss.token = (await call(`${AUTH}/login`, { body: { email: boss.email, password } })).data.accessToken;
  const owner = await account('mcp-owner');
  const brand = (await call(`${API}/brand/me`, { token: owner.token, body: { name: 'Mcp Brand', legal_name: 'Mcp Brand Pvt Ltd', contact_email: owner.email }, method: 'PUT' })).data.brand;
  await call(`${API}/admin/brands/${brand.id}`, { token: boss.token, body: { status: 'verified' } });
  const key = (await call(`${API}/brand/api-keys`, { token: owner.token, body: { name: 'Assistant' } })).data.key;

  // ---- the protocol ----
  const nokey = start({ CTM_API_KEY: '', CTM_API_URL: `${API}/api` });
  const init = await nokey.rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  check('it answers initialize with its tools capability', init.result?.protocolVersion === '2025-03-26' && init.result.capabilities.tools && init.result.serverInfo.name === 'controlthemarket', init);
  check('an unknown protocol version gets one it supports', (await nokey.rpc('initialize', { protocolVersion: '1999-01-01' })).result?.protocolVersion === '2025-06-18');
  nokey.notify('notifications/initialized');
  check('ping works', Object.keys((await nokey.rpc('ping')).result).length === 0);
  const list = (await nokey.rpc('tools/list')).result.tools;
  check('it lists nine tools, each with a description and a schema', list.length === 9 && list.every((t) => t.description && t.inputSchema.type === 'object' && !('run' in t)), list.map((t) => t.name));
  check('an unknown tool is an error', (await nokey.rpc('tools/call', { name: 'nope', arguments: {} })).error?.code === -32602);
  check('an unknown method is an error', (await nokey.rpc('resources/list')).error?.code === -32601);
  const noKeyReply = await nokey.tool('get_credits', {});
  check('without a key it says how to set one', noKeyReply.error && /CTM_API_KEY/.test(noKeyReply.text), noKeyReply);
  nokey.child.kill();
  const wrong = start({ CTM_API_KEY: `ctm_${'z'.repeat(43)}`, CTM_API_URL: `${API}/api` });
  const wrongReply = await wrong.tool('get_credits', {});
  check('a wrong key is reported, not hidden', wrongReply.error && /not valid/.test(wrongReply.text), wrongReply);
  wrong.child.kill();

  // ---- the work ----
  const s = start({ CTM_API_KEY: key, CTM_API_URL: `${API}/api` });
  check('it reads the balance', JSON.parse((await s.tool('get_credits', {})).text).balance === 0);
  const bad = await s.tool('create_campaign', { title: 'x', objective: 'y', brief: 'z', platforms: ['youtube'], starts_at: day(0), ends_at: day(30), requested_budget_paise: 500000 });
  check('a bad campaign gives the API\'s message', bad.error && /\[INVALID\]/.test(bad.text), bad);
  const made = await s.tool('create_campaign', { title: `Assistant campaign ${run}`, objective: 'More views for my launch', brief: 'A short brief that is long enough to be accepted by the form.', platforms: ['youtube'], starts_at: day(0), ends_at: day(30), requested_budget_paise: 500000 });
  const cid = JSON.parse(made.text).id;
  check('it creates a campaign', !made.error && Boolean(cid), made);
  check('it lists and reads it', JSON.parse((await s.tool('list_campaigns', {})).text).some((c) => c.id === cid) && JSON.parse((await s.tool('get_campaign', { campaign_id: cid })).text).id === cid);

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ctm-mcp-'));
  const sample = path.join(work, 'sample.mp4');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30', '-t', '4', '-pix_fmt', 'yuv420p', sample]);
  const noRights = await s.tool('upload_video', { campaign_id: cid, file_path: sample, confirm_rights: false });
  check('it will not upload without the rights confirmation', noRights.error && /confirm_rights/.test(noRights.text), noRights);
  check('a missing file is a clear error', (await s.tool('upload_video', { campaign_id: cid, file_path: path.join(work, 'none.mp4'), confirm_rights: true })).error);
  const up = await s.tool('upload_video', { campaign_id: cid, file_path: sample, confirm_rights: true });
  const vid = JSON.parse(up.text).id;
  check('it uploads a video', !up.error && Boolean(vid) && JSON.parse(up.text).original_name === 'sample.mp4', up);
  const ask = { campaign_id: cid, video_id: vid, hooks: ['Watch this first'], shapes: ['9:16'], idempotency_key: `mcp-job-${run}` };
  check('versions need credits', /NO_CREDITS/.test((await s.tool('make_versions', ask)).text));
  sql(`INSERT INTO ctmarket.credit_entries (brand_id, credits, reason, reference) VALUES (${brand.id}, 10, 'Test', 'mcp-test-${run}')`);
  const first = await s.tool('make_versions', ask);
  const again = await s.tool('make_versions', ask);
  check('versions are made and charged once, even when asked twice', JSON.parse(first.text).queued === 1 && JSON.parse(again.text).queued === 1 && JSON.parse((await s.tool('get_credits', {})).text).balance === 9, [first, again]);
  let videos;
  for (let i = 0; i < 90; i += 1) {
    videos = JSON.parse((await s.tool('list_videos', { campaign_id: cid })).text);
    if (videos.versions.every((v) => ['ready', 'failed'].includes(v.status))) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  check('the version becomes ready', videos.versions.length === 1 && videos.versions[0].status === 'ready', videos);
  const target = path.join(work, 'out.mp4');
  const saved = await s.tool('download_version', { version_id: videos.versions[0].id, save_to: target });
  check('it downloads the finished video to a file', !saved.error && fs.statSync(target).size > 10_000 && JSON.parse(saved.text).bytes === fs.statSync(target).size, saved);
  check('it approves the version', JSON.parse((await s.tool('review_versions', { campaign_id: cid, ids: [videos.versions[0].id], decision: 'approved' })).text).changed === 1);
  check('a version that is not yours cannot be downloaded', (await s.tool('download_version', { version_id: 999999, save_to: path.join(work, 'x.mp4') })).error);
  check('a file outside the chosen folder is refused', /inside/.test((await s.tool('upload_video', { campaign_id: cid, file_path: path.resolve(__dirname, 'mcp.js'), confirm_rights: true })).text || ''));
  check('a download never replaces a file', /already exists/.test((await s.tool('download_version', { version_id: videos.versions[0].id, save_to: target })).text || ''));
  check('a download must be an mp4', /mp4/.test((await s.tool('download_version', { version_id: videos.versions[0].id, save_to: path.join(work, 'x.txt') })).text || ''));
  s.child.kill();

  console.log(`\n${passed} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
