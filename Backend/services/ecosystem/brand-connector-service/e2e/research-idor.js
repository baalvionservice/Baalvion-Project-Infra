// Cross-user access: kim owns one of everything; lee (a different signed-in user) tries every id-taking route and must never get a 2xx.
// Start the service with TRUST_PROXY_HOPS=2 on a fresh database with all migrations applied.
const crypto = require('crypto');
const { token, call, expect, check, done } = require('./lib');
const db = require('../models');

const me = '/media/me/research';
let ip = 0;
const net = () => ({ 'X-Forwarded-For': `10.9.${Math.floor(++ip / 250)}.${(ip % 250) + 1}, 9.9.9.9` }); // a fresh address per call keeps the rate limit out of the way
const as = (t) => (method, url, body) => call(t, method, url, method === 'GET' ? undefined : body ?? {}, net());
const kimT = token('kim'); const leeT = token('lee');
const kim = as(kimT); const lee = as(leeT);
const denied = (r) => r.status === 404 || r.status === 403;

(async () => {
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 30 }); // full features so only ownership can stop lee
  await kim('GET', `${me}/plan`); await lee('GET', `${me}/plan`);
  const ids = {};

  // ---- kim's data ----
  ids.saved = (await db.MediaResearchSaved.create({ user_id: 'kim', q: 'secret topic', region: 'US', language: 'en' })).id;
  const ch = await db.MediaResearchChannel.create({ youtube_id: 'UCidor0000000000000001', title: 'Tracked', added_by: 'x' });
  ids.tracked = ch.id; await db.MediaResearchUserTrack.create({ user_id: 'kim', channel_id: ch.id });
  ids.conn = (await db.MediaResearchConnection.create({ user_id: 'kim', youtube_channel_id: 'UCkim000000000000000001', title: 'Kim Channel', token_enc: 'x' })).id;
  ids.device = (await db.MediaResearchExtensionToken.create({ user_id: 'kim', token_hash: crypto.randomBytes(32).toString('hex'), label: 'Kim laptop', expires_at: new Date(Date.now() + 86400000) })).id;
  ids.share = expect('share', await kim('POST', `${me}/share`, { label: 'k', days: 7 }), 201).id;
  ids.report = expect('risk report', await kim('POST', `${me}/risk/check`, { title: 'Kim private title', script: 'private script text' }), 201).id;
  ids.right = expect('right', await kim('POST', `${me}/rights`, { kind: 'music', title: 'Track A' }), 201).id;
  ids.event = expect('policy event', await kim('POST', `${me}/policy-log`, { kind: 'copyright_claim', happened_on: '2026-11-20', video: 'Desk', notes: 'n' }), 201).id;
  const wsList = expect('workspaces', await kim('GET', `${me}/workspaces`), 200);
  ids.ws = wsList.items[0].id;
  ids.item = expect('item', await kim('POST', `${me}/workspaces/${ids.ws}/items`, { title: 'Kim private plan' }), 201).id;
  expect('biz profile', await kim('POST', `${me}/business/profile`, { legal_name: 'Kim Studio', address: '1 High St', tax_id: 'T1', payment_instructions: 'Bank', default_currency: 'USD' }), 200);
  ids.deal = expect('deal', await kim('POST', `${me}/business/deals`, { brand_name: 'Acme', title: 'Launch', currency: 'USD', fee: '100', status: 'agreed' }), 201).id;
  ids.invoice = expect('invoice', await kim('POST', `${me}/business/invoices`, { deal_id: ids.deal, lines: [{ description: 'Work', qty: 1, unit: '100' }] }), 201).id;
  expect('send', await kim('POST', `${me}/business/invoices/${ids.invoice}/status`, { status: 'sent' }), 200);
  ids.payment = expect('payment', await kim('POST', `${me}/business/payments`, { invoice_id: ids.invoice, amount: '10' }), 201).id;
  ids.enquiry = (await db.MediaResearchKitEnquiry.create({ kit_user_id: 'kim', from_name: 'Brand', from_email: 'b@example.com', message: 'Hello there, interested in a deal.' })).id;
  ids.rank = (await db.MediaResearchRankTrack.create({ user_id: 'kim', q: 'kim rank term', region: 'US', language: 'en', kind: 'video', target_id: 'vid1', target_label: 'Kim video' })).id;
  ids.project = expect('project', await kim('POST', `${me}/projects`, { name: 'Kim project' }), 201).id;
  ids.sreport = (await db.MediaResearchReport.create({ user_id: 'kim', name: 'Kim report', template: null, widgets: ['kpis'] })).id;
  expect('lee needs his own workspace first', await lee('GET', `${me}/workspaces`), 200);

  // ---- lee tries everything ----
  const attacks = [
    ['GET', `/saved/${ids.saved}`], ['POST', `/saved/${ids.saved}/check`], ['POST', `/saved/${ids.saved}/remove`],
    ['GET', `/tracked/${ids.tracked}`], ['POST', `/tracked/${ids.tracked}/remove`],
    ['GET', `/channels/${ids.conn}`], ['POST', `/channels/${ids.conn}/sync`], ['POST', `/channels/${ids.conn}/disconnect`], ['GET', `/channels/${ids.conn}/audit`],
    ['POST', `/extension/devices/${ids.device}/remove`], ['POST', `/share/${ids.share}/remove`],
    ['GET', `/risk/reports/${ids.sreport}`], ['POST', `/risk/reports/${ids.sreport}/remove`], ['POST', `/rights/${ids.right}/remove`],
    ['POST', `/policy-log/${ids.event}/status`, { status: 'resolved' }], ['POST', `/policy-log/${ids.event}/remove`],
    ['POST', `/workspaces/${ids.ws}/settings`, { name: 'hijack' }], ['POST', `/workspaces/${ids.ws}/remove`], ['GET', `/workspaces/${ids.ws}/members`],
    ['POST', `/workspaces/${ids.ws}/me`, { display_name: 'x' }], ['POST', `/workspaces/${ids.ws}/invites`, { role: 'editor' }],
    ['POST', `/workspaces/${ids.ws}/members/kim/role`, { role: 'viewer' }], ['POST', `/workspaces/${ids.ws}/members/kim/remove`],
    ['GET', `/workspaces/${ids.ws}/items`], ['POST', `/workspaces/${ids.ws}/items`, { title: 'planted' }], ['GET', `/workspaces/${ids.ws}/report`],
    ['GET', `/content/${ids.item}`], ['POST', `/content/${ids.item}`, { title: 'hijack' }], ['POST', `/content/${ids.item}/move`, { status: 'published' }],
    ['POST', `/content/${ids.item}/approval`, { action: 'approve' }], ['POST', `/content/${ids.item}/comments`, { body: 'hi' }],
    ['POST', `/content/${ids.item}/duplicate`], ['POST', `/content/${ids.item}/remove`],
    ['POST', `/business/deals/${ids.deal}`, { title: 'hijack' }], ['POST', `/business/deals/${ids.deal}/remove`],
    ['GET', `/business/invoices/${ids.invoice}`], ['POST', `/business/invoices/${ids.invoice}`, { client_name: 'hijack' }], ['POST', `/business/invoices/${ids.invoice}/status`, { status: 'void' }],
    ['POST', `/business/payments/${ids.payment}/remove`],
    ['POST', `/kit/enquiries/${ids.enquiry}/status`, { status: 'read' }], ['POST', `/kit/enquiries/${ids.enquiry}/deal`], ['POST', `/kit/enquiries/${ids.enquiry}/remove`],
    ['POST', `/rank/${ids.rank}/remove`], ['POST', `/rank/${ids.rank}/check`],
    ['GET', `/projects/${ids.project}`], ['POST', `/projects/${ids.project}`, { name: 'hijack' }], ['POST', `/projects/${ids.project}/remove`],
    ['POST', `/projects/${ids.project}/items`, { kind: 'keyword', ref_id: ids.saved }], ['POST', `/projects/${ids.project}/items/remove`, { kind: 'keyword', ref_id: ids.saved }],
    ['POST', `/reports/${ids.sreport}`, { name: 'hijack', template: null, widgets: ['kpis'] }], ['POST', `/reports/${ids.sreport}/remove`],
    // ids smuggled in a body
    ['POST', '/business/payments', { invoice_id: ids.invoice, amount: '5' }], ['POST', '/business/payments', { deal_id: ids.deal, amount: '5' }],
    ['POST', '/business/invoices', { deal_id: ids.deal, lines: [{ description: 'x', qty: 1, unit: '1' }] }],
    ['POST', `/workspaces/${wsList.items[0].id}/items`, { title: 'with foreign channel', connection_id: ids.conn }],
  ];
  for (const [method, url, body] of attacks) {
    const r = await lee(method, me + url, body);
    check(`${method} ${url} is refused for another user (got ${r.status})`, denied(r) || r.status === 400 || r.status === 409);
  }
  // control: the same GET urls work for the owner, so a refusal above is about ownership and not a mistyped route
  for (const [method, url] of attacks.filter((x) => x[0] === 'GET')) check(`owner can ${method} ${url}`, (await kim(method, me + url)).status === 200);
  // lee's own workspace must not accept kim's connection either
  const leeWs = (await lee('GET', `${me}/workspaces`)).data.items[0].id;
  const r = await lee('POST', `${me}/workspaces/${leeWs}/items`, { title: 'steal link', connection_id: ids.conn });
  check('another user\'s channel cannot be linked to an item', r.status === 400);

  // lee's own project must not take kim's connection, workspace or keyword
  const leeProject = expect('lee project', await lee('POST', `${me}/projects`, { name: 'Lee project' }), 201).id;
  check('project cannot link another users connection', (await lee('POST', `${me}/projects/${leeProject}`, { connection_id: ids.conn })).status >= 400);
  check('project cannot link another users workspace', (await lee('POST', `${me}/projects/${leeProject}`, { workspace_id: ids.ws })).status >= 400);
  check('project cannot hold another users keyword', (await lee('POST', `${me}/projects/${leeProject}/items`, { kind: 'keyword', ref_id: ids.saved })).status >= 400);
  check('project cannot hold a channel lee does not track', (await lee('POST', `${me}/projects/${leeProject}/items`, { kind: 'competitor', ref_id: ids.tracked })).status >= 400);
  // ---- nothing of kim changed, and lee never saw it ----
  check('rank track, project and report untouched', (await db.MediaResearchRankTrack.count({ where: { id: ids.rank } })) === 1 && (await db.MediaResearchReport.findByPk(ids.sreport)).name === 'Kim report' && (await kim('GET', `${me}/projects/${ids.project}`)).status === 200);
  check('saved keyword still there', (await kim('GET', `${me}/saved/${ids.saved}`)).status === 200);
  check('tracked channel still there', (await kim('GET', `${me}/tracked/${ids.tracked}`)).status === 200);
  check('connection still there', (await kim('GET', `${me}/channels/${ids.conn}`)).status === 200);
  check('device still active', (await db.MediaResearchExtensionToken.findByPk(ids.device)).revoked_at === null);
  check('share still active', (await db.MediaResearchShare.findByPk(ids.share)).revoked_at === null);
  check('report still there', (await kim('GET', `${me}/risk/reports/${ids.sreport}`)).status === 200);
  check('workspace and item untouched', (await db.MediaResearchContent.findByPk(ids.item)).title === 'Kim private plan' && (await db.MediaResearchWorkspace.findByPk(ids.ws)).name !== 'hijack');
  check('nothing planted in kim\'s workspace', (await db.MediaResearchContent.count({ where: { workspace_id: ids.ws } })) === 1);
  const deal = await db.MediaResearchDeal.findByPk(ids.deal);
  check('deal untouched', deal && deal.title === 'Launch');
  const inv = await db.MediaResearchInvoice.findByPk(ids.invoice);
  check('invoice untouched', inv && inv.status !== 'void' && inv.client_name !== 'hijack');
  check('payments untouched', (await db.MediaResearchPayment.count({ where: { invoice_id: ids.invoice } })) === 1);
  check('enquiry untouched', (await db.MediaResearchKitEnquiry.findByPk(ids.enquiry)).status === 'new');
  // lists only ever hold the caller's rows
  const txt = JSON.stringify([
    (await lee('GET', `${me}/saved`)).data, (await lee('GET', `${me}/tracked`)).data, (await lee('GET', `${me}/channels`)).data, (await lee('GET', `${me}/risk/reports`)).data,
    (await lee('GET', `${me}/rights`)).data, (await lee('GET', `${me}/policy-log`)).data, (await lee('GET', `${me}/business/deals`)).data, (await lee('GET', `${me}/business/invoices`)).data,
    (await lee('GET', `${me}/business/payments`)).data, (await lee('GET', `${me}/kit/enquiries`)).data, (await lee('GET', `${me}/share`)).data, (await lee('GET', `${me}/extension/devices`)).data,
    (await lee('GET', `${me}/dashboard`)).data, (await lee('GET', `${me}/export`)).data, (await lee('GET', `${me}/rank`)).data, (await lee('GET', `${me}/projects`)).data, (await lee('GET', `${me}/reports`)).data,
  ]);
  check('lists and export never contain kim\'s data', !/secret topic|Kim private|Kim Channel|Kim laptop|Kim Studio|Acme|Brand|Tracked"|kim rank|Kim project|Kim report/.test(txt));
  // staff routes refuse an ordinary member
  for (const url of ['/media/staff/research/health', '/media/staff/research/users', '/media/staff/research/feedback', '/media/staff/research/billing/revenue']) {
    check(`member cannot open ${url}`, (await lee('GET', url)).status === 403);
  }
  for (const url of ['/media/staff/research/users/kim/block', '/media/staff/research/users/kim/plan']) {
    check(`member cannot POST ${url}`, (await lee('POST', url, { plan: 'agency', reason: 'x' })).status === 403);
  }
  done();
  process.exit();
})();
