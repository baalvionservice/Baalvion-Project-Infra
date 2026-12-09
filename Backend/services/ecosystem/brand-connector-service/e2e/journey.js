const { token, call, expect, check, done } = require('./lib');
(async () => {
  const boss = token('boss', ['super_admin']);
  const owner = token('someowner', ['owner']);
  const cr = token('c1'); const br = token('b1'); const other = token('c2');
  const staff = {};
  for (const [id, role] of [['cm', 'creator_manager'], ['bp', 'brand_partnerships'], ['rs', 'rights_specialist'], ['fm', 'finance_maker'], ['fa', 'finance_approver'], ['lc', 'legal_compliance'], ['cs', 'creator_support'], ['au', 'auditor']]) {
    expect(`add ${role}`, await call(boss, 'POST', '/staff', { user_id: id, display_name: role, role }), 201);
    staff[id] = token(id);
  }
  expect('owner is not admin', await call(owner, 'GET', '/staff'), 403);
  expect('no token', await call(null, 'GET', '/media/staff/brands'), 401);

  // public forms
  const enq = expect('apply', await call(null, 'POST', '/enquiries/public', { type: 'membership', name: 'Cre One', email: 'c1@example.com', channel_url: 'https://example.com/c1', consent: true }), 201);
  expect('approve application', await call(staff.cm, 'PATCH', `/enquiries/${enq.id}`, { status: 'approved' }), 200);

  // creator
  expect('creator profile', await call(cr, 'PUT', '/media-creators/me', { display_name: 'Cre One', email: 'c1@example.com', channel_url: 'https://example.com/c1', niche: 'Gaming', country: 'IN', listed_consent: true }), 200);
  const creators = expect('staff creators', await call(staff.cm, 'GET', '/media-creators'), 200);
  const list = Array.isArray(creators) ? creators : creators.items;
  const cid = list.find((c) => c.user_id === 'c1').id;
  for (const status of ['screening', 'approved', 'onboarding', 'active']) expect(`creator ${status}`, await call(staff.cm, 'PATCH', `/media-creators/${cid}`, { status }), 200);

  // brand
  expect('brand save', await call(br, 'PUT', '/media/brand/me', { company_name: 'Brand One', website: 'https://example.com', contact_name: 'Bee', email: 'b1@example.com' }), 201);
  expect('unverified search', await call(br, 'GET', '/media/brand/creators'), 403);
  const brands = expect('staff brands', await call(staff.bp, 'GET', '/media/staff/brands'), 200);
  const bid = (Array.isArray(brands) ? brands : brands.items)[0].id;
  expect('verify brand', await call(staff.bp, 'PATCH', `/media/staff/brands/${bid}`, { status: 'verified' }), 200);
  const found = expect('search', await call(br, 'GET', '/media/brand/creators'), 200);
  check('creator is discoverable without email', (found.items || found).some((c) => c.id === cid && !c.email));
  const brief = expect('brief', await call(br, 'POST', '/media/brand/briefs', { title: 'Launch campaign', goals: 'Reach new players', deliverables: 'One video review', usage_rights: 'Organic only, 6 months', cancellation_terms: 'Seven days notice', budget: '50000', currency: 'INR', deadline: '2027-12-31' }), 201);
  expect('approve brief', await call(staff.bp, 'PATCH', `/media/staff/briefs/${brief.id}`, { status: 'approved' }), 200);
  const invite = expect('invite', await call(br, 'POST', `/media/brand/briefs/${brief.id}/invites`, { creator_id: cid, fee: '20000' }), 201);
  expect('creator invites', await call(cr, 'GET', '/media/creator/invites'), 200);
  expect('stranger cannot accept', await call(other, 'PATCH', `/media/creator/invites/${invite.id}`, { status: 'accepted' }), 404);
  expect('accept', await call(cr, 'PATCH', `/media/creator/invites/${invite.id}`, { status: 'accepted' }), 200);
  const work = expect('submit work', await call(cr, 'POST', `/media/creator/invites/${invite.id}/deliverables`, { link: 'https://example.com/video', disclosure_confirmed: true }), 201);
  expect('brand approves work', await call(br, 'PATCH', `/media/brand/deliverables/${work.id}`, { status: 'approved' }), 200);

  // support
  const ticket = expect('ticket', await call(cr, 'POST', '/media/tickets', { email: 'c1@example.com', subject: 'Payment question', category: 'payment', body: 'When am I paid?' }), 201);
  expect('reply', await call(staff.cs, 'PATCH', `/media/staff/tickets/${ticket.id}`, { reply: 'After the brand pays.' }), 200);

  // channel, contract, rights
  const ch = expect('channel', await call(cr, 'POST', '/media/creator/channels', { platform: 'youtube', external_id: 'UCone', url: 'https://example.com/ch' }), 201);
  expect('link unverified refused', await call(staff.cm, 'PATCH', `/media/staff/channels/${ch.id}`, { network_status: 'linked' }), 409);
  expect('verify+invite', await call(staff.cm, 'PATCH', `/media/staff/channels/${ch.id}`, { verified: true, revenue_share_bps: 3000, network_status: 'invited' }), 200);
  expect('linked', await call(staff.cm, 'PATCH', `/media/staff/channels/${ch.id}`, { network_status: 'linked' }), 200);
  const contract = expect('contract', await call(staff.lc, 'POST', '/media/staff/contracts', { creator_id: cid, title: 'Network agreement', body: 'Test wording long enough to satisfy the fifty character minimum length.' }), 201);
  expect('send contract', await call(staff.lc, 'PATCH', `/media/staff/contracts/${contract.id}`, { status: 'sent' }), 200);
  expect('accept contract', await call(cr, 'PATCH', `/media/creator/contracts/${contract.id}`, { status: 'accepted', name: 'Cre One', content_hash: contract.content_hash }), 200);
  const cse = expect('case', await call(cr, 'POST', '/media/creator/cases', { kind: 'claim_release', content_url: 'https://example.com/v', description: 'Please release this claim' }), 201);
  expect('case step', await call(staff.rs, 'PATCH', `/media/staff/cases/${cse.id}`, { status: 'under_review' }), 200);

  // money
  expect('import', await call(staff.fm, 'POST', '/media/staff/earnings/import', { period: '2026-10', currency: 'USD', csv: 'UCone,100.00', dry_run: false }), 201);
  expect('blocked before money', await call(staff.fm, 'POST', '/media/staff/payouts', { currency: 'USD' }), 409);
  expect('maker cannot record receipt', await call(staff.fm, 'POST', '/media/staff/receipts', { period: '2026-10', currency: 'USD', amount: '100', bank_reference: 'XREF1' }), 403);
  expect('receipt', await call(staff.fa, 'POST', '/media/staff/receipts', { period: '2026-10', currency: 'USD', amount: '100.00', bank_reference: 'XREF1' }), 201);
  const batch = expect('prepare', await call(staff.fm, 'POST', '/media/staff/payouts', { currency: 'USD' }), 201);
  expect('maker cannot approve', await call(staff.fm, 'PATCH', `/media/staff/payouts/${batch.id}`, { status: 'approved' }), 403);
  expect('approve', await call(staff.fa, 'PATCH', `/media/staff/payouts/${batch.id}`, { status: 'approved' }), 200);
  expect('paid', await call(staff.fa, 'POST', `/media/staff/payouts/${batch.id}/paid`, { payment_reference: 'BANK-1' }), 200);
  const earnings = expect('statement', await call(cr, 'GET', '/media/creator/earnings'), 200);
  check('creator sees 70 paid', Number(earnings[0].net_minor) === 7000 && earnings[0].paid);

  // documents + privacy
  const doc = expect('upload', await call(cr, 'POST', '/media/documents?kind=identity&name=id.pdf', Buffer.from('%PDF-1.4 test'), { 'Content-Type': 'application/pdf' }), 201);
  const file = await call(staff.lc, 'GET', `/media/staff/documents/${doc.id}`);
  check('document round trip', file.status === 200 && file.data.toString() === '%PDF-1.4 test');
  expect('support cannot open documents', await call(staff.cs, 'GET', `/media/staff/documents/${doc.id}`), 403);
  expect('export', await call(cr, 'GET', '/media/account/export'), 200);
  expect('deletion', await call(cr, 'POST', '/media/account/deletion', { email: 'c1@example.com' }), 201);
  expect('privacy queue', await call(staff.lc, 'GET', '/media/staff/privacy'), 200);

  // read-only and system
  for (const url of ['/media/staff/contracts', '/media/staff/channels', '/media/staff/payouts', '/media/staff/reports', '/staff/audit']) expect(`auditor ${url}`, await call(staff.au, 'GET', url), 200);
  expect('auditor cannot change', await call(staff.au, 'PATCH', `/media/staff/channels/${ch.id}`, { network_status: 'released' }), 403);
  for (const url of ['/media/staff/health', '/media/staff/outbox', '/media/staff/assets', '/media/staff/cases', '/media/staff/receipts', '/media/staff/creator-options', '/media/staff/tickets']) expect(`super ${url}`, await call(boss, 'GET', url), 200);
  done();
})().catch((e) => { console.log('CRASH', e.stack.slice(0, 600)); process.exit(1); });
