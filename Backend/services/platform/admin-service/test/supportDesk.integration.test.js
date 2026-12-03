'use strict';
// Integration tests for the multi-brand support desk against a REAL Postgres.
//
//   SUPPORT_TEST_DATABASE_URL=postgres://support_test_app:support_test_pw@127.0.0.1:55432/bv_support_test \
//     node --test test/supportDesk.integration.test.js
//
// The database name MUST start with "bv_support_test": the suite drops and recreates the
// `admin` and `auth` schemas in it. Connect as a NON-superuser (as production does) so that
// migration 006's FORCE ROW LEVEL SECURITY on admin.support_tickets is actually enforced —
// a superuser would silently bypass it and hide a broken policy. Skipped when no URL is set.
//
// Fixtures (site ids a/b/c, hosts *.test, addresses *.test) exist only in this file.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DB_URL = process.env.SUPPORT_TEST_DATABASE_URL;
const SKIP = !DB_URL ? 'set SUPPORT_TEST_DATABASE_URL to run' : (/\/bv_support_test[^/]*$/.test(DB_URL) ? false : 'refusing: database name must start with bv_support_test');

process.env.SUPPORT_TOKEN_SECRET = 'test-token-secret-0123456789-abcdefghij';
process.env.SUPPORT_INBOUND_SECRET = 'test-inbound-secret-0123456789-abcdefgh';

const stub = (rel, exports) => { const p = require.resolve(rel); require.cache[p] = { id: p, filename: p, loaded: true, exports }; };
const mails = [];
let sesSeq = 0;
const noop = () => {};
stub('../utils/logger', { info: noop, warn: (...a) => { if (process.env.SUPPORT_TEST_VERBOSE) console.error('WARN', JSON.stringify(a)); }, error: noop, debug: noop });
stub('../utils/eventBus', { publish: async () => {} });
stub('../utils/mailer', {
    sendMail: async () => ({}), sendMailSafe: async () => ({}),
    sendSupportMailSafe: async (m) => { mails.push(m); return { delivered: true, messageId: `<ses-${++sesSeq}@test>` }; },
});

let sequelize; let Sequelize;
let svc; let access; let sitesSvc; let intake; let inbound; let agents; let reports; let privacy;
const SITES = {
    'site-a': { id: 'site-a', name: 'Brand A', domains: ['a.test'] },
    'site-b': { id: 'site-b', name: 'Brand B', domains: ['b.test'] },
    'site-c': { id: 'site-c', name: 'Brand C', domains: ['c.test'] },
};
const registry = {
    siteForHost: (h) => Object.values(SITES).find((s) => s.domains.includes(String(h).toLowerCase())) || null,
    siteById: (id) => SITES[id] || null,
    allSites: () => Object.values(SITES),
};

const uid = (() => { let n = 1000; return () => String(++n); })(); // account ids as auth-service issues them
const req = (host, body = {}, extra = {}) => ({ headers: { origin: `https://${host}`, ...(extra.headers || {}) }, body, params: extra.params || {}, query: {} });
const raw = (sql, bind = []) => svc.tx((q) => q(sql, bind));
let emailSeq = 0;
const newEmail = () => `cust${++emailSeq}@customer.test`;

async function makeStaff(role, { siteIds = [], all = false, email } = {}) {
    const id = uid();
    const em = email || `${role}-${id.slice(-4)}@staff.test`;
    await sequelize.query('INSERT INTO auth.users (id, email, full_name) VALUES ($1,$2,$3)', { bind: [id, em, role] });
    await sequelize.query('INSERT INTO admin.support_agents (user_id, email, display_name, role, all_sites) VALUES ($1,$2,$3,$4,$5)', { bind: [id, em, role, role, all] });
    for (const s of siteIds) await sequelize.query('INSERT INTO admin.support_agent_sites (user_id, site_id) VALUES ($1,$2)', { bind: [id, s] });
    const acc = access.buildAccess({ userId: id, roles: [] }, await access.loadAgent(id));
    acc.label = em;
    return acc;
}
const platform = () => { const a = access.buildAccess({ userId: uid(), roles: ['platform_admin'] }, null); a.label = 'platform'; return a; };

async function newTicket(host, over = {}) {
    const email = over.email || newEmail();
    const r = await intake.createPublicTicket(req(host, { name: 'Cust', email, subject: over.subject || 'Help', message: over.message || 'Please help', category: over.category || 'technical' }));
    return { ...r, email };
}
/** The token a customer only gets by opening the link we email to their address. */
const mailboxToken = (id, epoch = 0) => require('../service/supportMail').ticketToken(id, epoch, Date.now(), 'mailbox');
const rejects = async (p, code, status) => {
    await assert.rejects(p, (e) => { if (code) assert.equal(e.code, code); if (status) assert.equal(e.statusCode, status); return true; });
};

test.before(async () => {
    if (SKIP) return;
    ({ Sequelize } = require('sequelize'));
    sequelize = new Sequelize(DB_URL, { logging: false });
    stub('../models', { sequelize, Sequelize });
    await sequelize.query('DROP SCHEMA IF EXISTS admin CASCADE; DROP SCHEMA IF EXISTS auth CASCADE; CREATE SCHEMA auth;');
    await sequelize.query(`
        CREATE TABLE auth.users (id bigint PRIMARY KEY, email text UNIQUE NOT NULL, full_name text, created_at timestamptz DEFAULT now());
        CREATE TABLE auth.sessions (user_id bigint, last_seen_at timestamptz);
        CREATE TABLE auth.audit_logs (id bigserial PRIMARY KEY, user_id bigint, action text, resource_type text, resource_id text, metadata jsonb, ip_address text, created_at timestamptz DEFAULT now());`);
    svc = require('../service/supportService');
    access = require('../service/supportAccess');
    sitesSvc = require('../service/supportSites');
    sitesSvc._setSitesForTest(registry);
    intake = require('../service/supportIntake');
    inbound = require('../service/supportInbound');
    agents = require('../service/supportAgents');
    reports = require('../service/supportReports');
    privacy = require('../service/supportPrivacy');
    // The service no longer migrates: apply the schema exactly as an operator would.
    const { Client } = require('pg');
    const migrate = require('../scripts/migrateSupport');
    const mc = new Client({ connectionString: DB_URL });
    await mc.connect();
    try { await migrate.apply(mc); } finally { await mc.end(); }
    await svc.ensureSchema(); // now only a CHECK: passes because the schema is complete
    // Production RLS for tickets, taken verbatim from migration 006.
    const m006 = fs.readFileSync(path.join(__dirname, '..', 'migrations', '006_rls_tenant_isolation.sql'), 'utf8');
    const block = m006.split(/\n\s*\n/).find((b) => b.includes('"support_tickets"') && b.includes('CREATE POLICY'));
    assert.ok(block, 'could not find the support_tickets RLS block in migration 006');
    await sequelize.query(block);
    for (const s of ['site-a', 'site-b']) {
        await sitesSvc.updateSettings(s, { enabled: true, supportEmail: `help@${SITES[s].domains[0]}` }, null);
    }
    // site-c is registered but its desk is NOT enabled.
    await sitesSvc.updateSettings('site-c', { enabled: false, supportEmail: 'help@c.test' }, null);
});
test.after(async () => { if (sequelize) await sequelize.close(); });

const T = (name, fn) => test(name, { skip: SKIP }, fn);

// ─────────────────────────────── environment sanity ───────────────────────────────
T('the test role is not a superuser and RLS on support_tickets really is enforced', async () => {
    const [u] = await sequelize.query('SELECT rolsuper FROM pg_roles WHERE rolname = current_user', { type: 'SELECT' });
    assert.equal(u.rolsuper, false, 'run the suite as a non-superuser');
    const [c] = await sequelize.query("SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid = 'admin.support_tickets'::regclass", { type: 'SELECT' });
    assert.equal(c.relrowsecurity && c.relforcerowsecurity, true);
    // Without the declared scope the table looks empty to this role — i.e. RLS is live, and
    // the service's tx() helper is what makes the desk work.
    await newTicket('a.test');
    const [{ n }] = await sequelize.query('SELECT COUNT(*)::int AS n FROM admin.support_tickets', { type: 'SELECT' });
    assert.equal(n, 0, 'a bare query (no tenant scope) must see nothing');
    const [{ n: n2 }] = await raw('SELECT COUNT(*)::int AS n FROM admin.support_tickets');
    assert.ok(n2 >= 1);
});

T('identity: account ids are what auth-service issues (integers), end to end', async () => {
    const auth = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'identity', 'auth-service', 'migrations', '001_auth_schema.sql'), 'utf8');
    assert.match(auth, /CREATE TABLE IF NOT EXISTS auth\.users \(\s+id\s+BIGSERIAL/, 'the stand-in auth tables in this file assume integer ids');
    const admin = platform();
    await sitesSvc.updateSettings('site-a', { enabled: true, supportEmail: 'help@a.test' }, admin.userId);
    const id = uid(); const email = `by-id-${id}@staff.test`;
    await sequelize.query('INSERT INTO auth.users (id, email, full_name) VALUES ($1,$2,$3)', { bind: [id, email, 'By Id'] });
    const granted = await agents.upsertAgent(admin, { userId: id, role: 'support_agent', siteIds: ['site-a'] }, '1.1.1.1');
    assert.equal(granted.userId, id);
    await rejects(agents.upsertAgent(admin, { userId: "1 OR 1=1", role: 'support_agent', siteIds: ['site-a'] }, '1.1.1.1'), 'VALIDATION_ERROR', 400);
    await rejects(agents.setAgentStatus(admin, 'abc', 'suspended'), 'NOT_FOUND', 404);
    await rejects(svc.getCustomerTimeline(admin, 'abc'), 'NOT_FOUND', 404);
});

T('input: address checks accept real shapes and stay fast on hostile ones', async () => {
    const { looksLikeEmail } = require('../utils/emailShape');
    for (const ok of ['a@b.co', 'first.last+tag@sub.example.org', "o'neil@x.io"]) assert.equal(looksLikeEmail(ok), true, ok);
    for (const bad of ['', 'a@b', 'a b@c.de', 'a@@b.co', 'a@b..co', 'a@.co', '<a@b.co>', null]) assert.equal(looksLikeEmail(bad), false, String(bad));
    const t0 = Date.now();
    looksLikeEmail('a@' + '!.'.repeat(100000));
    assert.ok(Date.now() - t0 < 200);
});

// ─────────────────────────────── domain identification ───────────────────────────────
T('domain: ticket is filed under the brand of the request ORIGIN, never a body field', async () => {
    const r = await intake.createPublicTicket(req('a.test', { name: 'x', email: newEmail(), subject: 's', message: 'm', siteHost: 'b.test', siteId: 'site-b' }));
    const [t] = await raw('SELECT site_id, source_host FROM admin.support_tickets WHERE ticket_number = $1', [r.ticketNumber]);
    assert.equal(t.site_id, 'site-a');
    assert.equal(t.source_host, 'a.test');
});
T('domain: unregistered origin is rejected, not defaulted', async () => {
    await rejects(intake.createPublicTicket(req('evil.example', { email: newEmail(), subject: 's', message: 'm' })), 'UNKNOWN_SITE', 400);
    await rejects(intake.createPublicTicket({ headers: {}, body: { email: newEmail(), subject: 's', message: 'm' } }), 'UNKNOWN_SITE', 400);
});
T('domain: registered site whose desk is switched off takes no tickets', async () => {
    await rejects(intake.createPublicTicket(req('c.test', { email: newEmail(), subject: 's', message: 'm' })), 'SUPPORT_DISABLED', 403);
});
T('domain: server-to-server caller may pass siteHost, still only if registered', async () => {
    const r = await intake.createPublicTicket({ headers: {}, body: { siteHost: 'b.test', email: newEmail(), subject: 's', message: 'm' } });
    const [t] = await raw('SELECT site_id FROM admin.support_tickets WHERE ticket_number = $1', [r.ticketNumber]);
    assert.equal(t.site_id, 'site-b');
});
T('domain: input validation (email, subject, message, size)', async () => {
    const bad = (b) => rejects(intake.createPublicTicket(req('a.test', b)), 'VALIDATION_ERROR', 400);
    await bad({ email: 'nope', subject: 's', message: 'm' });
    await bad({ email: newEmail(), subject: '', message: 'm' });
    await bad({ email: newEmail(), subject: 's', message: '' });
    await bad({ email: newEmail(), subject: 's', message: 'x'.repeat(20001) });
});
T('abuse: honeypot creates nothing; per-address hourly ceiling applies', async () => {
    const [{ n: before }] = await raw('SELECT COUNT(*)::int AS n FROM admin.support_tickets');
    const r = await intake.createPublicTicket(req('a.test', { email: newEmail(), subject: 's', message: 'm', website: 'http://spam' }));
    assert.equal(r.ticketNumber, null);
    const [{ n: after }] = await raw('SELECT COUNT(*)::int AS n FROM admin.support_tickets');
    assert.equal(after, before);
    const email = newEmail();
    for (let i = 0; i < 5; i++) await intake.createPublicTicket(req('a.test', { email, subject: `s${i}`, message: 'm' }));
    await rejects(intake.createPublicTicket(req('a.test', { email, subject: 'six', message: 'm' })), 'RATE_LIMITED', 429);
    // the ceiling counts every brand: the same address cannot be flooded by switching websites
    await rejects(intake.createPublicTicket(req('b.test', { email, subject: 'other brand', message: 'm' })), 'RATE_LIMITED', 429);
});

// ─────────────────────────────── customer access isolation ───────────────────────────────
T('customer: token + own brand reads the ticket; staff identity and internal notes are hidden', async () => {
    const t = await newTicket('a.test');
    const acc = await makeStaff('support_agent', { siteIds: ['site-a'] });
    const row = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0];
    await svc.addMessage(acc, row.id, { body: 'INTERNAL-SECRET-NOTE', isInternal: true });
    await svc.addMessage(acc, row.id, { body: 'public reply' }, '1.1.1.1');
    const view = await intake.getPublicTicket(req('a.test', {}, { params: { number: t.ticketNumber }, headers: { authorization: 'SupportToken ' + mailboxToken(t.ticketId) } }));
    const blob = JSON.stringify(view);
    assert.ok(!blob.includes('INTERNAL-SECRET-NOTE'));
    assert.ok(!blob.includes(acc.email) && !blob.includes(acc.userId), 'agent identity must not reach the customer');
    assert.ok(view.messages.some((m) => m.from === 'support' && m.body === 'public reply'));
});
T('customer: wrong token, other brand and unknown number are indistinguishable 404s', async () => {
    const t = await newTicket('a.test');
    const get = (host, number, token) => intake.getPublicTicket(req(host, {}, { params: { number }, headers: { authorization: 'SupportToken ' + token } }));
    await rejects(get('a.test', t.ticketNumber, 'x'.repeat(43)), 'NOT_FOUND', 404);
    await rejects(get('a.test', t.ticketNumber, ''), 'NOT_FOUND', 404);
    await rejects(get('b.test', t.ticketNumber, t.accessToken), 'NOT_FOUND', 404);   // valid token, WRONG brand
    await rejects(get('a.test', 'BV-999999', t.accessToken), 'NOT_FOUND', 404);
    const other = await newTicket('a.test');
    await rejects(get('a.test', t.ticketNumber, other.accessToken), 'NOT_FOUND', 404); // another customer's token
    await get('a.test', t.ticketNumber, t.accessToken);
});
T('customer: reply reopens a pending ticket; closed tickets cannot be replied to', async () => {
    const t = await newTicket('a.test');
    const acc = await makeStaff('support_agent', { siteIds: ['site-a'] });
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    await svc.addMessage(acc, id, { body: 'hello' });
    assert.equal((await svc.getTicket(acc, id, { recordView: false })).status, 'pending');
    const r = (m) => req('a.test', { message: m }, { params: { number: t.ticketNumber }, headers: { authorization: 'SupportToken ' + t.accessToken } });
    await intake.customerReply(r('thanks'));
    assert.equal((await svc.getTicket(acc, id, { recordView: false })).status, 'open');
    await svc.closeTicket(acc, id, 'done');
    await rejects(intake.customerReply(r('again')), 'CONFLICT', 409);
});
T('customer: feedback only after resolution, once, 1-5, and it feeds CSAT', async () => {
    const t = await newTicket('a.test');
    const acc = await makeStaff('support_agent', { siteIds: ['site-a'] });
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const fb = (rating, host = 'a.test') => intake.submitFeedback(req(host, { rating, comment: 'ok' }, { params: { number: t.ticketNumber }, headers: { authorization: 'SupportToken ' + t.accessToken } }));
    await rejects(fb(5), 'CONFLICT', 409);                    // not resolved yet
    await svc.updateTicket(acc, id, { status: 'resolved' });
    await rejects(fb(6), 'VALIDATION_ERROR', 400);
    await rejects(fb(0), 'VALIDATION_ERROR', 400);
    await rejects(fb(3.5), 'VALIDATION_ERROR', 400);
    await rejects(fb(5, 'b.test'), 'NOT_FOUND', 404);         // wrong brand
    await fb(4);
    await rejects(fb(5), 'CONFLICT', 409);                    // once only
    const stats = await svc.getStats(acc);
    assert.ok(stats.csat !== null && stats.csatResponses >= 1);
});
T('customer: a signed-in customer sees only their own tickets', async () => {
    const mine = uid(); const theirs = uid();
    await raw(`INSERT INTO admin.support_tickets (ticket_number, subject, requester_email, requester_email_norm, requester_user_id, site_id)
               VALUES ('BV-900001','mine','m@x.test','m@x.test',$1,'site-a'), ('BV-900002','theirs','t@x.test','t@x.test',$2,'site-a')`, [mine, theirs]);
    const list = await intake.myTickets(mine);
    assert.deepEqual(list.map((x) => x.ticketNumber), ['BV-900001']);
});

// ─────────────────────────────── staff domain isolation ───────────────────────────────
T('isolation: a brand-A agent sees only brand-A tickets everywhere', async () => {
    const a = await newTicket('a.test', { subject: 'A-ONLY' });
    const b = await newTicket('b.test', { subject: 'B-ONLY' });
    const idB = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [b.ticketNumber]))[0].id;
    const agentA = await makeStaff('support_agent', { siteIds: ['site-a'] });

    const list = await svc.listTickets(agentA, { limit: 200 });
    assert.ok(list.items.length > 0);
    assert.ok(list.items.every((t) => t.siteId === 'site-a'), 'list leaked another brand');
    assert.ok(list.items.some((t) => t.ticketNumber === a.ticketNumber));
    assert.ok(!list.items.some((t) => t.ticketNumber === b.ticketNumber));
    // searching for the other brand's data by number or subject finds nothing
    assert.equal((await svc.listTickets(agentA, { search: b.ticketNumber })).total, 0);
    assert.equal((await svc.listTickets(agentA, { search: 'B-ONLY' })).total, 0);
    // asking for the other brand explicitly is refused
    await rejects(svc.listTickets(agentA, { siteId: 'site-b' }), 'FORBIDDEN', 403);
    // every by-id door answers 404
    for (const fn of [
        () => svc.getTicket(agentA, idB), () => svc.listMessages(agentA, idB), () => svc.listActivity(agentA, idB),
        () => svc.addMessage(agentA, idB, { body: 'x' }), () => svc.addMessage(agentA, idB, { body: 'x', isInternal: true }),
        () => svc.updateTicket(agentA, idB, { priority: 'urgent' }), () => svc.escalateTicket(agentA, idB, 'why'),
        () => svc.closeTicket(agentA, idB, 'x'),
    ]) await rejects(fn(), 'NOT_FOUND', 404);
    // and the other brand's ticket was not touched by any of that
    const [t] = await raw('SELECT status, priority, escalation_level FROM admin.support_tickets WHERE id = $1', [idB]);
    assert.deepEqual([t.status, t.priority, t.escalation_level], ['open', 'medium', 0]);
});
T('isolation: stats, reports, CSV and macros are brand-scoped', async () => {
    await newTicket('a.test'); await newTicket('b.test');
    const agentA = await makeStaff('support_lead', { siteIds: ['site-a'] });
    const sum = await reports.summary(agentA, {});
    assert.deepEqual(sum.bySite.map((s) => s.siteId), ['site-a']);
    const all = await reports.summary(platform(), {});
    assert.ok(all.bySite.map((s) => s.siteId).includes('site-b'));
    await rejects(reports.summary(agentA, { siteId: 'site-b' }), 'FORBIDDEN', 403);
    await rejects(reports.exportCsv(await makeStaff('support_agent', { siteIds: ['site-a'] }), {}), 'FORBIDDEN', 403);
    await rejects(reports.exportCsv(await makeStaff('support_readonly', { siteIds: ['site-a'] }), {}), 'FORBIDDEN', 403);
    const csv = await reports.exportCsv(agentA, {});
    assert.ok(csv.includes('site-a') && !csv.includes('site-b'));
    assert.ok(!csv.includes('@customer.test'), 'CSV export must not carry customer contact details');
    const pa = platform();
    await svc.createMacro(pa, { name: 'A macro', body: 'a', siteId: 'site-a' });
    await svc.createMacro(pa, { name: 'B macro', body: 'b', siteId: 'site-b' });
    await svc.createMacro(pa, { name: 'Global macro', body: 'g' });
    const names = (await svc.listMacros(agentA)).map((m) => m.name);
    assert.ok(names.includes('A macro') && names.includes('Global macro') && !names.includes('B macro'));
    await rejects(svc.createMacro(agentA, { name: 'x', body: 'y', siteId: 'site-b' }), 'FORBIDDEN', 403);
    await rejects(svc.createMacro(agentA, { name: 'x', body: 'y' }), 'FORBIDDEN', 403); // global = all-sites staff only
});
T('isolation: no-site agent sees nothing; legacy un-branded rows are all-sites only', async () => {
    await raw(`INSERT INTO admin.support_tickets (ticket_number, subject, requester_email, requester_email_norm) VALUES ('BV-900010','legacy','l@x.test','l@x.test')`);
    const none = await makeStaff('support_agent', { siteIds: [] });
    assert.equal((await svc.listTickets(none, {})).total, 0);
    const scoped = await makeStaff('support_agent', { siteIds: ['site-a', 'site-b'] });
    assert.ok(!(await svc.listTickets(scoped, { search: 'BV-900010' })).items.length);
    const allSites = await makeStaff('support_agent', { all: true });
    assert.equal((await svc.listTickets(allSites, { search: 'BV-900010' })).total, 1);
});
T('isolation: a customer timeline never exposes another brand, nor auth events to scoped staff', async () => {
    const cust = uid(); const em = newEmail();
    await sequelize.query('INSERT INTO auth.users (id, email, full_name) VALUES ($1,$2,$3)', { bind: [cust, em, 'C'] });
    await sequelize.query("INSERT INTO auth.audit_logs (user_id, action, metadata) VALUES ($1, 'user.login', '{}')", { bind: [cust] });
    await raw(`INSERT INTO admin.support_tickets (ticket_number, subject, requester_email, requester_email_norm, requester_user_id, site_id)
               VALUES ('BV-900020','in A',$2,$2,$1,'site-a'),('BV-900021','in B',$2,$2,$1,'site-b')`, [cust, em]);
    const leadA = await makeStaff('support_lead', { siteIds: ['site-a'] });
    const tl = await svc.getCustomerTimeline(leadA, cust);
    assert.deepEqual(tl.tickets.map((t) => t.ticketNumber), ['BV-900020']);
    assert.deepEqual(tl.events, [], 'cross-brand login history is for all-sites staff only');
    const full = await svc.getCustomerTimeline(platform(), cust);
    assert.equal(full.tickets.length, 2);
    assert.ok(full.events.length >= 1);
    const leadC = await makeStaff('support_lead', { siteIds: ['site-c'] });
    await rejects(svc.getCustomerTimeline(leadC, cust), 'NOT_FOUND', 404);
});

// ─────────────────────────────── permissions ───────────────────────────────
T('permissions: read-only staff can look but not act', async () => {
    const t = await newTicket('a.test');
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const ro = await makeStaff('support_readonly', { siteIds: ['site-a'] });
    await svc.getTicket(ro, id); await svc.listMessages(ro, id); await svc.listActivity(ro, id);
    for (const fn of [
        () => svc.addMessage(ro, id, { body: 'x' }), () => svc.addMessage(ro, id, { body: 'x', isInternal: true }),
        () => svc.updateTicket(ro, id, { priority: 'low' }), () => svc.escalateTicket(ro, id, 'r'), () => svc.closeTicket(ro, id, 'r'),
        () => svc.createMacro(ro, { name: 'n', body: 'b', siteId: 'site-a' }),
    ]) await rejects(fn(), 'FORBIDDEN', 403);
});
T('permissions: agents work tickets but cannot assign others, manage macros/staff, see agent reports, or touch privacy', async () => {
    const t = await newTicket('a.test');
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    const other = await makeStaff('support_agent', { siteIds: ['site-a'] });
    await rejects(svc.assignTicket(ag, id, { assigneeId: other.userId }), 'FORBIDDEN', 403);
    const claimed = await svc.updateTicket(ag, id, { assigneeId: ag.userId });          // claiming your own work is allowed
    assert.equal(claimed.assigneeId, ag.userId);
    await rejects(svc.createMacro(ag, { name: 'n', body: 'b', siteId: 'site-a' }), 'FORBIDDEN', 403);
    await rejects(reports.agents(ag, {}), 'FORBIDDEN', 403);
    await rejects(agents.listAgents(ag), 'FORBIDDEN', 403);
    await rejects(privacy.exportCustomer(ag, 'a@b.test'), 'FORBIDDEN', 403);
    await rejects(privacy.eraseCustomer(ag, 'a@b.test', 'reason here'), 'FORBIDDEN', 403);
    await rejects(svc.getCustomerTimeline(ag, uid()), 'FORBIDDEN', 403);
});
T('permissions: leads assign within their brand only; cannot do privacy or staff admin', async () => {
    const t = await newTicket('a.test');
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const lead = await makeStaff('support_lead', { siteIds: ['site-a'] });
    const agA = await makeStaff('support_agent', { siteIds: ['site-a'] });
    const agB = await makeStaff('support_agent', { siteIds: ['site-b'] });
    const suspended = await makeStaff('support_agent', { siteIds: ['site-a'] });
    await sequelize.query("UPDATE admin.support_agents SET status='suspended' WHERE user_id=$1", { bind: [suspended.userId] });
    const readonlyA = await makeStaff('support_readonly', { siteIds: ['site-a'] });
    assert.equal((await svc.assignTicket(lead, id, { assigneeId: agA.userId })).assigneeId, agA.userId);
    await rejects(svc.assignTicket(lead, id, { assigneeId: agB.userId }), 'VALIDATION_ERROR', 400);       // agent of another brand
    await rejects(svc.assignTicket(lead, id, { assigneeId: suspended.userId }), 'VALIDATION_ERROR', 400);
    await rejects(svc.assignTicket(lead, id, { assigneeId: readonlyA.userId }), 'VALIDATION_ERROR', 400);
    await rejects(svc.assignTicket(lead, id, { assigneeId: uid() }), 'VALIDATION_ERROR', 400);
    await rejects(privacy.exportCustomer(lead, 'a@b.test'), 'FORBIDDEN', 403);
    await rejects(agents.upsertAgent(lead, { email: agA.email, role: 'support_agent', siteIds: ['site-a'] }), 'FORBIDDEN', 403);
    await reports.agents(lead, {});
});
T('permissions: requireSupport middleware — platform ok, org owner/admin denied, suspended denied, unknown denied', async () => {
    const run = (auth, perm = 'ticket.read') => new Promise((resolve) => {
        const r = { auth }; access.requireSupport(perm)(r, {}, (err) => resolve({ err, r }));
    });
    assert.ok(!(await run({ userId: uid(), roles: ['platform_admin', 'owner'] })).err);
    // Legacy / look-alike roles never open the desk on their own (see supportAccess.js header).
    for (const legacy of ['super_admin', 'support', 'platform_support_admin', 'platform_security_admin', 'support_manager', 'support_agent', 'manager', 'officer']) {
        assert.equal((await run({ userId: uid(), roles: [legacy] })).err.statusCode, 403, `${legacy} alone must not open the desk`);
    }
    assert.equal((await run({ userId: uid(), roles: ['owner'] })).err.statusCode, 403, 'an org owner is not support staff');
    assert.equal((await run({ userId: uid(), roles: ['admin'] })).err.statusCode, 403, 'an org admin is not support staff');
    assert.equal((await run({ userId: uid(), roles: [] })).err.statusCode, 403);
    assert.equal((await run(undefined)).err.statusCode, 401);
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    const ok = await run({ userId: ag.userId, roles: ['owner'] });
    assert.ok(!ok.err); assert.equal(ok.r.support.role, 'support_agent');
    assert.equal((await run({ userId: ag.userId, roles: [] }, 'agent.manage')).err.statusCode, 403);
    await sequelize.query("UPDATE admin.support_agents SET status='suspended' WHERE user_id=$1", { bind: [ag.userId] });
    assert.equal((await run({ userId: ag.userId, roles: [] })).err.statusCode, 403, 'suspension takes effect on the very next request');
});

// ─────────────────────────────── staff management ───────────────────────────────
T('staff: grant rules hold end to end; nobody can raise anyone (or themselves) above their own authority', async () => {
    const mgr = await makeStaff('support_manager', { siteIds: ['site-a'] });
    const cand = await makeStaff('support_readonly', { siteIds: ['site-b'] });   // an existing account; we re-grant it below
    await sequelize.query('DELETE FROM admin.support_agent_sites WHERE user_id=$1', { bind: [cand.userId] });
    await sequelize.query('DELETE FROM admin.support_agents WHERE user_id=$1', { bind: [cand.userId] });
    const g = await agents.upsertAgent(mgr, { email: cand.email, role: 'support_agent', siteIds: ['site-a'] });
    assert.deepEqual([g.role, g.siteIds, g.status], ['support_agent', ['site-a'], 'active']);
    await rejects(agents.upsertAgent(mgr, { email: cand.email, role: 'support_manager', siteIds: ['site-a'] }), 'FORBIDDEN', 403);
    await rejects(agents.upsertAgent(mgr, { email: cand.email, role: 'support_agent', allSites: true }), 'FORBIDDEN', 403);
    await rejects(agents.upsertAgent(mgr, { email: cand.email, role: 'support_agent', siteIds: ['site-b'] }), 'FORBIDDEN', 403);
    await rejects(agents.upsertAgent(mgr, { email: cand.email, role: 'support_agent', siteIds: ['nope'] }), 'VALIDATION_ERROR', 400);
    await rejects(agents.upsertAgent(mgr, { email: cand.email, role: 'support_agent', siteIds: [] }), 'VALIDATION_ERROR', 400);
    await rejects(agents.upsertAgent(mgr, { email: 'nobody@staff.test', role: 'support_agent', siteIds: ['site-a'] }), 'NOT_FOUND', 404);
    await rejects(agents.upsertAgent(mgr, { email: mgr.email, role: 'support_lead', siteIds: ['site-a'] }), 'FORBIDDEN', 403);   // self
    const peer = await makeStaff('support_manager', { siteIds: ['site-a'] });
    await rejects(agents.setAgentStatus(mgr, peer.userId, 'suspended'), 'FORBIDDEN', 403);                                   // peer
    const allSitesAgent = await makeStaff('support_agent', { all: true });
    await rejects(agents.setAgentStatus(mgr, allSitesAgent.userId, 'suspended'), 'FORBIDDEN', 403);
    const bOnly = await makeStaff('support_agent', { siteIds: ['site-b'] });
    await rejects(agents.setAgentStatus(mgr, bOnly.userId, 'suspended'), 'FORBIDDEN', 403);                                  // other brand's staff
    const list = await agents.listAgents(mgr);
    assert.ok(list.every((x) => x.siteIds.includes('site-a')), 'a manager lists only staff on their brands');
    const top = await agents.upsertAgent(platform(), { email: cand.email, role: 'support_manager', allSites: true });
    assert.equal(top.allSites, true);
});
T('staff: suspending an agent releases their open tickets', async () => {
    const mgr = await makeStaff('support_manager', { siteIds: ['site-a'] });
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    const t = await newTicket('a.test');
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    await svc.updateTicket(ag, id, { assigneeId: ag.userId });
    await agents.setAgentStatus(mgr, ag.userId, 'suspended');
    assert.equal((await svc.getTicket(mgr, id, { recordView: false })).assigneeId, null);
});

// ─────────────────────────────── escalation & workflow ───────────────────────────────
T('escalation: needs a reason, climbs lead -> manager -> platform, stops at the top, blocked once closed', async () => {
    const t = await newTicket('a.test');
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    await rejects(svc.escalateTicket(ag, id, ''), 'VALIDATION_ERROR', 400);
    const l1 = await svc.escalateTicket(ag, id, 'needs lead');
    assert.deepEqual([l1.status, l1.escalationLevel, l1.escalatedToRole, l1.priority], ['escalated', 1, 'support_lead', 'high']);
    assert.equal((await svc.escalateTicket(ag, id, 'still stuck')).escalatedToRole, 'support_manager');
    assert.equal((await svc.escalateTicket(ag, id, 'legal risk')).escalatedToRole, 'platform_admin');
    await rejects(svc.escalateTicket(ag, id, 'again'), 'CONFLICT', 409);
    // a lead's escalation inbox shows only what is addressed at their rung or below
    const lead = await makeStaff('support_lead', { siteIds: ['site-a'] });
    const t2 = await newTicket('a.test');
    const id2 = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t2.ticketNumber]))[0].id;
    await svc.escalateTicket(ag, id2, 'x');
    const inbox = (await svc.listTickets(lead, { escalated: true, limit: 200 })).items.map((x) => x.id);
    assert.ok(inbox.includes(id2) && !inbox.includes(id), 'lead must not see tickets already escalated beyond them');
    const mgr = await makeStaff('support_manager', { siteIds: ['site-a'] });
    const mgrInbox = (await svc.listTickets(mgr, { escalated: true, limit: 200 })).items.map((x) => x.id);
    assert.ok(mgrInbox.includes(id2), 'a manager sees tickets addressed to a lead too');
    assert.ok(!mgrInbox.includes(id), 'a level-3 ticket is addressed to platform admin, not to a manager');
    const t4 = await newTicket('a.test');
    const id4 = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t4.ticketNumber]))[0].id;
    await svc.escalateTicket(ag, id4, 'one'); await svc.escalateTicket(ag, id4, 'two');
    assert.ok((await svc.listTickets(mgr, { escalated: true, limit: 200 })).items.some((x) => x.id === id4), 'level 2 is addressed to the manager');
    assert.ok(!(await svc.listTickets(lead, { escalated: true, limit: 200 })).items.some((x) => x.id === id4), 'and not to a lead');
    assert.ok((await svc.listTickets(platform(), { escalated: true, limit: 500 })).items.some((x) => x.id === id), 'platform sees every rung');
    const t3 = await newTicket('a.test');
    const id3 = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t3.ticketNumber]))[0].id;
    await svc.closeTicket(ag, id3, 'done');
    await rejects(svc.escalateTicket(ag, id3, 'late'), 'CONFLICT', 409);
});
T('workflow: public reply emails the customer from the brand address; internal notes never leave', async () => {
    const t = await newTicket('a.test');
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    mails.length = 0;
    const note = await svc.addMessage(ag, id, { body: 'staff only', isInternal: true });
    assert.equal(note.emailDelivered, null);
    assert.equal(mails.length, 0);
    const rep = await svc.addMessage(ag, id, { body: 'Hello <b>there</b>' });
    assert.equal(rep.emailDelivered, true);
    assert.equal(mails.length, 1);
    assert.equal(mails[0].to, t.email);
    assert.equal(mails[0].replyTo, 'help@a.test');
    assert.match(mails[0].subject, new RegExp(`^\\[${t.ticketNumber}\\]`));
    assert.ok(!mails[0].html.includes('<b>there</b>'), 'agent text must be HTML-escaped in the email');
    const tk = await svc.getTicket(ag, id, { recordView: false });
    assert.ok(tk.firstResponseAt, 'first public reply sets first_response_at');
    assert.equal(tk.status, 'pending');
});
T('workflow: status rules — cannot set "escalated" by PATCH; reopen and close are permission-gated; resolving asks for feedback', async () => {
    const t = await newTicket('a.test');
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    await rejects(svc.updateTicket(ag, id, { status: 'escalated' }), 'VALIDATION_ERROR', 400);
    await rejects(svc.updateTicket(ag, id, { status: 'bogus' }), 'VALIDATION_ERROR', 400);
    await rejects(svc.updateTicket(ag, id, {}), 'VALIDATION_ERROR', 400);
    mails.length = 0;
    const r = await svc.updateTicket(ag, id, { status: 'resolved' });
    assert.ok(r.resolvedAt);
    for (let i = 0; i < 50 && !mails.some((m) => /How did we do/.test(m.subject)); i++) await new Promise((res) => setTimeout(res, 20)); // fire-and-forget send
    assert.ok(mails.some((m) => /How did we do/.test(m.subject)), 'resolved ticket should trigger the feedback request');
    const re = await svc.updateTicket(ag, id, { status: 'open' });
    assert.equal(re.resolvedAt, null);
});

// ─────────────────────────────── activity history ───────────────────────────────
T('history: every action is recorded, in order, and the record cannot be changed', async () => {
    const t = await newTicket('a.test');
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const lead = await makeStaff('support_lead', { siteIds: ['site-a'] });
    await svc.getTicket(lead, id);
    await svc.updateTicket(lead, id, { priority: 'urgent' });
    await svc.assignTicket(lead, id, { assigneeId: lead.userId });
    await svc.addMessage(lead, id, { body: 'reply' });
    await svc.escalateTicket(lead, id, 'because');
    await svc.closeTicket(lead, id, 'done');
    const actions = (await svc.listActivity(lead, id)).map((a) => a.action);
    for (const a of ['ticket.created', 'ticket.viewed', 'priority.changed', 'ticket.assigned', 'reply.sent', 'ticket.escalated', 'ticket.closed']) assert.ok(actions.includes(a), `missing ${a}: ${actions}`);
    assert.ok(actions.indexOf('ticket.created') < actions.indexOf('ticket.closed'));
    const entry = (await svc.listActivity(lead, id)).find((a) => a.action === 'ticket.escalated');
    assert.equal(entry.actorId, lead.userId);
    assert.ok(!JSON.stringify(entry.details).includes('because'), 'free-text reasons live in the message thread, not the history');
    await assert.rejects(raw('UPDATE admin.support_activity SET action = $1 WHERE ticket_id = $2', ['tampered', id]), /append-only/);
    await assert.rejects(raw('DELETE FROM admin.support_activity WHERE ticket_id = $1', [id]), /append-only/);
    await assert.rejects(raw('TRUNCATE admin.support_activity'), /append-only/);
});

// ─────────────────────────────── inbound email ───────────────────────────────
const AUTH = `Bearer ${process.env.SUPPORT_INBOUND_SECRET}`;
let mid = 0;
const mail = (o) => ({ messageId: `<m${++mid}@mail.test>`, from: { email: o.from, name: 'Sender' }, to: [o.to], subject: o.subject || 'Question', text: o.text || 'body', authVerdict: { dmarc: 'PASS' }, ...o.extra });
T('inbound: rejects a missing or wrong secret', async () => {
    await rejects(inbound.ingest(undefined, mail({ from: 'a@x.test', to: 'help@a.test' })), 'UNAUTHORIZED', 401);
    await rejects(inbound.ingest('Bearer nope', mail({ from: 'a@x.test', to: 'help@a.test' })), 'UNAUTHORIZED', 401);
    const keep = process.env.SUPPORT_INBOUND_SECRET; delete process.env.SUPPORT_INBOUND_SECRET;
    try { await rejects(inbound.ingest(AUTH, mail({ from: 'a@x.test', to: 'help@a.test' })), 'SUPPORT_UNCONFIGURED', 503); } finally { process.env.SUPPORT_INBOUND_SECRET = keep; }
});
T('inbound: brand comes from the recipient address; unknown recipient is held, not guessed', async () => {
    const em = newEmail();
    const r1 = await inbound.ingest(AUTH, mail({ from: em, to: 'help@a.test' }));
    assert.equal(r1.status, 'ticket_created');
    assert.equal((await raw('SELECT site_id, channel FROM admin.support_tickets WHERE id = $1', [r1.ticketId]))[0].site_id, 'site-a');
    const r2 = await inbound.ingest(AUTH, mail({ from: em, to: 'help@b.test' }));
    assert.equal((await raw('SELECT site_id FROM admin.support_tickets WHERE id = $1', [r2.ticketId]))[0].site_id, 'site-b');
    const before = (await raw('SELECT COUNT(*)::int AS n FROM admin.support_tickets'))[0].n;
    const r3 = await inbound.ingest(AUTH, mail({ from: em, to: 'unknown@a.test' }));
    const r4 = await inbound.ingest(AUTH, mail({ from: em, to: 'help@c.test' }));   // brand C exists but its desk is off
    assert.equal(r3.status, 'unrouted'); assert.equal(r4.status, 'unrouted');
    assert.equal((await raw('SELECT COUNT(*)::int AS n FROM admin.support_tickets'))[0].n, before);
    const held = await inbound.listHeld(platform());
    assert.ok(held.length >= 2);
    await rejects(inbound.listHeld(await makeStaff('support_manager', { siteIds: ['site-a'] })), 'FORBIDDEN', 403);
});
T('inbound: a reply threads onto its ticket only for the same sender and same brand', async () => {
    const em = newEmail();
    const first = await inbound.ingest(AUTH, mail({ from: em, to: 'help@a.test' }));
    const number = (await raw('SELECT ticket_number FROM admin.support_tickets WHERE id = $1', [first.ticketId]))[0].ticket_number;
    const linked = await inbound.ingest(AUTH, mail({ from: em, to: 'help@a.test', subject: `Re: [${number}] Question` }));
    assert.equal(linked.status, 'linked'); assert.equal(linked.ticketId, first.ticketId);
    // someone else who learned the ticket number cannot write into it
    const intruder = await inbound.ingest(AUTH, mail({ from: newEmail(), to: 'help@a.test', subject: `Re: [${number}]` }));
    assert.equal(intruder.status, 'ticket_created'); assert.notEqual(intruder.ticketId, first.ticketId);
    // the right sender, but writing to the OTHER brand's address, does not enter brand A's ticket
    const cross = await inbound.ingest(AUTH, mail({ from: em, to: 'help@b.test', subject: `Re: [${number}]` }));
    assert.equal(cross.status, 'ticket_created');
    assert.equal((await raw('SELECT site_id FROM admin.support_tickets WHERE id = $1', [cross.ticketId]))[0].site_id, 'site-b');
    // threading by In-Reply-To pointing at a message we sent
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    const sent = await svc.addMessage(ag, first.ticketId, { body: 'answer' });
    const sesId = (await raw('SELECT email_message_id FROM admin.support_messages WHERE id = $1', [sent.id]))[0].email_message_id;
    const viaHeader = await inbound.ingest(AUTH, mail({ from: em, to: 'help@a.test', subject: 'no number here', extra: { inReplyTo: sesId } }));
    const why = (await raw("SELECT details->>'notLinkedBecause' AS w FROM admin.support_activity WHERE ticket_id = $1 AND action = 'email.routed'", [viaHeader.ticketId]))[0];
    assert.equal(viaHeader.status, 'linked', `not linked because: ${why && why.w}`);
});
T('inbound: duplicates, auto-replies, bounces, empty and spoofed mail create nothing', async () => {
    const em = newEmail();
    const m = mail({ from: em, to: 'help@a.test' });
    assert.equal((await inbound.ingest(AUTH, m)).status, 'ticket_created');
    assert.equal((await inbound.ingest(AUTH, m)).status, 'duplicate');
    const count = async () => (await raw('SELECT COUNT(*)::int AS n FROM admin.support_tickets'))[0].n;
    const n0 = await count();
    assert.equal((await inbound.ingest(AUTH, mail({ from: newEmail(), to: 'help@a.test', extra: { autoSubmitted: 'auto-replied' } }))).status, 'ignored');
    assert.equal((await inbound.ingest(AUTH, mail({ from: newEmail(), to: 'help@a.test', extra: { precedence: 'bulk' } }))).status, 'ignored');
    assert.equal((await inbound.ingest(AUTH, mail({ from: 'mailer-daemon@x.test', to: 'help@a.test' }))).status, 'ignored');
    assert.equal((await inbound.ingest(AUTH, mail({ from: 'no-reply@x.test', to: 'help@a.test' }))).status, 'ignored');
    assert.equal((await inbound.ingest(AUTH, mail({ from: newEmail(), to: 'help@a.test', text: '   ' }))).status, 'ignored');
    assert.equal((await inbound.ingest(AUTH, mail({ from: newEmail(), to: 'help@a.test', extra: { authVerdict: { dmarc: 'FAIL' } } }))).status, 'rejected');
    assert.equal((await inbound.ingest(AUTH, mail({ from: 'not-an-address', to: 'help@a.test' }))).status, 'rejected');
    assert.equal(await count(), n0);
});

// ─────────────────────────────── customer data security ───────────────────────────────
T('privacy: erase is limited to the manager\'s brands, keeps history, and leaves no address in the history', async () => {
    const em = `shared-${Date.now()}@customer.test`;
    const ta = await newTicket('a.test', { email: em, message: 'my phone is 555-0100' });
    const tb = await newTicket('b.test', { email: em, message: 'brand B content' });
    const mgrA = await makeStaff('support_manager', { siteIds: ['site-a'] });
    const exp = await privacy.exportCustomer(mgrA, em.toUpperCase());
    assert.deepEqual(exp.tickets.map((t) => t.ticketNumber), [ta.ticketNumber], 'export limited to the manager\'s brand');
    await rejects(privacy.eraseCustomer(mgrA, em, 'no'), 'VALIDATION_ERROR', 400);
    const out = await privacy.eraseCustomer(mgrA, em, 'request ref 123');
    assert.equal(out.ticketsAnonymized, 1);
    const [a] = await raw('SELECT requester_email, requester_name, subject, description, anonymized_at FROM admin.support_tickets WHERE ticket_number = $1', [ta.ticketNumber]);
    assert.ok(a.anonymized_at); assert.ok(!a.requester_email.includes('customer.test')); assert.equal(a.description, '[erased]');
    const bodies = await raw("SELECT body FROM admin.support_messages m JOIN admin.support_tickets t ON t.id = m.ticket_id WHERE t.ticket_number = $1", [ta.ticketNumber]);
    assert.ok(bodies.every((x) => !/555-0100/.test(x.body)));
    const [b] = await raw('SELECT requester_email, anonymized_at FROM admin.support_tickets WHERE ticket_number = $1', [tb.ticketNumber]);
    assert.equal(b.requester_email, em); assert.equal(b.anonymized_at, null, 'the other brand\'s record is untouched');
    // history survives, but holds no address or content
    const hist = await raw('SELECT details::text AS d, action FROM admin.support_activity WHERE ticket_id IN (SELECT id FROM admin.support_tickets WHERE ticket_number = $1)', [ta.ticketNumber]);
    assert.ok(hist.some((h) => h.action === 'customer.erased') && hist.some((h) => h.action === 'ticket.created'));
    const leaked = await raw("SELECT COUNT(*)::int AS n FROM admin.support_activity WHERE details::text ILIKE '%' || $1 || '%' OR actor_label ILIKE '%' || $1 || '%'", [em]);
    assert.equal(leaked[0].n, 0, 'history must not contain the customer address');
    const dead = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [ta.ticketNumber]))[0].id;
    await rejects(svc.addMessage(mgrA, dead, { body: 'x' }), 'CONFLICT', 409);
    await rejects(intake.customerReply(req('a.test', { message: 'hi' }, { params: { number: ta.ticketNumber }, headers: { authorization: 'SupportToken ' + ta.accessToken } })), 'NOT_FOUND', 404); // erasure also revokes the access link
});
T('privacy: export omits internal staff notes', async () => {
    const em = newEmail(); const t = await newTicket('a.test', { email: em });
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    await svc.addMessage(ag, id, { body: 'PRIVATE STAFF OPINION', isInternal: true });
    const exp = await privacy.exportCustomer(platform(), em);
    assert.ok(!JSON.stringify(exp).includes('PRIVATE STAFF OPINION'));
});
T('security: hostile input is stored inertly and queries stay parameterised', async () => {
    const evil = "'; DROP TABLE admin.support_tickets; --";
    const t = await newTicket('a.test', { subject: evil, message: '<script>alert(1)</script>' });
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    assert.ok((await svc.listTickets(ag, { search: evil })).total >= 1);
    assert.equal((await svc.listTickets(ag, { search: '%' })).total, 0, 'LIKE wildcards in search are escaped, not interpreted');
    await rejects(svc.getTicket(ag, "x' OR '1'='1"), 'NOT_FOUND', 404);
    await rejects(svc.listTickets(ag, { status: "open' OR 1=1" }), 'VALIDATION_ERROR', 400);
    assert.ok((await raw('SELECT COUNT(*)::int AS n FROM admin.support_tickets'))[0].n > 0);
    assert.ok(t.ticketNumber);
});
T('security: CSV cells that look like formulas are neutralised', async () => {
    for (const evil of ['=HYPERLINK("x")', '+1', '-2', '@SUM(A1)', '\tTAB']) {
        const c = reports.cell(evil).replace(/^"/, '');
        assert.ok(!/^[=+\-@\t\r]/.test(c), `cell "${evil}" would be read as a formula: ${c}`);
    }
    assert.equal(reports.cell('a,b'), '"a,b"');
});
T('security: tokens are bound to one ticket and cannot be forged or reused across tickets', async () => {
    const mail1 = require('../service/supportMail');
    const a = uid(); const b = uid();
    assert.ok(mail1.verifyTicketToken(a, mail1.ticketToken(a, 0), 0));
    assert.ok(!mail1.verifyTicketToken(b, mail1.ticketToken(a, 0), 0));
    assert.ok(!mail1.verifyTicketToken(a, mail1.ticketToken(a, 0).slice(0, -1) + 'x', 0));
    assert.ok(!mail1.verifyTicketToken(a, undefined, 0));
    const keep = process.env.SUPPORT_TOKEN_SECRET; process.env.SUPPORT_TOKEN_SECRET = 'short';
    try { assert.throws(() => mail1.ticketToken(a), (e) => e.statusCode === 503); } finally { process.env.SUPPORT_TOKEN_SECRET = keep; }
});

// ─────────────────────────────── SLA ───────────────────────────────
T('sla: no hours configured = no deadline; configured = deadline, breach flag, optional auto-escalation', async () => {
    const t0 = await newTicket('b.test');
    assert.equal((await raw('SELECT sla_deadline FROM admin.support_tickets WHERE ticket_number = $1', [t0.ticketNumber]))[0].sla_deadline, null, 'no invented SLA');
    await rejects(sitesSvc.updateSettings('site-a', { slaHours: { medium: -1 } }), 'VALIDATION_ERROR', 400);
    await rejects(sitesSvc.updateSettings('site-a', { slaHours: { whenever: 5 } }), 'VALIDATION_ERROR', 400);
    await sitesSvc.updateSettings('site-a', { slaHours: { medium: 2 } });
    const t = await newTicket('a.test');
    const [row] = await raw('SELECT id, sla_deadline FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]);
    assert.ok(row.sla_deadline);
    await raw("UPDATE admin.support_tickets SET sla_deadline = NOW() - INTERVAL '1 minute' WHERE id = $1", [row.id]);
    process.env.SUPPORT_SLA_AUTO_ESCALATE = 'on';
    try { const r = await svc.runSlaSweep(); assert.ok(r.breached >= 1 && r.escalated >= 1); } finally { delete process.env.SUPPORT_SLA_AUTO_ESCALATE; }
    const [after] = await raw('SELECT sla_breached, escalation_level, status FROM admin.support_tickets WHERE id = $1', [row.id]);
    assert.deepEqual([after.sla_breached, after.escalation_level, after.status], [true, 1, 'escalated']);
    const acts = await raw('SELECT actor_type, action FROM admin.support_activity WHERE ticket_id = $1', [row.id]);
    assert.ok(acts.some((a) => a.action === 'sla.breached' && a.actor_type === 'system'));
    await sitesSvc.updateSettings('site-a', { slaHours: null });
});
T('sites: settings are validated, platform-only to change, and support addresses are unique', async () => {
    await rejects(sitesSvc.updateSettings('not-a-site', { enabled: true }), 'NOT_FOUND', 404);
    await rejects(sitesSvc.updateSettings('site-a', { supportEmail: 'not an address' }), 'VALIDATION_ERROR', 400);
    await rejects(sitesSvc.updateSettings('site-a', { supportEmail: 'help@b.test' }), 'CONFLICT', 409);
    const mgr = await makeStaff('support_manager', { siteIds: ['site-a'] });
    assert.equal(access.can(mgr, 'site.manage'), false);
    const list = await sitesSvc.listSitesWithSettings(mgr);
    assert.deepEqual(list.map((s) => s.id), ['site-a']);
    assert.equal((await sitesSvc.listSitesWithSettings(platform())).length, 3);
});

// ─────────────────────────────── HTTP surface (CORS, headers) ───────────────────────────────
T('http: public endpoints allow only registered origins; widget loads cross-origin; errors are enveloped', async () => {
    const express = require('express'); const request = require('supertest');
    const { errorHandler } = require('../middleware/errorMiddleware');
    const app = express();
    app.use('/v1/support/public', require('../routes/supportPublicRoutes'));
    app.use(errorHandler);

    const ok = await request(app).options('/v1/support/public/tickets').set('Origin', 'https://a.test').set('Access-Control-Request-Method', 'POST');
    assert.equal(ok.headers['access-control-allow-origin'], 'https://a.test');
    assert.equal(ok.headers['access-control-allow-credentials'], undefined, 'public endpoints never take credentials');
    const evil = await request(app).options('/v1/support/public/tickets').set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'POST');
    assert.equal(evil.headers['access-control-allow-origin'], undefined);

    const created = await request(app).post('/v1/support/public/tickets').set('Origin', 'https://a.test')
        .send({ name: 'H', email: newEmail(), subject: 'via http', message: 'hello' });
    assert.equal(created.status, 201);
    assert.match(created.body.data.ticketNumber, /^BV-\d{6}$/);
    const refused = await request(app).post('/v1/support/public/tickets').set('Origin', 'https://evil.example')
        .send({ email: newEmail(), subject: 's', message: 'm' });
    assert.equal(refused.status, 400);
    assert.equal(refused.body.success, false);

    const w = await request(app).get('/v1/support/public/widget.js').set('Origin', 'https://a.test');
    assert.equal(w.status, 200);
    assert.equal(w.headers['cross-origin-resource-policy'], 'cross-origin');
    assert.match(w.headers['content-type'], /javascript/);
    assert.ok(!/innerHTML/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'support-widget.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'widget must never assign innerHTML');
});

// ─────────────────────────────── access links: expiry and revocation ───────────────────────────────
T('links: every token expires, and no configuration can make one permanent', async () => {
    const m = require('../service/supportMail');
    const keep = process.env.SUPPORT_LINK_TTL_HOURS;
    try {
        const hours = (v) => { if (v === undefined) delete process.env.SUPPORT_LINK_TTL_HOURS; else process.env.SUPPORT_LINK_TTL_HOURS = v; return m.ttlSeconds() / 3600; };
        assert.equal(hours(undefined), 168, 'default is finite');
        for (const bad of ['0', '-5', 'abc', '', 'Infinity', 'NaN']) assert.equal(hours(bad), 168, `"${bad}" must fall back to the finite default, never "forever"`);
        assert.equal(hours('24'), 24);
        assert.equal(hours('0.5'), 1, 'floor of one hour');
        assert.equal(hours('1e9'), 2160, 'capped at the ceiling');
        assert.equal(hours('99999'), 2160);
        hours(undefined);
        const id = uid(); const now = Date.now();
        const tok = m.ticketToken(id, 0, now);
        assert.ok(m.verifyTicketToken(id, tok, 0, now + 1000));
        assert.ok(!m.verifyTicketToken(id, tok, 0, now + 168 * 3600 * 1000 + 2000), 'expired after the configured lifetime');
        const [exp, ep, sig] = tok.split('.');
        assert.ok(!m.verifyTicketToken(id, `${Number(exp) + 10_000_000}.${ep}.${sig}`, 0, now + 1000), 'extending the expiry breaks the signature');
        assert.ok(!m.verifyTicketToken(id, `${exp}.${Number(ep) + 1}.${sig}`, 1, now + 1000), 'editing the epoch breaks the signature');
        assert.ok(!m.verifyTicketToken(id, 'A'.repeat(43), 0, now), 'an old-style token without an expiry is refused');
        assert.ok(!m.verifyTicketToken(id, tok, 1, now + 1000), 'a token from before a revocation is refused');
    } finally { if (keep === undefined) delete process.env.SUPPORT_LINK_TTL_HOURS; else process.env.SUPPORT_LINK_TTL_HOURS = keep; }
});
T('links: expired and revoked links are a plain 404; revocation is staff-only, brand-scoped and recorded', async () => {
    const m = require('../service/supportMail');
    const t = await newTicket('a.test');
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const get = (tok, host = 'a.test') => intake.getPublicTicket(req(host, {}, { params: { number: t.ticketNumber }, headers: { authorization: 'SupportToken ' + tok } }));
    await get(t.accessToken);
    assert.ok(t.accessExpiresAt && Date.parse(t.accessExpiresAt) > Date.now(), 'the response tells the widget when the link ends');
    await rejects(get(m.ticketToken(id, 0, Date.now() - 30 * 86400 * 1000)), 'NOT_FOUND', 404);

    const ro = await makeStaff('support_readonly', { siteIds: ['site-a'] });
    const agB = await makeStaff('support_agent', { siteIds: ['site-b'] });
    const agA = await makeStaff('support_agent', { siteIds: ['site-a'] });
    await rejects(svc.revokeCustomerAccess(ro, id), 'FORBIDDEN', 403);
    await rejects(svc.revokeCustomerAccess(agB, id), 'NOT_FOUND', 404);
    await get(t.accessToken); // failed attempts changed nothing
    await svc.revokeCustomerAccess(agA, id);
    await rejects(get(t.accessToken), 'NOT_FOUND', 404);
    const h = { authorization: 'SupportToken ' + t.accessToken };
    await rejects(intake.customerReply(req('a.test', { message: 'x' }, { params: { number: t.ticketNumber }, headers: h })), 'NOT_FOUND', 404);
    await rejects(intake.submitFeedback(req('a.test', { rating: 5 }, { params: { number: t.ticketNumber }, headers: h })), 'NOT_FOUND', 404);

    // The next email we send carries a freshly minted link that works.
    mails.length = 0;
    await svc.addMessage(agA, id, { body: 'hello again' });
    const sent = mails.filter((x) => /bv_token=/.test(x.text)).pop();
    assert.ok(sent, 'the reply email contains an access link');
    await get(decodeURIComponent(sent.text.match(/bv_token=([^\s&]+)/)[1]));

    const acts = await raw("SELECT actor_type, action, details::text AS d FROM admin.support_activity WHERE ticket_id = $1 AND action = 'access.revoked'", [id]);
    assert.equal(acts.length, 1); assert.equal(acts[0].actor_type, 'staff');
});

// ─────────────────────────────── legacy roles ───────────────────────────────
T('permissions: legacy and look-alike token roles never widen a scoped agent or open the desk', async () => {
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    for (const roles of [['super_admin'], ['owner', 'admin'], ['platform_support_admin'], ['platform_security_admin', 'manager'], ['support'], ['support_manager'], ['super_admin', 'owner']]) {
        const r = { auth: { userId: ag.userId, roles } };
        await new Promise((res) => access.requireSupport('ticket.read')(r, {}, res));
        assert.equal(r.support.role, 'support_agent', `roles ${roles}`);
        assert.equal(r.support.all, false);
        assert.deepEqual(r.support.siteIds, ['site-a']);
        const r2 = { auth: { userId: ag.userId, roles } };
        assert.equal((await new Promise((res) => access.requireSupport('agent.manage')(r2, {}, res))).statusCode, 403);
    }
    assert.equal(platform().all, true, 'the explicit platform_admin role is the only implicit full access');
});

// ─────────────────────────────── review findings ───────────────────────────────
T('isolation: per-agent CSAT counts only the viewer\'s own brands', async () => {
    const worker = await makeStaff('support_agent', { all: true });
    const lead = await makeStaff('support_lead', { siteIds: ['site-a'] });
    for (const [host, rating] of [['a.test', 5], ['b.test', 1]]) {
        const t = await newTicket(host);
        const [row] = await raw(`UPDATE admin.support_tickets SET assignee_id = $1, assignee_name = 'Worker', status = 'resolved', resolved_at = NOW()
                                 WHERE ticket_number = $2 RETURNING id, site_id`, [worker.userId, t.ticketNumber]);
        await raw('INSERT INTO admin.support_feedback (ticket_id, site_id, rating) VALUES ($1, $2, $3)', [row.id, row.site_id, rating]);
    }
    const mine = (await reports.agents(lead, {})).find((r) => r.agentId === worker.userId);
    assert.equal(mine.csat, 5, 'brand B rating must not leak into a brand-A lead\'s view');
    assert.equal(mine.assigned, 1);
    const all = (await reports.agents(platform(), {})).find((r) => r.agentId === worker.userId);
    assert.equal(all.csat, 3); assert.equal(all.assigned, 2);
});
T('inbound: mail without a passing sender-authentication verdict cannot join a thread and gets no automatic reply', async () => {
    const settle = () => new Promise((r) => setTimeout(r, 60));
    const em = newEmail();
    const first = await inbound.ingest(AUTH, mail({ from: em, to: 'help@a.test' }));
    const number = (await raw('SELECT ticket_number FROM admin.support_tickets WHERE id = $1', [first.ticketId]))[0].ticket_number;
    await settle(); mails.length = 0;
    for (const verdict of [undefined, {}, { spf: 'PASS' }, { dkim: 'PASS' }, { dmarc: 'NONE' }, { spf: 'PASS', dkim: 'PASS' }, { spf: 'PASS', dkim: 'PASS', dmarc: 'GRAY' }]) {
        const r = await inbound.ingest(AUTH, mail({ from: em, to: 'help@a.test', subject: `Re: [${number}] x`, extra: { authVerdict: verdict } }));
        assert.equal(r.status, 'ticket_created', `verdict ${JSON.stringify(verdict)} must not link`);
        assert.notEqual(r.ticketId, first.ticketId);
    }
    await settle();
    assert.ok(!mails.some((x) => x.to === em), 'no automatic reply to an unauthenticated sender');
    const ok = await inbound.ingest(AUTH, mail({ from: em, to: 'help@a.test', subject: `Re: [${number}] x`, extra: { authVerdict: { dmarc: 'PASS' } } }));
    assert.equal(ok.status, 'linked');
    const [act] = await raw("SELECT details FROM admin.support_activity WHERE action = 'email.routed' ORDER BY id DESC LIMIT 1");
    assert.equal(act.details.senderVerified, false);
    const [rcv] = await raw("SELECT details FROM admin.support_activity WHERE ticket_id = $1 AND action = 'message.received' ORDER BY id DESC LIMIT 1", [first.ticketId]);
    assert.equal(rcv.details.senderVerified, true);
});
T('inbound and public: attachments are dropped and counted, never stored', async () => {
    const r = await inbound.ingest(AUTH, mail({ from: newEmail(), to: 'help@a.test', extra: { attachments: [{ filename: 'invoice.exe', content: 'AAAA' }, { filename: 'y.pdf' }] } }));
    const msgs = await raw('SELECT attachments FROM admin.support_messages WHERE ticket_id = $1', [r.ticketId]);
    assert.ok(msgs.length && msgs.every((m) => Array.isArray(m.attachments) && m.attachments.length === 0));
    const [act] = await raw("SELECT details FROM admin.support_activity WHERE ticket_id = $1 AND action = 'email.routed'", [r.ticketId]);
    assert.equal(act.details.attachmentsDropped, 2);
    assert.ok(!JSON.stringify(act.details).includes('invoice'), 'file names are not kept either');
    const t = await intake.createPublicTicket(req('a.test', { email: newEmail(), subject: 's', message: 'm', attachments: [{ filename: 'x.exe', data: 'AAAA' }] }));
    const rows = await raw('SELECT m.attachments FROM admin.support_messages m JOIN admin.support_tickets k ON k.id = m.ticket_id WHERE k.ticket_number = $1', [t.ticketNumber]);
    assert.ok(rows.every((x) => x.attachments.length === 0));
});
T('security: only one plain mailbox is accepted and header-breaking characters are stripped', async () => {
    for (const bad of ['a@b.test,c@d.test', 'a@b.test;c@d.test', '"a b"@x.test', 'a@b.test\r\nBcc: x@y.test', '<a@b.test>', 'a b@c.test', 'a@b', 'a@@b.test', 'a..b@c.test']) {
        await rejects(intake.createPublicTicket(req('a.test', { email: bad, subject: 's', message: 'm' })), 'VALIDATION_ERROR', 400);
    }
    const t = await intake.createPublicTicket(req('a.test', { email: newEmail(), subject: 'Hi\r\nBcc: evil@x.test', message: 'm', name: 'N\nB' }));
    const [row] = await raw('SELECT subject, requester_name FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]);
    assert.ok(!/[\r\n]/.test(row.subject) && !/[\r\n]/.test(row.requester_name));
    for (const from of ['a@b.test,c@d.test', 'a@b.test\r\nBcc: x@y.test']) {
        assert.equal((await inbound.ingest(AUTH, mail({ from, to: 'help@a.test' }))).status, 'rejected');
    }
    const s2 = await inbound.ingest(AUTH, mail({ from: newEmail(), to: 'help@a.test', subject: 'Line1\r\nBcc: evil@x.test' }));
    assert.ok(!/[\r\n]/.test((await raw('SELECT subject FROM admin.support_tickets WHERE id = $1', [s2.ticketId]))[0].subject));
});
T('inbound: hostile HTML is reduced to text in linear time and never kept as markup', async () => {
    const t0 = Date.now();
    const hostile = '<style'.repeat(60000) + '<'.repeat(100000);
    const r = await inbound.ingest(AUTH, mail({ from: newEmail(), to: 'help@a.test', extra: { text: '', html: hostile } }));
    assert.equal(r.status, 'ignored');
    assert.ok(Date.now() - t0 < 3000, 'must not backtrack');
    const ok = await inbound.ingest(AUTH, mail({ from: newEmail(), to: 'help@a.test', extra: { text: '', html: '<p>Hello <b>world</b><script>alert(1)</script>!</p><style>p{}</style>' } }));
    assert.equal(ok.status, 'ticket_created');
    const [m] = await raw("SELECT body FROM admin.support_messages WHERE ticket_id = $1 AND author_type = 'customer'", [ok.ticketId]);
    assert.equal(m.body, 'Hello world!');
});
T('privacy: erasure clears tags and the audit mirror carries no free text', async () => {
    const em = newEmail(); const t = await newTicket('a.test', { email: em });
    const id = (await raw('SELECT id FROM admin.support_tickets WHERE ticket_number = $1', [t.ticketNumber]))[0].id;
    const ag = await makeStaff('support_agent', { siteIds: ['site-a'] });
    await svc.updateTicket(ag, id, { tags: ['vip-john-doe'] });
    const mgr = await makeStaff('support_manager', { siteIds: ['site-a'] });
    await privacy.eraseCustomer(mgr, em, 'request ref SECRET-REF-777 from john@example.test');
    assert.deepEqual((await raw('SELECT tags FROM admin.support_tickets WHERE id = $1', [id]))[0].tags, []);
    const audit = await sequelize.query("SELECT metadata::text AS m FROM auth.audit_logs WHERE action = 'support.customer_erased' ORDER BY id DESC LIMIT 1", { type: 'SELECT' });
    assert.ok(!audit[0].m.includes('SECRET-REF') && !audit[0].m.includes('john@'));
});

// ─────────────────────────────── proof of mailbox ───────────────────────────────
const view = (t, token) => intake.getPublicTicket(req('a.test', {}, { params: { number: t.ticketNumber }, headers: { authorization: 'SupportToken ' + token } }));
const reply = (t, token, message) => intake.customerReply(req('a.test', { message }, { params: { number: t.ticketNumber }, headers: { authorization: 'SupportToken ' + token } }));
const linkFrom = (m) => decodeURIComponent(m.text.match(/bv_token=([^\s&]+)/)[1]);

T('identity: typing someone else\'s address into the web form never exposes staff replies or that person\'s messages', async () => {
    mails.length = 0;
    const victim = newEmail();
    const t = await newTicket('a.test', { email: victim, message: 'typed by whoever filled the form' }); // t.accessToken = what the submitter holds
    const acc = await makeStaff('support_agent', { siteIds: ['site-a'] });
    await svc.addMessage(acc, t.ticketId, { body: 'STAFF-REPLY-WITH-ACCOUNT-DETAIL' });
    const emailed = linkFrom(mails.filter((m) => m.to === victim).pop());
    // The real owner of the mailbox answers, once online through the link and once by email.
    await reply(t, emailed, 'OWNER-ANSWER-ONLINE');
    const r = await inbound.ingest(`Bearer ${process.env.SUPPORT_INBOUND_SECRET}`, {
        messageId: `owner-${t.ticketId}@mail.test`, from: victim, to: ['help@a.test'], subject: `Re: [${t.ticketNumber}] x`, text: 'OWNER-ANSWER-BY-EMAIL', authVerdict: { dmarc: 'PASS' },
    });
    assert.equal(r.status, 'linked');

    const outsider = await view(t, t.accessToken);
    assert.equal(outsider.repliesByEmail, true);
    assert.deepEqual(outsider.messages.map((m) => m.body), ['typed by whoever filled the form']);
    assert.ok(!/STAFF-REPLY|OWNER-ANSWER/.test(JSON.stringify(outsider)));
    // Writing with the form token adds only to what the form token can already see.
    await reply(t, t.accessToken, 'SECOND-FORM-MESSAGE');
    assert.deepEqual((await view(t, t.accessToken)).messages.map((m) => m.body), ['typed by whoever filled the form', 'SECOND-FORM-MESSAGE']);

    const owner = await view(t, emailed);
    assert.equal(owner.repliesByEmail, false);
    for (const x of ['STAFF-REPLY-WITH-ACCOUNT-DETAIL', 'OWNER-ANSWER-ONLINE', 'OWNER-ANSWER-BY-EMAIL', 'SECOND-FORM-MESSAGE']) assert.ok(owner.messages.some((m) => m.body === x), x);

    // Staff can tell which customer messages came from the mailbox.
    const seen = Object.fromEntries((await svc.listMessages(acc, t.ticketId)).map((m) => [m.body, m.senderVerified]));
    assert.equal(seen['typed by whoever filled the form'], false);
    assert.equal(seen['SECOND-FORM-MESSAGE'], false);
    assert.equal(seen['OWNER-ANSWER-ONLINE'], true);
    assert.equal(seen['OWNER-ANSWER-BY-EMAIL'], true);
    assert.equal(seen['STAFF-REPLY-WITH-ACCOUNT-DETAIL'], null);
});

T('identity: a form token cannot be turned into a mailbox token', async () => {
    const m = require('../service/supportMail');
    const t = await newTicket('a.test');
    assert.equal(m.verifyTicketToken(t.ticketId, t.accessToken, 0), 'form');
    assert.equal(m.verifyTicketToken(t.ticketId, mailboxToken(t.ticketId), 0), 'mailbox');
    assert.throws(() => m.ticketToken(t.ticketId, 0, Date.now(), 'admin'));
});

T('abuse: automatic email repeats nothing the submitter typed and keeps the token out of the URL query', async () => {
    mails.length = 0;
    const evil = 'Your account is locked, sign in at http://phish.example/x';
    const t = await intake.createPublicTicket(req('a.test', { name: evil, email: newEmail(), subject: evil, message: evil }));
    for (let i = 0; i < 50 && !mails.length; i++) await new Promise((res) => setTimeout(res, 20));
    const acc = await makeStaff('support_agent', { siteIds: ['site-a'] });
    await svc.closeTicket(acc, t.ticketId, '');
    for (let i = 0; i < 50 && mails.length < 2; i++) await new Promise((res) => setTimeout(res, 20));
    assert.equal(mails.length, 2);
    for (const m of mails) {
        assert.ok(!/phish|locked/.test(m.subject + m.text + m.html), m.subject);
        const url = new URL(m.text.match(/https:\/\/\S+/)[0]);
        assert.equal(url.search, '', 'nothing in the query string');
        assert.match(url.hash, /^#bv_ticket=BV-\d+&bv_token=/);
    }
});

// ─────────────────────────────── logs ───────────────────────────────
T('logs: a database error is logged without the bound customer data', async () => {
    const { safeError } = require('../utils/safeError');
    let err;
    try {
        await sequelize.query('INSERT INTO admin.support_tickets (ticket_number, subject, requester_email, status) VALUES ($1,$2,$3,$4)',
            { bind: ['BV-CANARY', 'CANARY-SUBJECT', 'canary-person@customer.test', 'CANARY-BAD-STATUS'] });
    } catch (e) { err = e; }
    assert.ok(err, 'the insert must fail');
    assert.match(JSON.stringify({ ...err, parent: err.parent && { ...err.parent } }), /canary-person/, 'precondition: the raw error does carry the data');
    const out = JSON.stringify(safeError(err));
    assert.ok(!/canary|CANARY-SUBJECT/i.test(out), out);
    assert.ok(safeError(err).message && safeError(err).stack && safeError(err).code);
});

test('config: only a plain hop count is accepted for proxy trust', () => {
    const { trustProxyHops } = require('../utils/trustProxy');
    assert.equal(trustProxyHops('1'), 1);
    assert.equal(trustProxyHops('2'), 2);
    assert.equal(trustProxyHops('10'), 10);
    for (const bad of [undefined, '', '0', 'true', '1d', 'loopback', '-1', '100', '1,2']) assert.equal(trustProxyHops(bad), null, String(bad));
});

test('logs: recipient addresses are not written to the application log', () => {
    const { spawnSync } = require('node:child_process');
    const r = spawnSync(process.execPath, ['-e', "const l=require('./utils/logger'); l.info({ to: 'canary-person@customer.test' }, 'sent'); l.info({ email: { recipient: 'canary-person@customer.test' } }, '[email] log')"],
        { cwd: path.join(__dirname, '..'), env: { ...process.env, NODE_ENV: 'production' }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /REDACTED/);
    assert.ok(!r.stdout.includes('canary-person'));
});
