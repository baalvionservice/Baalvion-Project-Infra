'use strict';
/**
 * LOCAL proof that admin-service works as a restricted database role. Touches nothing outside this
 * machine. Two copies of one seeded database receive the same API requests: one served as the
 * superuser `baalvion_app` (what the repository's server compose file sets up), one as a role
 * granted by scripts/db/admin-least-privilege.sql. Every response status and list size must match,
 * and the restricted role must be refused everything it should not do.
 *
 *   NODE_PATH=<repo>/node_modules/.pnpm/node_modules node scripts/staging/least-privilege.js
 *
 * Needs Docker. KEEP=1 leaves the containers running. VERBOSE=1 lists every request.
 * Exit code 0 = all checks passed.
 */
const { execFileSync, spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SERVICE = path.resolve(__dirname, '..', '..');
const REPO = path.resolve(SERVICE, '..', '..', '..', '..');
const AUTH = path.join(REPO, 'Backend', 'services', 'identity', 'auth-service');
const PG = 'bvlp-pg'; const REDIS = 'bvlp-redis';
const PG_PORT = 15991; const REDIS_PORT = 15992; const APP_PORT = 15993;
const rand = () => crypto.randomBytes(24).toString('hex');
const PW = { baalvion_app: rand(), admin_svc: rand() };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const docker = (args, input) => execFileSync('docker', args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
const psqlRun = (db, sql, user = 'baalvion_app', extra = []) => spawnSync('docker', ['exec', '-i', '-e', `PGPASSWORD=${PW[user]}`, PG,
    'psql', '-X', '-q', '-t', '-A', '-h', '127.0.0.1', '-U', user, '-d', db, '-v', 'ON_ERROR_STOP=1', ...extra, '-f', '-'], { input: sql, encoding: 'utf8' });
function psql(db, sql, user, extra) {
    const r = psqlRun(db, sql, user, extra);
    if (r.status !== 0) throw new Error(`psql failed: ${r.stderr.slice(0, 800)}`);
    return r.stdout.trim();
}
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const dbEnv = (db, user) => ({ DB_HOST: '127.0.0.1', DB_PORT: String(PG_PORT), DB_NAME: db, DB_USER: user, DB_PASSWORD: PW[user], DB_SSL: 'false', DATABASE_URL: '' });
const script = (db, user, file, args) => spawnSync(process.execPath, [path.join(SERVICE, file), ...args],
    { cwd: SERVICE, encoding: 'utf8', env: { ...process.env, ...dbEnv(db, user) } });
const must = (cond, msg) => { if (!cond) throw new Error(msg); };

let failures = 0; let passes = 0;
async function check(name, fn) {
    try {
        const note = await fn(); passes++;
        console.log(`  PASS  ${name}${typeof note === 'string' ? `  [${note}]` : ''}`);
    } catch (e) {
        failures++;
        console.log(`  FAIL  ${name}\n        ${String(e.message).split('\n').slice(0, 14).join('\n        ')}`);
    }
}

const keys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(claims) {
    const now = Math.floor(Date.now() / 1000);
    const body = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: 'baalvion-auth', aud: 'baalvion-platform', iat: now, exp: now + 900, sid: crypto.randomUUID(), jti: crypto.randomUUID(), permissions: [], ...claims })}`;
    return `${body}.${crypto.sign('RSA-SHA256', Buffer.from(body), keys.privateKey).toString('base64url')}`;
}

async function startApp(db, user, extra) {
    const child = spawn(process.execPath, ['index.js'], {
        cwd: SERVICE,
        env: {
            ...process.env, ...dbEnv(db, user), NODE_ENV: 'test', PORT: String(APP_PORT), LOG_LEVEL: 'info', REDIS_HOST: '127.0.0.1', REDIS_PORT: String(REDIS_PORT),
            JWT_PUBLIC_KEY: keys.publicKey.replace(/\n/g, '\\n'), JWT_ISSUER: 'baalvion-auth', JWT_AUDIENCE: 'baalvion-platform', SUPPORT_TOKEN_SECRET: rand(), ...extra,
        },
    });
    let log = '';
    child.stdout.on('data', (c) => { log += c; });
    child.stderr.on('data', (c) => { log += c; });
    const stop = async () => { child.kill(); if (child.exitCode === null && child.signalCode === null) await new Promise((r) => child.once('exit', r)); return log; };
    for (let i = 0; i < 60; i++) {
        await sleep(500);
        if (child.exitCode !== null) break;
        try { if ((await fetch(`http://127.0.0.1:${APP_PORT}/health`)).ok) return { stop }; } catch { /* not yet */ }
    }
    child.kill();
    throw new Error(`service did not start as ${user}:\n${log.slice(-1500)}`);
}

/** The same requests in the same order for both runs. Returns one record per request. */
async function scenario(ids) {
    const token = jwt({ sub: String(ids.admin), org_id: ids.org, roles: ['platform_admin', 'super_admin'], platform_role: 'platform_admin' });
    const out = [];
    const call = async (method, url, body, label = url, headers = { Authorization: `Bearer ${token}` }) => {
        const r = await fetch(`http://127.0.0.1:${APP_PORT}/v1${url}`, { method, headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
        const text = await r.text();
        let json = null; try { json = JSON.parse(text); } catch { /* csv */ }
        const d = json && json.data;
        const list = Array.isArray(d) ? d : d && (d.items || d.data || d.users || d.visitors || d.tickets);
        const total = (json && json.pagination && json.pagination.total) ?? (d && (d.total ?? (d.pagination && d.pagination.total)));
        out.push({ key: `${method} ${label}`, status: r.status, size: `${Array.isArray(list) ? list.length : '-'}/${total ?? '-'}`, error: r.status >= 400 ? text.slice(0, 170) : '' });
        return d || {};
    };
    const get = (u, label) => call('GET', u, undefined, label);
    const idOf = (d) => d.id || (d.item && d.item.id) || (d.ticket && d.ticket.id) || '00000000-0000-0000-0000-000000000000';
    const O = ids.other;

    for (const u of ['/admin/stats', '/admin/users', '/admin/users/removed', '/admin/orgs', '/admin/sessions', '/admin/audit-logs', '/admin/login-activity',
        '/admin/business-access/catalog', '/admin/business-access', '/admin/payments/summary', '/admin/payments/records', '/admin/payments/records/summary', '/admin/payments/parties/reviews',
        '/admin/payments/transactions', '/admin/payments/subscriptions', '/admin/payments/invoices', '/admin/payments/refunds', '/admin/payments/webhooks']) await get(u);
    await get(`/admin/users/${O}`, '/admin/users/:id');
    await get(`/admin/orgs/${ids.org}`, '/admin/orgs/:id');
    await get(`/admin/business-access/${O}`, '/admin/business-access/:id');
    await call('PATCH', `/admin/users/${O}`, { fullName: 'Renamed Person' }, '/admin/users/:id');
    await call('POST', `/admin/users/${O}/suspend`, {}, '/admin/users/:id/suspend');
    await call('POST', `/admin/users/${O}/unsuspend`, {}, '/admin/users/:id/unsuspend');
    await call('DELETE', `/admin/sessions/${ids.session}`, undefined, '/admin/sessions/:id');
    await call('POST', `/admin/users/${O}/revoke-sessions`, {}, '/admin/users/:id/revoke-sessions');
    await call('POST', `/admin/users/${O}/send-verification`, {}, '/admin/users/:id/send-verification');
    await call('PATCH', `/admin/users/${O}/role`, { role: 'admin', orgId: ids.org }, '/admin/users/:id/role');
    await call('POST', `/admin/users/${O}/impersonate`, { reason: 'local test' }, '/admin/users/:id/impersonate');
    await call('POST', '/admin/business-access', { userId: O, businesses: [ids.business], role: ids.businessRole });
    await call('DELETE', `/admin/business-access/${O}`, undefined, '/admin/business-access/:id');
    await call('POST', `/admin/users/${O}/remove`, { reason: 'local test' }, '/admin/users/:id/remove');
    await call('POST', `/admin/users/${O}/restore`, {}, '/admin/users/:id/restore');
    const org = idOf(await call('POST', '/admin/orgs', { name: 'Scratch Org', slug: 'scratch-org', plan: 'free', ownerId: ids.admin }));
    await call('PATCH', `/admin/orgs/${org}`, { name: 'Scratch Org 2' }, '/admin/orgs/:new');
    await call('POST', `/admin/orgs/${org}/suspend`, { reason: 'x' }, '/admin/orgs/:new/suspend');
    await call('DELETE', `/admin/orgs/${org}?confirm=true`, undefined, '/admin/orgs/:new');

    await get(`/admin/payments/transactions/${ids.tx}`, '/admin/payments/transactions/:id');
    await call('POST', `/admin/payments/subscriptions/${ids.sub}/cancel`, { cancelAtCycleEnd: true }, '/admin/payments/subscriptions/:id/cancel');
    await call('POST', '/admin/payments/refunds', { transactionId: ids.tx, amount: 1, reason: 'local test' });
    await call('POST', `/admin/payments/webhooks/${ids.hook}/retry`, {}, '/admin/payments/webhooks/:id/retry');

    for (const u of ['/staff/departments', '/staff/teams', '/staff/employees', '/staff/invitations']) await get(u);
    const dep = idOf(await call('POST', '/staff/departments', { name: 'Scratch' }));
    await call('PATCH', `/staff/departments/${dep}`, { name: 'Scratch 2' }, '/staff/departments/:new');
    const team = idOf(await call('POST', '/staff/teams', { name: 'Scratch Team', departmentId: dep, projects: ['x'] }));
    await call('PATCH', `/staff/teams/${team}`, { name: 'Scratch Team 2' }, '/staff/teams/:new');
    await call('DELETE', `/staff/departments/${dep}`, undefined, '/staff/departments/:new');
    const E = ids.employee;
    await get(`/staff/employees/${E}`, '/staff/employees/:id');
    await call('PATCH', `/staff/employees/${E}`, { title: 'Lead' }, '/staff/employees/:id');
    await get(`/staff/employees/${E}/onboarding`, '/staff/employees/:id/onboarding');
    await get(`/staff/employees/${E}/permissions`, '/staff/employees/:id/permissions');
    await call('PUT', `/staff/employees/${E}/permissions`, { roles: ['member'], permissions: ['x'] }, '/staff/employees/:id/permissions');
    await call('POST', `/staff/employees/${E}/deactivate`, { reason: 'x' }, '/staff/employees/:id/deactivate');
    const inv = idOf(await call('POST', '/staff/invitations', { email: 'invitee@example.invalid', role: 'member' }));
    await call('DELETE', `/staff/invitations/${inv}`, undefined, '/staff/invitations/:new');

    await get('/admin/feature-flags');
    const flag = idOf(await call('POST', '/admin/feature-flags', { name: 'scratch-flag', key: 'scratch-flag', rolloutPercent: 10 }));
    await call('PATCH', `/admin/feature-flags/${flag}`, { rolloutPercent: 20 }, '/admin/feature-flags/:new');
    await call('DELETE', `/admin/feature-flags/${flag}`, undefined, '/admin/feature-flags/:new');

    for (const u of ['/ai/models', '/ai/prompts', '/ai/agents', '/ai/usage/tokens', '/ai/usage/cost', '/ai/queue', '/ai/vectors/collections']) await get(u);
    const prompt = idOf(await call('POST', '/ai/prompts', { name: 'p', content: 'hello', template: 'hello' }));
    await call('PATCH', `/ai/prompts/${prompt}`, { name: 'p2' }, '/ai/prompts/:new');
    await call('POST', '/ai/sandbox/test', { promptId: prompt, variables: {} });
    await call('DELETE', `/ai/prompts/${prompt}`, undefined, '/ai/prompts/:new');
    const agent = idOf(await call('POST', '/ai/agents', { name: 'a', type: 'assistant', model: 'x' }));
    await call('PATCH', `/ai/agents/${agent}`, { name: 'a2' }, '/ai/agents/:new');

    for (const u of ['/developer/stats', '/developer/webhooks', '/developer/changelog', '/developer/sdks', '/developer/sandboxes']) await get(u);
    const hook = idOf(await call('POST', '/developer/webhooks', { url: 'https://example.invalid/hook', events: ['user.created'] }));
    await call('PATCH', `/developer/webhooks/${hook}`, { description: 'd' }, '/developer/webhooks/:new');
    await call('POST', `/developer/webhooks/${hook}/test`, {}, '/developer/webhooks/:new/test');
    await get(`/developer/webhooks/${hook}/deliveries`, '/developer/webhooks/:new/deliveries');
    await call('DELETE', `/developer/webhooks/${hook}`, undefined, '/developer/webhooks/:new');
    const box = idOf(await call('POST', '/developer/sandboxes', { name: 'scratch' }));
    await call('POST', `/developer/sandboxes/${box}/reset`, {}, '/developer/sandboxes/:new/reset');
    await call('DELETE', `/developer/sandboxes/${box}`, undefined, '/developer/sandboxes/:new');

    for (const k of ['kpis', 'users/growth', 'orgs/growth', 'revenue', 'services/health', 'activity', 'traffic', 'funnel', 'retention', 'signup-channels', 'geography', 'event-types', 'payment-funnel']) await get(`/admin/analytics/${k}`);
    for (const u of ['/admin/platforms', '/admin/platforms/revenue', '/identity/risk-events', '/admin/status/sites', '/admin/status/incidents']) await get(u);
    await call('POST', '/track/visitor', { sessionId: 'lp-test', geo: { country: 'x' }, landingPath: '/' });
    await get('/track/visitors');

    for (const u of ['/support/me', '/support/stats', '/support/sites', '/support/macros', '/support/tickets', '/support/my/tickets', '/support/reports/summary', '/support/reports/agents', '/support/reports/tickets.csv', '/support/agents', '/support/inbound/held']) await get(u);
    await get(`/support/customers/${O}/timeline`, '/support/customers/:id/timeline');
    await call('PUT', `/support/sites/${ids.site}`, { enabled: true, supportEmail: `help@${ids.domain}` }, '/support/sites/:id');
    const macro = idOf(await call('POST', '/support/macros', { name: 'm', body: 'hello' }));
    await call('PATCH', `/support/macros/${macro}`, { name: 'm2' }, '/support/macros/:new');
    await call('DELETE', `/support/macros/${macro}`, undefined, '/support/macros/:new');
    await call('POST', '/support/agents', { userId: String(O), role: 'support_agent', siteIds: [ids.site] });
    await call('PATCH', `/support/agents/${O}/status`, { status: 'suspended' }, '/support/agents/:id/status');
    await call('POST', '/support/public/tickets', { name: 'C', email: 'customer@example.invalid', subject: 'help', message: 'hello' }, '/support/public/tickets', { Origin: `https://${ids.domain}` });
    const found = await get('/support/tickets');
    const first = (found.items || found.tickets || found.data || (Array.isArray(found) ? found : []))[0];
    const t = first ? first.id : '00000000-0000-0000-0000-000000000000';
    await get(`/support/tickets/${t}`, '/support/tickets/:new');
    await call('POST', `/support/tickets/${t}/messages`, { body: 'reply' }, '/support/tickets/:new/messages');
    await get(`/support/tickets/${t}/messages`, '/support/tickets/:new/messages');
    await call('PATCH', `/support/tickets/${t}`, { priority: 'high' }, '/support/tickets/:new');
    await call('POST', `/support/tickets/${t}/assign`, { assigneeId: String(ids.admin) }, '/support/tickets/:new/assign');
    await call('POST', `/support/tickets/${t}/escalate`, { reason: 'x' }, '/support/tickets/:new/escalate');
    await call('POST', `/support/tickets/${t}/revoke-access`, { reason: 'x' }, '/support/tickets/:new/revoke-access');
    await call('POST', `/support/tickets/${t}/close`, { resolution: 'done' }, '/support/tickets/:new/close');
    await get(`/support/tickets/${t}/activity`, '/support/tickets/:new/activity');
    await call('POST', '/support/privacy/export', { email: 'customer@example.invalid', reason: 'local test' });
    await call('POST', '/support/privacy/erase', { email: 'customer@example.invalid', reason: 'local test', confirm: 'customer@example.invalid' });
    return out;
}

function seed() {
    psql('postgres', 'CREATE DATABASE lp_seed;');
    const chain = JSON.parse(read(AUTH, 'package.json')).scripts.migrate.match(/migrations\/\S+\.sql/g);
    for (const f of chain) psql('lp_seed', read(AUTH, f));
    const ids = JSON.parse(psql('lp_seed', `
WITH a AS (INSERT INTO auth.users (email, password_hash, full_name, status, platform_role) VALUES ('superadmin@baalvion.com','not-a-hash','Local Admin','active','platform_admin') RETURNING id),
     b AS (INSERT INTO auth.users (email, password_hash, full_name, status) VALUES ('person@example.invalid','not-a-hash','Local Person','active') RETURNING id),
     o AS (INSERT INTO auth.organizations (name, slug, owner_id) SELECT 'Local Org','local-org', a.id FROM a RETURNING id),
     m AS (INSERT INTO auth.team_members (org_id, user_id, role, status) SELECT o.id, a.id, 'super_admin', 'active' FROM o, a UNION ALL SELECT o.id, b.id, 'member', 'active' FROM o, b RETURNING 1),
     s AS (INSERT INTO auth.sessions (user_id, org_id, expires_at) SELECT b.id, o.id, now() + interval '1 day' FROM b, o RETURNING id, user_id),
     r AS (INSERT INTO auth.refresh_tokens (user_id, session_id, token_hash, expires_at, family_id) SELECT s.user_id, s.id, 'not-a-hash', now() + interval '1 day', gen_random_uuid() FROM s RETURNING 1),
     l AS (INSERT INTO auth.audit_logs (user_id, org_id, action, ip_address) SELECT b.id, o.id, 'user.login', '127.0.0.1' FROM b, o RETURNING 1)
SELECT json_build_object('admin', a.id, 'other', b.id, 'org', o.id, 'session', s.id) FROM a, b, o, s;`));
    for (const s of ['scripts/bootstrapStaff.js', 'scripts/bootstrapPayments.js']) {
        const r = script('lp_seed', 'baalvion_app', s, []);
        must(r.status === 0, `${s}: ${r.stderr || r.stdout}`);
    }
    return ids;
}

async function main() {
    const clean = () => { for (const n of [PG, REDIS]) spawnSync('docker', ['rm', '-f', '-v', n]); };
    clean();
    docker(['run', '-d', '--name', PG, '-e', 'POSTGRES_USER=baalvion_app', '-e', `POSTGRES_PASSWORD=${PW.baalvion_app}`, '-e', 'POSTGRES_DB=postgres', '-p', `127.0.0.1:${PG_PORT}:5432`, 'postgres:16-alpine']);
    docker(['run', '-d', '--name', REDIS, '-p', `127.0.0.1:${REDIS_PORT}:6379`, 'redis:7-alpine']);
    try {
        // Over TCP: the image's temporary initialisation server only listens on the socket.
        for (let i = 0; i < 80 && psqlRun('postgres', 'SELECT 1;').status !== 0; i++) await sleep(500);
        console.log('\n== why a new role is needed');
        await check('the first (bootstrap) superuser cannot be demoted', () => {
            const r = psqlRun('postgres', 'ALTER ROLE baalvion_app NOSUPERUSER;');
            must(r.status !== 0 && /bootstrap user must have the SUPERUSER/.test(r.stderr), r.stderr || 'it was demoted');
        });

        console.log('\n== setup: auth-service migrations, admin-service tables, restricted role');
        const ids = seed();
        await check('provisionSchemas.js --apply as owner, twice', () => {
            for (let i = 0; i < 2; i++) { const r = script('lp_seed', 'baalvion_app', 'scripts/provisionSchemas.js', ['--apply', '--confirm-database', 'lp_seed']); must(r.status === 0, r.stdout + r.stderr); }
        });
        await check('migrateSupport.js --apply and the 006 row-level security', () => {
            const r = script('lp_seed', 'baalvion_app', 'scripts/migrateSupport.js', ['--apply', '--confirm-database', 'lp_seed']);
            must(r.status === 0, r.stdout + r.stderr);
            psql('lp_seed', read(SERVICE, 'migrations', '006_rls_tenant_isolation.sql'));
        });
        Object.assign(ids, JSON.parse(psql('lp_seed', "SELECT json_build_object('tx', (SELECT id FROM billing.transactions LIMIT 1), 'sub', (SELECT id FROM billing.subscriptions LIMIT 1), 'hook', (SELECT id FROM billing.webhook_logs LIMIT 1), 'employee', (SELECT id FROM staff.employees ORDER BY email LIMIT 1));")));
        const site = require('@baalvion/sites').allSites().find((s) => s.domains[0]);
        Object.assign(ids, { site: site.id, domain: site.domains[0], business: process.env.LP_BUSINESS || 'trade', businessRole: process.env.LP_ROLE || 'admin' });

        psql('postgres', 'CREATE DATABASE lp_super TEMPLATE lp_seed;');
        psql('postgres', 'CREATE DATABASE lp_restricted TEMPLATE lp_seed;');
        psql('postgres', `CREATE ROLE admin_svc LOGIN PASSWORD '${PW.admin_svc}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;`);
        const grantSql = read(SERVICE, 'scripts', 'db', 'admin-least-privilege.sql');
        const grant = (role) => psqlRun('lp_restricted', grantSql, 'baalvion_app', ['-v', `app_role=${role}`]);
        await check('admin-least-privilege.sql applies, and re-applies', () => { for (let i = 0; i < 2; i++) { const r = grant('admin_svc'); must(r.status === 0, r.stderr); } });
        await check('the grant script refuses baalvion_app, a superuser and a missing role', () => {
            psql('postgres', 'CREATE ROLE other_su LOGIN SUPERUSER;');
            for (const r of ['baalvion_app', 'other_su', 'nobody_here']) must(grant(r).status !== 0, `accepted ${r}`);
        });
        await check('privilege-check.sql runs read-only and reports both roles', () => {
            const out = psql('lp_restricted', read(SERVICE, 'scripts', 'db', 'privilege-check.sql'));
            must(/baalvion_app\|t\|t\|/.test(out) && /admin_svc\|t\|f\|f\|/.test(out), out);
        });

        console.log('\n== why the self-provisioning switch is needed');
        await check('as the restricted role, CREATE TABLE IF NOT EXISTS is refused even for an existing table', () => {
            const r = psqlRun('lp_restricted', 'CREATE TABLE IF NOT EXISTS admin.feature_flags (id int);', 'admin_svc');
            must(r.status !== 0 && /permission denied/.test(r.stderr), r.stderr || 'allowed');
        });

        console.log('\n== same requests as superuser and as the restricted role');
        let app = await startApp('lp_super', 'baalvion_app', {});
        const base = await scenario(ids); const superLog = await app.stop();
        if (process.env.VERBOSE) for (const l of superLog.split('\n').filter((x) => /"level":50/.test(x))) console.log(`        superuser log: ${l.slice(0, 330)}`);
        // As on a server with a shared .env: DB_USER stays the superuser, ADMIN_DB_* names the new role.
        app = await startApp('lp_restricted', 'baalvion_app', { ADMIN_DB_USER: 'admin_svc', ADMIN_DB_PASSWORD: PW.admin_svc, DB_SELF_PROVISION: 'false' });
        const got = await scenario(ids);
        const connected = psql('postgres', "SELECT string_agg(DISTINCT usename, ',') FROM pg_stat_activity WHERE datname = 'lp_restricted' AND pid <> pg_backend_pid();");
        const appLog = await app.stop();
        console.log(`        ${base.length} requests; ${base.filter((r) => r.status < 400).length} succeed as superuser`);
        for (const r of base.filter((x) => x.status >= 400)) console.log(`        refused in BOTH runs unless listed below: ${r.status} ${r.key} ${r.error}`);
        if (process.env.VERBOSE) for (const r of base) console.log(`        ${r.status} ${r.size} ${r.key}`);
        await check('with DB_USER still the superuser, ADMIN_DB_USER decides who the service connects as', () => {
            must(connected === 'admin_svc', `connected as: ${connected}`);
        });
        await check('every request answers with the same status and list size', () => {
            const diff = base.map((b, i) => ({ b, g: got[i] })).filter(({ b, g }) => !g || b.key !== g.key || b.status !== g.status || b.size !== g.size);
            must(!diff.length, diff.map(({ b, g }) => `${b.key}: superuser ${b.status} ${b.size} / restricted ${g && g.status} ${g && g.size} ${g && g.error}`).join('\n'));
            return `${base.length} compared`;
        });
        await check('no permission or row-security error in the restricted service log', () => {
            const bad = appLog.split('\n').filter((l) => /permission denied|row-level security|must be owner/i.test(l));
            must(!bad.length, `${bad.length} lines, e.g.\n${bad.slice(0, 6).map((l) => l.slice(0, 300)).join('\n')}`);
        });
        await check('audit rows written by the console are the same in both databases', () => {
            const q = 'SELECT action, count(*) FROM auth.audit_logs GROUP BY 1 ORDER BY 1;';
            const a = psql('lp_super', q); const b = psql('lp_restricted', q);
            must(a === b, `superuser:\n${a}\nrestricted:\n${b}`);
            return `${a.split('\n').length} kinds`;
        });
        await check('scheduled jobs: the restricted role may prune probe results and payment records', () => {
            psql('lp_restricted', 'DELETE FROM admin.probe_results WHERE false; DELETE FROM admin.payment_records WHERE false;', 'admin_svc');
        });

        await check('the support desk works with integer account ids from auth-service', () => {
            for (const key of ['PUT /support/sites/:id', 'POST /support/agents', 'PATCH /support/agents/:id/status', 'POST /support/public/tickets', 'POST /support/tickets/:new/messages', 'POST /support/tickets/:new/assign', 'POST /support/tickets/:new/close', 'GET /support/my/tickets', 'GET /support/customers/:id/timeline']) {
                const r = got.find((x) => x.key === key);
                must(r && (r.status < 300 || (key.endsWith('timeline') && r.status === 200)), `${key}: ${r && r.status} ${r && r.error}`);
            }
        });

        console.log('\n== what the restricted role must NOT be able to do');
        const denied = {
            'read password hashes': 'SELECT password_hash FROM auth.users;',
            'read MFA secrets': 'SELECT mfa_secret FROM auth.users;',
            'read refresh token hashes': 'SELECT token_hash FROM auth.refresh_tokens;',
            'make someone platform_admin': "UPDATE auth.users SET platform_role = 'platform_admin';",
            'change a password': "UPDATE auth.users SET password_hash = 'x';",
            'delete users': 'DELETE FROM auth.users;',
            'read OAuth clients': 'SELECT * FROM auth.oauth_clients;',
            'read API keys': 'SELECT * FROM auth.api_keys;',
            'read one-time codes': 'SELECT * FROM auth.email_otps;',
            'rewrite the audit log': "UPDATE auth.audit_logs SET action = 'x';",
            'delete support history': 'DELETE FROM admin.support_activity;',
            'edit support history': "UPDATE admin.support_activity SET action = 'x';",
            'truncate support history': 'TRUNCATE admin.support_activity;',
            'disable the history triggers': 'ALTER TABLE admin.support_activity DISABLE TRIGGER ALL;',
            'switch row security off': 'ALTER TABLE admin.support_tickets DISABLE ROW LEVEL SECURITY;',
            'drop a table': 'DROP TABLE admin.support_tickets;',
            'create a table': 'CREATE TABLE admin.x (id int);',
            'create a schema': 'CREATE SCHEMA x;',
            'run an operating-system command': "COPY (SELECT 1) TO PROGRAM 'true';",
            'read a server file': "SELECT pg_read_file('postgresql.conf');",
            'create a role': 'CREATE ROLE x;',
            'make itself superuser': 'ALTER ROLE admin_svc SUPERUSER;',
            'become baalvion_app': 'SET ROLE baalvion_app;',
        };
        for (const [what, sql] of Object.entries(denied)) {
            await check(`cannot ${what}`, () => {
                const r = psqlRun('lp_restricted', sql, 'admin_svc');
                must(r.status !== 0 && /permission denied|must be owner|must be superuser/i.test(r.stderr), r.status === 0 ? 'ALLOWED' : r.stderr);
            });
        }
    } finally {
        if (!process.env.KEEP) clean();
    }
    console.log(`\n${passes} passed, ${failures} failed`);
    return failures ? 1 : 0;
}

main().then((c) => process.exit(c), (e) => { console.error(e.stack || e.message); process.exit(1); });
