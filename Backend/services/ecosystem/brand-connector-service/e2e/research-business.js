// Creator business tools and the public media kit.
// Start the service with RESEARCH_BUSINESS_DEALS=4 and TRUST_PROXY_HOPS=2 on a database with migrations 001-022.
const { token, call, expect, check, done } = require('./lib');
const db = require('../models');

const me = '/media/me/research';
const pub = '/media/public/research';
let n = 150;
const who = {};
const user = (name) => { who[name] = { t: token(name), ip: ++n }; return who[name]; };
const net = (k) => ({ 'X-Forwarded-For': `10.3.0.${k}, 9.9.9.9` });
const g = (u, url) => call(u.t, 'GET', url, undefined, net(u.ip));
const p = (u, url, body) => call(u.t, 'POST', url, body === undefined ? {} : body, net(u.ip));
const anon = (method, url, body, ip) => call(null, method, url, body, net(ip));
const code = (r) => r.error && r.error.code;
const today = new Date().toISOString().slice(0, 10);

(async () => {
  await db.MediaResearchSetting.upsert({ key: 'trial_days', value: 0 }); // so the Free plan's deal limit applies
  const ann = user('ann'); const bob = user('bob'); const fred = user('fred');
  for (const u of [ann, bob, fred]) await g(u, `${me}/plan`);

  // ---- business details ----
  check('invoice needs business details first', code(await p(ann, `${me}/business/invoices`, { client_name: 'X', currency: 'USD', lines: [{ description: 'a', qty: 1, unit: '10' }] })) === 'CONFLICT');
  const prof = expect('profile', await p(ann, `${me}/business/profile`, { legal_name: 'Ann Studio', address: '1 High St', tax_id: 'GST123', payment_instructions: 'Bank X', default_currency: 'USD' }), 200);
  check('profile saved', prof.legal_name === 'Ann Studio' && prof.next_invoice_no === 1);
  check('markup refused', (await p(ann, `${me}/business/profile`, { legal_name: '<b>x</b>' })).status === 400);

  // ---- deals ----
  const d1 = expect('deal', await p(ann, `${me}/business/deals`, { brand_name: 'Acme', title: 'Launch video', currency: 'USD', fee: '1500.50', status: 'agreed', deliverables: [{ text: 'One integration' }] }), 201);
  check('fee stored in exact cents', d1.fee_minor === 150_050 && d1.source === 'manual');
  check('bad amounts refused', (await Promise.all(['-5', '1,000', '12.345', 'abc'].map((fee) => p(ann, `${me}/business/deals`, { brand_name: 'x', title: 'x', currency: 'USD', fee })))).every((r) => r.status === 400));
  check('unsupported currency refused', (await p(ann, `${me}/business/deals`, { brand_name: 'x', title: 'x', currency: 'JPY' })).status === 400);
  expect('deal 2', await p(ann, `${me}/business/deals`, { brand_name: 'Zed', title: 'Shorts pack', currency: 'EUR', fee: '400' }), 201);
  expect('deal 3', await p(ann, `${me}/business/deals`, { brand_name: 'Q', title: 'Lead', currency: 'USD' }), 201);
  expect('deal 4', await p(ann, `${me}/business/deals`, { brand_name: 'R', title: 'Lead', currency: 'USD' }), 201);
  check('free plan deal limit', code(await p(ann, `${me}/business/deals`, { brand_name: 'S', title: 'Lead', currency: 'USD' })) === 'LIMIT');

  // ---- invoice lifecycle ----
  const inv = expect('invoice', await p(ann, `${me}/business/invoices`, { deal_id: d1.id, lines: [{ description: 'Integration', qty: 1, unit: '1500.50' }, { description: 'Extra cut', qty: 2, unit: '100' }], tax_label: 'GST', tax_percent: 18, due_on: '2026-11-01' }), 201);
  check('numbered, totals exact, client and currency from the deal', inv.number === 'INV-0001' && inv.subtotal_minor === 170_050 && inv.tax_minor === Math.round(170_050 * 0.18) && inv.total_minor === inv.subtotal_minor + inv.tax_minor && inv.client_name === 'Acme' && inv.currency === 'USD' && inv.status === 'draft');
  check('seller details are frozen onto the invoice', inv.seller.legal_name === 'Ann Studio');
  check('payment against a draft refused', code(await p(ann, `${me}/business/payments`, { invoice_id: inv.id, amount: '10' })) === 'CONFLICT');
  const upd = expect('draft can change', await p(ann, `${me}/business/invoices/${inv.id}`, { lines: [{ description: 'Integration', qty: 1, unit: '1500.50' }], tax_percent: 0 }), 200);
  check('totals recomputed', upd.total_minor === 150_050 && upd.number === 'INV-0001');
  expect('send', await p(ann, `${me}/business/invoices/${inv.id}/status`, { status: 'sent' }), 200);
  check('deal moved to invoiced', (await g(ann, `${me}/business/deals`)).data.items.find((d) => d.id === d1.id).status === 'invoiced');
  check('sent invoice cannot be edited', code(await p(ann, `${me}/business/invoices/${inv.id}`, { lines: [{ description: 'x', qty: 1, unit: '1' }] })) === 'CONFLICT');
  check('currency must match the deal', (await p(ann, `${me}/business/invoices`, { deal_id: d1.id, currency: 'EUR', lines: [{ description: 'x', qty: 1, unit: '1' }] })).status === 400);
  // Concurrent invoices never share a number.
  const racers = await Promise.all([1, 2, 3].map(() => p(ann, `${me}/business/invoices`, { client_name: 'Rush', currency: 'USD', lines: [{ description: 'x', qty: 1, unit: '5' }] })));
  check('unique numbers under a race', new Set(racers.map((r) => r.data.number)).size === 3 && racers.every((r) => r.status === 201));

  // ---- payments ----
  check('future-dated payment refused', (await p(ann, `${me}/business/payments`, { invoice_id: inv.id, amount: '10', received_on: '2999-01-01' })).status === 400);
  check('wrong currency refused', (await p(ann, `${me}/business/payments`, { invoice_id: inv.id, amount: '10', currency: 'EUR' })).status === 400);
  check('zero refused', (await p(ann, `${me}/business/payments`, { invoice_id: inv.id, amount: '0' })).status === 400);
  const part = expect('part payment', await p(ann, `${me}/business/payments`, { invoice_id: inv.id, amount: '500', method: 'bank', reference: 'TX1' }), 201);
  check('invoice still sent with the balance', (await g(ann, `${me}/business/invoices/${inv.id}`)).data.due_minor === 100_050 && (await g(ann, `${me}/business/invoices/${inv.id}`)).data.status === 'sent');
  check('cannot void with payments', code(await p(ann, `${me}/business/invoices/${inv.id}/status`, { status: 'void' })) === 'CONFLICT');
  expect('rest of the payment', await p(ann, `${me}/business/payments`, { invoice_id: inv.id, amount: '1000.50' }), 201);
  const paid = (await g(ann, `${me}/business/invoices/${inv.id}`)).data;
  check('invoice paid and deal paid automatically', paid.status === 'paid' && paid.due_minor === 0 && (await g(ann, `${me}/business/deals`)).data.items.find((d) => d.id === d1.id).status === 'paid');
  expect('remove a payment', await p(ann, `${me}/business/payments/${part.id}/remove`), 200);
  check('everything steps back', (await g(ann, `${me}/business/invoices/${inv.id}`)).data.status === 'sent' && (await g(ann, `${me}/business/deals`)).data.items.find((d) => d.id === d1.id).status === 'invoiced');
  expect('pay again', await p(ann, `${me}/business/payments`, { invoice_id: inv.id, amount: '500', received_on: today }), 201);
  check('deal with records cannot be deleted', code(await p(ann, `${me}/business/deals/${d1.id}/remove`)) === 'CONFLICT');
  check('currency of a deal with invoices is locked', code(await p(ann, `${me}/business/deals/${d1.id}`, { currency: 'EUR' })) === 'CONFLICT');

  // ---- report ----
  const rep = (await g(ann, `${me}/business/report`)).data;
  const sr = rep.self_reported;
  check('income is the recorded payments only', sr.income_received.USD.total_minor === 150_050 && !sr.income_received.EUR);
  check('quoted EUR deal is pipeline, not income', sr.pipeline_quoted_not_income.EUR.negotiating === undefined && sr.pipeline_quoted_not_income.EUR.lead === 40_000);
  check('outstanding and overdue from the other invoices', sr.outstanding_invoices.USD === undefined && rep.notes.length === 3);
  check('Baalvion records are a separate section', 'baalvion_recorded' in rep);
  const est = expect('estimate', await p(ann, `${me}/business/estimate`, { typical_views: 20_000, cpm_low: 10, cpm_high: 20 }), 200);
  check('estimate labelled and from the inputs only', est.low_minor === 20_000 && est.high_minor === 40_000 && /not a quote/.test(est.label));
  check('low above high refused', (await p(ann, `${me}/business/estimate`, { typical_views: 1, cpm_low: 9, cpm_high: 1 })).status === 400);

  // ---- privacy between creators ----
  check('bob sees none of ann\'s records', (await g(bob, `${me}/business/deals`)).data.items.length === 0 && (await g(bob, `${me}/business/invoices`)).data.length === 0 && (await g(bob, `${me}/business/payments`)).data.length === 0);
  check('bob cannot read, change, void or pay ann\'s things', (await Promise.all([g(bob, `${me}/business/invoices/${inv.id}`), p(bob, `${me}/business/invoices/${inv.id}/status`, { status: 'void' }), p(bob, `${me}/business/deals/${d1.id}`, { title: 'x' }), p(bob, `${me}/business/payments/${part.id}/remove`), p(bob, `${me}/business/payments`, { invoice_id: inv.id, amount: '1' }), p(bob, `${me}/business/invoices`, { deal_id: d1.id, currency: 'USD', lines: [{ description: 'x', qty: 1, unit: '1' }] })])).every((r) => r.status === 404 || r.status === 409));
  check('anonymous refused', (await call(null, 'GET', `${me}/business/report`)).status === 401);
  check('bob\'s report is empty', Object.keys((await g(bob, `${me}/business/report`)).data.self_reported.income_received).length === 0);

  // ---- Baalvion Media collaborations (the existing marketplace) are imported, not copied ----
  check('no network profile: nothing to import, with an explanation', (await g(fred, `${me}/business/baalvion-collaborations`)).data.linked === false);
  const creator = await db.MediaCreator.create({ user_id: 'fred', display_name: 'Fred', email: 'f@example.com', channel_url: 'https://youtube.com/@fred', status: 'active' });
  const brand = await db.MediaBrand.create({ user_id: 'brandco', company_name: 'BrandCo', website: 'https://brandco.example', contact_name: 'B', email: 'b@example.com', status: 'approved' });
  const brief = await db.MediaBrief.create({ brand_id: brand.id, title: 'Unboxing', goals: 'g', deliverables: 'd', usage_rights: 'u', cancellation_terms: 'c', budget: 900, currency: 'USD', deadline: '2027-01-15', status: 'approved' });
  const accepted = await db.MediaInvite.create({ brief_id: brief.id, creator_id: creator.id, fee: 450, status: 'accepted' });
  const brief2 = await db.MediaBrief.create({ brand_id: brand.id, title: 'Other', goals: 'g', deliverables: 'd', usage_rights: 'u', cancellation_terms: 'c', budget: 900, currency: 'USD', deadline: '2027-01-15', status: 'approved' });
  const pending = await db.MediaInvite.create({ brief_id: brief2.id, creator_id: creator.id, fee: 100, status: 'invited' });
  const list = (await g(fred, `${me}/business/baalvion-collaborations`)).data;
  check('only accepted collaborations are offered', list.linked && list.items.length === 1 && list.items[0].brand === 'BrandCo' && list.items[0].imported === false);
  const imp = expect('import', await p(fred, `${me}/business/deals/import`, { invite_id: accepted.id }), 201);
  check('imported with the real fee, brand and deadline', imp.fee_minor === 45_000 && imp.brand_name === 'BrandCo' && imp.source === 'baalvion_media' && imp.status === 'agreed' && imp.due_on === '2027-01-15');
  check('not twice', code(await p(fred, `${me}/business/deals/import`, { invite_id: accepted.id })) === 'CONFLICT');
  check('not an unaccepted invite', (await p(fred, `${me}/business/deals/import`, { invite_id: pending.id })).status === 404);
  check('not someone else\'s invite', (await p(ann, `${me}/business/deals/import`, { invite_id: accepted.id })).status === 404);
  await db.MediaEarning.create({ creator_id: creator.id, source: 'brand', reference: 'R1', currency: 'USD', gross_minor: 50_000, commission_bps: 2000, commission_minor: 10_000, net_minor: 40_000, created_by: 'staff' });
  const frep = (await g(fred, `${me}/business/report`)).data;
  check('Baalvion-recorded earnings appear only in their own section', frep.baalvion_recorded.earnings.USD.unpaid_minor === 40_000 && Object.keys(frep.self_reported.income_received).length === 0);

  // ---- media kit ----
  const kitBody = { handle: 'ann-studio', display_name: 'Ann Studio', tagline: 'DIY and gadgets', bio: 'I make videos.', country: 'IN', languages: ['en', 'hi'], categories: ['tech', 'diy'], availability: 'open', links: [{ label: 'YouTube', url: 'https://youtube.com/@ann' }], past_work: [{ brand: 'Acme', note: 'Launch video' }], rates: [{ label: 'Integration', amount: '800', currency: 'USD' }] };
  check('kit: bad handles', (await Promise.all(['ab', 'Admin', 'admin', 'has space', 'a--b'].map((handle) => p(ann, `${me}/kit`, { ...kitBody, handle })))).every((r) => r.status === 400));
  check('kit: http link refused', (await p(ann, `${me}/kit`, { ...kitBody, links: [{ label: 'x', url: 'http://insecure.example' }] })).status === 400);
  check('kit: javascript link refused', (await p(ann, `${me}/kit`, { ...kitBody, links: [{ label: 'x', url: 'javascript:alert(1)' }] })).status === 400);
  check('kit: someone else\'s channel refused', (await p(ann, `${me}/kit`, { ...kitBody, show_connections: [999999] })).status === 400);
  expect('kit saved', await p(ann, `${me}/kit`, kitBody), 201);
  check('kit: private until published', (await anon('GET', `${pub}/kits/ann-studio`, undefined, 200)).status === 404);
  check('handle taken', code(await p(bob, `${me}/kit`, { ...kitBody, display_name: 'Bob' })) === 'CONFLICT');
  expect('publish', await p(ann, `${me}/kit/publish`, { published: true }), 200);
  const view = expect('public kit, no sign-in', await anon('GET', `${pub}/kits/ann-studio`, undefined, 201), 200);
  const text = JSON.stringify(view);
  check('public kit shows what was chosen', view.display_name === 'Ann Studio' && view.rates[0].amount_minor === 80_000 && view.past_work[0].declared_by_creator === true);
  check('public kit never leaks the owner id, email, revenue or deals', !text.includes('"ann"') && !/user_id|email|revenue|Launch video"?,"title/.test(text) && !text.includes('1500'));
  check('public kit says it is unverified', view.notes.some((x) => /not verified/.test(x)));
  check('unknown kit', (await anon('GET', `${pub}/kits/nobody-here`, undefined, 202)).status === 404);

  // ---- enquiries: open to anyone, so abuse controls matter ----
  const good = { name: 'Priya', email: 'priya@brand.example', company: 'BrandX', message: 'We would love to sponsor a video about your desk setup next month.', budget_note: 'USD 1000' };
  check('too short', (await anon('POST', `${pub}/kits/ann-studio/enquiries`, { ...good, message: 'hi' }, 210)).status === 400);
  check('bad email', (await anon('POST', `${pub}/kits/ann-studio/enquiries`, { ...good, email: 'nope' }, 210)).status === 400);
  check('markup refused', (await anon('POST', `${pub}/kits/ann-studio/enquiries`, { ...good, message: '<script>alert(1)</script> padding padding' }, 210)).status === 400);
  check('hidden field filled means a bot', (await anon('POST', `${pub}/kits/ann-studio/enquiries`, { ...good, website: 'http://spam.example' }, 210)).status === 400);
  expect('enquiry', await anon('POST', `${pub}/kits/ann-studio/enquiries`, good, 211), 201);
  expect('second from the same connection', await anon('POST', `${pub}/kits/ann-studio/enquiries`, good, 211), 201);
  check('third to the same creator from one connection is refused', code(await anon('POST', `${pub}/kits/ann-studio/enquiries`, good, 211)) === 'RATE_LIMITED');
  check('draft or unknown kit takes no enquiries', (await anon('POST', `${pub}/kits/nobody-here/enquiries`, good, 212)).status === 404);
  const inbox = (await g(ann, `${me}/kit/enquiries`)).data;
  check('owner sees them, with the unverified warning', inbox.items.length === 2 && inbox.items[0].status === 'new' && /not verified/.test(inbox.note));
  check('bob cannot see ann\'s inbox', (await g(bob, `${me}/kit/enquiries`)).data.items.length === 0 && (await p(bob, `${me}/kit/enquiries/${inbox.items[0].id}/status`, { status: 'spam' })).status === 404);
  await db.MediaResearchDeal.destroy({ where: { user_id: 'ann', brand_name: 'R' } }); // make room under the free limit
  const fromEnq = expect('to deal', await p(ann, `${me}/kit/enquiries/${inbox.items[0].id}/deal`), 201);
  check('lead made with the sender noted as unverified', fromEnq.status === 'lead' && fromEnq.source === 'kit_enquiry' && /not verified/.test(fromEnq.notes) && fromEnq.brand_name === 'BrandX');
  check('only once', code(await p(ann, `${me}/kit/enquiries/${inbox.items[0].id}/deal`)) === 'CONFLICT');
  expect('mark spam', await p(ann, `${me}/kit/enquiries/${inbox.items[1].id}/status`, { status: 'spam' }), 200);
  expect('closed to new work', await p(ann, `${me}/kit`, { ...kitBody, availability: 'closed' }), 200);
  check('closed kit takes no enquiries', code(await anon('POST', `${pub}/kits/ann-studio/enquiries`, good, 213)) === 'CONFLICT');
  expect('unpublish', await p(ann, `${me}/kit/publish`, { published: false }), 200);
  check('unpublished kit disappears', (await anon('GET', `${pub}/kits/ann-studio`, undefined, 214)).status === 404);

  // ---- export and erase ----
  ann.ip = ++n; // the sign-in routes allow 60 calls a minute per connection

  const ex = (await g(ann, `${me}/export`)).data.creator_business;
  check('export has deals, invoices, payments, kit, enquiries and no addresses of senders hidden fields', ex.deals.length >= 4 && ex.invoices.length >= 4 && ex.payments.length >= 1 && ex.media_kit.handle === 'ann-studio' && ex.kit_enquiries.length === 2 && !JSON.stringify(ex).includes('ip_hash'));
  expect('erase', await p(ann, `${me}/erase`), 200);
  check('all gone', (await db.MediaResearchDeal.count({ where: { user_id: 'ann' } })) + (await db.MediaResearchInvoice.count({ where: { user_id: 'ann' } })) + (await db.MediaResearchPayment.count({ where: { user_id: 'ann' } })) + (await db.MediaResearchKit.count({ where: { user_id: 'ann' } })) + (await db.MediaResearchKitEnquiry.count({ where: { kit_user_id: 'ann' } })) + (await db.MediaResearchBusiness.count({ where: { user_id: 'ann' } })) === 0);
  check('handle is free again', (await p(bob, `${me}/kit`, { ...kitBody, display_name: 'Bob' })).status === 201);
  check('fred\'s Baalvion Media records are untouched by erase', (await db.MediaInvite.count({ where: { id: accepted.id } })) === 1);
  done(); await db.sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });
