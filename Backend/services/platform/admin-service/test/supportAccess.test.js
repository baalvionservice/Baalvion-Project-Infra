'use strict';
// Pure unit tests for the support desk permission model (no database).
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../service/supportAccess');

const acc = (role, o = {}) => ({ userId: 'u-' + role, role, all: false, siteIds: ['site-a'], platform: false, ...o });
const PLATFORM = A.buildAccess({ userId: 'p1', roles: ['platform_admin'] }, null);

test('role matrix: each role holds exactly the intended permissions', () => {
    const P = (r) => [...A.ROLE_PERMISSIONS[r]].sort();
    assert.deepEqual(P('support_readonly'), ['activity.read', 'macro.read', 'report.read', 'ticket.read']);
    const agent = P('support_agent');
    for (const p of ['ticket.reply', 'ticket.note', 'ticket.update', 'ticket.escalate', 'ticket.close', 'ticket.reopen']) assert.ok(agent.includes(p), p);
    for (const p of ['ticket.assign', 'macro.manage', 'customer.timeline', 'agent.read', 'agent.manage', 'customer.privacy', 'site.manage']) assert.ok(!agent.includes(p), `agent must not have ${p}`);
    const lead = P('support_lead');
    for (const p of ['ticket.assign', 'macro.manage', 'customer.timeline', 'agent.read']) assert.ok(lead.includes(p), p);
    for (const p of ['agent.manage', 'customer.privacy', 'site.manage']) assert.ok(!lead.includes(p), `lead must not have ${p}`);
    const mgr = P('support_manager');
    for (const p of ['agent.manage', 'customer.privacy', 'site.read']) assert.ok(mgr.includes(p), p);
    for (const p of ['site.manage', 'agent.manage.all']) assert.ok(!mgr.includes(p), `manager must not have ${p}`);
    assert.ok(P('platform_admin').includes('site.manage'));
});

test('roles are strictly nested (each is a superset of the one below)', () => {
    const order = ['support_readonly', 'support_agent', 'support_lead', 'support_manager', 'platform_admin'];
    for (let i = 1; i < order.length; i++) {
        for (const p of A.ROLE_PERMISSIONS[order[i - 1]]) assert.ok(A.ROLE_PERMISSIONS[order[i]].has(p), `${order[i]} lacks ${p}`);
    }
});

test('unknown / missing access has no permissions (fail closed)', () => {
    assert.equal(A.can(null, 'ticket.read'), false);
    assert.equal(A.can({ role: 'owner' }, 'ticket.read'), false);
    assert.throws(() => A.assertCan(acc('support_readonly'), 'ticket.reply'), (e) => e.statusCode === 403);
});

// The whole matrix, pinned. Any change to who can do what must change this test, which forces it
// through review (and docs/support/README.md + LEGAL_EVIDENCE_PACK.md C.1 must be updated with it).
test('role matrix is pinned exactly', () => {
    const P = (r) => [...A.ROLE_PERMISSIONS[r]].sort();
    const readonly = ['activity.read', 'macro.read', 'report.read', 'ticket.read'];
    const agent = [...readonly, 'ticket.close', 'ticket.escalate', 'ticket.note', 'ticket.reopen', 'ticket.reply', 'ticket.revoke_access', 'ticket.update'].sort();
    const lead = [...agent, 'agent.read', 'customer.timeline', 'macro.manage', 'report.export', 'ticket.assign'].sort();
    const manager = [...lead, 'agent.manage', 'customer.privacy', 'site.read'].sort();
    const platform = [...manager, 'agent.manage.all', 'site.manage'].sort();
    assert.deepEqual(P('support_readonly'), readonly);
    assert.deepEqual(P('support_agent'), agent);
    assert.deepEqual(P('support_lead'), lead);
    assert.deepEqual(P('support_manager'), manager);
    assert.deepEqual(P('platform_admin'), platform);
    assert.deepEqual(Object.keys(A.ROLE_PERMISSIONS).sort(), ['platform_admin', 'support_agent', 'support_lead', 'support_manager', 'support_readonly']);
    assert.ok(!P('support_readonly').includes('report.export') && !P('support_agent').includes('report.export'), 'bulk export is lead and above');
});

// Every staff route must name a real permission; the only exception is "my own tickets".
test('every staff route is guarded by a defined permission', () => {
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'routes', 'supportRoutes.js'), 'utf8');
    const routes = [...src.matchAll(/^router\.(get|post|put|patch|delete)\('([^']+)'(.*)$/gm)];
    assert.ok(routes.length >= 25, 'found the routes');
    const open = [];
    for (const [, method, p, rest] of routes) {
        const m = /requireSupport\('([a-z_.]+)'\)/.exec(rest);
        if (!m) { open.push(`${method} ${p}`); continue; }
        assert.ok(A.ALL_PERMISSIONS.includes(m[1]), `${method} ${p} uses unknown permission ${m[1]}`);
    }
    assert.deepEqual(open, ['get /my/tickets'], 'only the signed-in customer\'s own tickets is open without a desk role');
});

test('buildAccess: platform roles get all sites; agents need an active row; suspended = none', () => {
    assert.equal(PLATFORM.all, true);
    assert.equal(PLATFORM.platform, true);
    assert.equal(A.buildAccess({ userId: 'x', roles: ['owner'] }, null), null, 'a self-service org owner is NOT support staff');
    for (const legacy of ['super_admin', 'support', 'platform_support_admin', 'platform_security_admin', 'manager', 'officer', 'support_manager']) {
        assert.equal(A.buildAccess({ userId: 'x', roles: [legacy] }, null), null, `${legacy} alone is not desk access`);
    }
    // ...and never widens a scoped agent
    const scoped = A.buildAccess({ userId: 'x', roles: ['super_admin', 'owner'] }, { role: 'support_agent', status: 'active', all_sites: false, site_ids: ['a'] });
    assert.equal(scoped.all, false); assert.equal(scoped.platform, false); assert.deepEqual(scoped.siteIds, ['a']);
    assert.equal(A.buildAccess({ userId: 'x', roles: ['admin'] }, null), null, 'org "admin" is NOT platform staff');
    assert.equal(A.buildAccess({ userId: 'x', roles: [] }, { role: 'support_agent', status: 'suspended', site_ids: ['a'] }), null);
    assert.equal(A.buildAccess({ userId: 'x', roles: [] }, { role: 'god_mode', status: 'active', site_ids: ['a'] }), null);
    const ok = A.buildAccess({ userId: 'x', roles: [] }, { role: 'support_agent', status: 'active', all_sites: false, site_ids: ['a', 'b'] });
    assert.deepEqual(ok.siteIds, ['a', 'b']);
    assert.equal(ok.all, false);
});

test('site visibility: scoped agents never see other brands or un-branded legacy rows', () => {
    const a = acc('support_agent');
    assert.equal(A.canSeeSite(a, 'site-a'), true);
    assert.equal(A.canSeeSite(a, 'site-b'), false);
    assert.equal(A.canSeeSite(a, null), false);
    assert.equal(A.canSeeSite(PLATFORM, null), true);
    assert.equal(A.canSeeSite(acc('support_agent', { siteIds: [] }), 'site-a'), false, 'no sites granted = no access');
    assert.throws(() => A.assertSiteVisible(a, 'site-b'), (e) => e.statusCode === 404, 'other-brand ticket looks like it does not exist');
});

test('scopeWhere injects a bound brand filter, nothing for all-sites, FALSE for no access', () => {
    const w = []; const b = [];
    A.scopeWhere(acc('support_agent', { siteIds: ['site-a', 'site-b'] }), w, b);
    assert.deepEqual(b, [['site-a', 'site-b']]);
    assert.match(w[0], /t\.site_id = ANY\(\$1::text\[\]\)/);
    const w2 = []; const b2 = [];
    A.scopeWhere(PLATFORM, w2, b2);
    assert.equal(w2.length, 0);
    const w3 = []; A.scopeWhere(null, w3, []);
    assert.deepEqual(w3, ['FALSE']);
    // never string-interpolates a site id
    const w4 = []; const b4 = [];
    A.scopeWhere(acc('support_agent', { siteIds: ["x'; DROP TABLE t;--"] }), w4, b4);
    assert.ok(!w4[0].includes('DROP'));
});

test('grant rules: no privilege escalation', () => {
    const mgr = acc('support_manager', { siteIds: ['site-a'] });
    // allowed: lower role, own site
    A.assertCanGrant(mgr, { role: 'support_agent', allSites: false, siteIds: ['site-a'] });
    A.assertCanGrant(mgr, { role: 'support_lead', allSites: false, siteIds: ['site-a'] });
    // forbidden
    const bad = (g) => assert.throws(() => A.assertCanGrant(mgr, g), (e) => e.statusCode === 403 || e.statusCode === 400);
    bad({ role: 'support_manager', allSites: false, siteIds: ['site-a'] });   // equal role
    bad({ role: 'support_agent', allSites: true, siteIds: [] });              // all sites
    bad({ role: 'support_agent', allSites: false, siteIds: ['site-b'] });     // site they do not hold
    bad({ role: 'platform_admin', allSites: false, siteIds: ['site-a'] });    // not a support role
    // leads/agents cannot manage staff at all
    assert.throws(() => A.assertCanGrant(acc('support_lead'), { role: 'support_agent', allSites: false, siteIds: ['site-a'] }), (e) => e.statusCode === 403);
    // platform may grant anything valid
    A.assertCanGrant(PLATFORM, { role: 'support_manager', allSites: true, siteIds: [] });
});

test('requireSupport demands a permission argument', () => {
    assert.throws(() => A.requireSupport());
});
